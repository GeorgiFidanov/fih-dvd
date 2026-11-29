import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  POOF_MS,
  classifyOrientation,
  cruiseSpeed,
  eatPad,
  formatOrientation,
  createPointerPresses,
  glyphFor,
  growFont,
  isWedged,
  overlapsPoint,
  pickVelocity,
  poofRemaining,
  pressDown,
  pressMove,
  pressUp,
  sanitizeFishName,
  SPECIES,
  spinDegrees,
  stepBody,
} from './tank.js';

const tank = { width: 400, height: 300 };

describe('stepBody', () => {
  it('reverses horizontal velocity at the right edge', () => {
    const next = stepBody({ x: 350, y: 40, vx: 100, vy: 40, w: 40, h: 20 }, 1, tank);
    assert.equal(next.x, 360);
    assert.ok(next.vx < 0);
    assert.equal(next.bouncedX, true);
    assert.equal(next.bouncedY, false);
  });

  it('reverses vertical velocity at the top edge', () => {
    const next = stepBody({ x: 20, y: 5, vx: 40, vy: -80, w: 30, h: 20 }, 1, tank);
    assert.equal(next.y, 0);
    assert.ok(next.vy > 0);
    assert.equal(next.bouncedY, true);
  });

  it('keeps speed when it bounces', () => {
    const start = { x: 0, y: 10, vx: -90, vy: 50, w: 20, h: 10 };
    const next = stepBody(start, 0.5, tank);
    const before = Math.hypot(start.vx, start.vy);
    const after = Math.hypot(next.vx, next.vy);
    assert.ok(Math.abs(before - after) < 1e-9);
  });

  it('does not flip a velocity that is already leaving the wall', () => {
    const next = stepBody({ x: 0, y: 10, vx: 40, vy: 20, w: 20, h: 10 }, 0.01, tank);
    assert.ok(next.vx > 0);
    assert.equal(next.bouncedX, false);
  });
});

describe('isWedged', () => {
  it('is wedged when the sprite fills the width', () => {
    assert.equal(isWedged(396, 40, tank), true);
  });

  it('is wedged when the sprite fills the height', () => {
    assert.equal(isWedged(40, 295, tank), true);
  });

  it('can still swim when both axes have room', () => {
    assert.equal(isWedged(120, 40, tank), false);
  });

  it('is not wedged in a zero-size tank', () => {
    assert.equal(isWedged(10, 10, { width: 0, height: 0 }), false);
  });
});

describe('eating and growth', () => {
  it('hits a point inside the sprite, including the mouth pad', () => {
    const fish = { x: 10, y: 10, w: 40, h: 20 };
    assert.equal(overlapsPoint(fish, 12, 14, 0), true);
    assert.equal(overlapsPoint(fish, 60, 14, 0), false);
    assert.equal(overlapsPoint(fish, 54, 14, 6), true);
  });

  it('grows the font a little and then stops at the cap', () => {
    const once = growFont(20);
    assert.ok(once > 20);
    assert.ok(once < 30);
    assert.equal(growFont(500, 520) <= 520, true);
    assert.equal(growFont(520, 520), 520);
  });

  it('gives small fish a usable bite radius', () => {
    assert.ok(eatPad(18) >= 8);
    assert.ok(eatPad(80) > eatPad(18));
  });
});

describe('orientation', () => {
  it('treats a taller viewport as portrait', () => {
    const o = classifyOrientation(390, 700, { type: 'portrait-primary', angle: 0 });
    assert.equal(o.portrait, true);
    assert.equal(o.label, 'portrait');
    assert.equal(o.angle, 0);
  });

  it('treats a wider viewport as landscape even if the device type is missing', () => {
    const o = classifyOrientation(800, 500, null);
    assert.equal(o.label, 'landscape');
    assert.equal(o.type, 'unknown');
    assert.equal(formatOrientation(o, 800, 500), 'window landscape 800×500');
  });

  it('prints the device angle when the browser reports one', () => {
    const o = classifyOrientation(844, 390, { type: 'landscape-primary', angle: 90 });
    assert.equal(
      formatOrientation(o, 844, 390),
      'window landscape 844×390 · screen landscape-primary 90°',
    );
  });

  it('spins by the change in device angle', () => {
    const prev = { angle: 0, portrait: true };
    const next = { angle: 90, portrait: false };
    assert.equal(spinDegrees(prev, next), -90);
  });

  it('spins when only the viewport aspect flips', () => {
    const prev = { angle: null, portrait: false };
    const next = { angle: null, portrait: true };
    assert.equal(spinDegrees(prev, next), 90);
  });

  it('does not spin on the first reading', () => {
    assert.equal(spinDegrees(null, { angle: 0, portrait: true }), 0);
  });
});

describe('one press', () => {
  it('counts one pointerdown once, and ignores a second event on that same press', () => {
    const state = createPointerPresses();
    assert.equal(pressDown(state, 1, 40, 50, 1000), true);
    assert.equal(pressDown(state, 1, 40, 50, 1005), false);
  });

  it('counts a touch and the compatibility mouse event at the same spot as one click', () => {
    const state = createPointerPresses();
    assert.equal(pressDown(state, 4, 80, 90, 2000), true);
    assert.equal(pressDown(state, 9, 82, 91, 2030), false);
  });

  it('counts a later press as its own click', () => {
    const state = createPointerPresses();
    assert.equal(pressDown(state, 1, 10, 10, 0), true);
    pressUp(state, 1);
    assert.equal(pressDown(state, 2, 10, 10, 500), true);
  });

  it('does not treat a stationary press as a drag of extra clicks', () => {
    const state = createPointerPresses();
    pressDown(state, 1, 100, 100, 0);
    assert.equal(pressMove(state, 1, 104, 102, 60), false);
    assert.equal(pressMove(state, 1, 130, 100, 60), true);
    assert.equal(pressMove(state, 1, 140, 100, 80), false);
  });
});

describe('poof timer', () => {
  it('is thirty seconds', () => {
    assert.equal(POOF_MS, 30_000);
  });

  it('counts down to zero and stays there', () => {
    assert.equal(poofRemaining(1_000, 0), 29_000);
    assert.equal(poofRemaining(40_000, 0), 0);
  });
});

describe('glyphs and cruise', () => {
  it('stays fish-shaped when the font gets huge', () => {
    for (const species of SPECIES) {
      assert.equal(species.right.includes('='), false);
      assert.equal(species.left.includes('='), false);
      assert.equal(species.right.startsWith('>'), true);
      assert.equal(species.left.endsWith('<'), true);
    }
  });

  it('faces the way it is swimming', () => {
    const species = { right: '><>', left: '<><' };
    assert.equal(glyphFor(species, 10), '><>');
    assert.equal(glyphFor(species, -3), '<><');
  });

  it('puts a custom name inside the body and keeps the head and tail', () => {
    const wide = { right: '><(((°>', left: '<°)))><' };
    const slim = { right: '><>', left: '<><' };
    assert.equal(glyphFor(wide, 10, 'goldie'), '><(((goldie°>');
    assert.equal(glyphFor(wide, -4, 'goldie'), '<°goldie)))><');
    assert.equal(glyphFor(slim, 10, 'bub'), '><bub>');
    assert.equal(glyphFor(slim, -4, 'bub'), '<bub><');
    assert.equal(glyphFor(wide, 10, '   '), wide.right);
  });

  it('trims a typed name so it fits in the body', () => {
    assert.equal(sanitizeFishName('  goldie  '), 'goldie');
    assert.equal(sanitizeFishName('a\nb'), 'ab');
    assert.equal(sanitizeFishName(''), '');
    assert.equal(sanitizeFishName('0123456789abcdefXYZ'), '0123456789abcdef');
  });

  it('picks a diagonal cruise so it can hit both edges', () => {
    let n = 0;
    const rand = () => {
      n += 0.17;
      return n % 1;
    };
    for (let i = 0; i < 12; i++) {
      const speed = cruiseSpeed(rand, tank);
      const v = pickVelocity(rand, speed);
      assert.ok(Math.abs(v.vx) > speed * 0.25);
      assert.ok(Math.abs(v.vy) > speed * 0.25);
    }
  });
});
