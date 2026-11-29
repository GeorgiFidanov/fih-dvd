/** How close to the glass counts as wedged, in pixels. */
export const STUCK_SLACK = 8;

/** A wedged fish vanishes after this long, then a small one returns. */
export const POOF_MS = 30_000;

export const COLORS = ['#8dffb0', '#d6ff4a', '#7dfff1', '#ffd36a', '#b6ff9a'];

export const SPECIES = [
  { right: '><(((°>', left: '<°)))><' },
  { right: '><>', left: '<><' },
  { right: '><(((*>', left: '<*)))><' },
  { right: '>)))°>', left: '<°(((<' },
];

export const FLAKES = ['.', '*', '+', 'x', 'o', '~', '°', ':', '`', ','];
export const BURST = ['*', '+', 'x', '#', '·', '°'];

const AXIS_MARGIN = 0.4;

/**
 * Straight-line motion that reverses at the edges, DVD-logo style.
 * `dt` is seconds. Width and height are the sprite's box.
 */
export function stepBody(body, dt, bounds) {
  let { x, y, vx, vy } = body;
  const w = body.w;
  const h = body.h;

  x += vx * dt;
  y += vy * dt;

  const maxX = Math.max(0, bounds.width - w);
  const maxY = Math.max(0, bounds.height - h);
  let bouncedX = false;
  let bouncedY = false;

  if (x <= 0) {
    x = 0;
    if (vx < 0) {
      vx = -vx;
      bouncedX = true;
    }
  } else if (x >= maxX) {
    x = maxX;
    if (vx > 0) {
      vx = -vx;
      bouncedX = true;
    }
  }

  if (y <= 0) {
    y = 0;
    if (vy < 0) {
      vy = -vy;
      bouncedY = true;
    }
  } else if (y >= maxY) {
    y = maxY;
    if (vy > 0) {
      vy = -vy;
      bouncedY = true;
    }
  }

  return { x, y, vx, vy, bouncedX, bouncedY };
}

/** True when the sprite has no room to travel on either axis. */
export function isWedged(width, height, bounds, slack = STUCK_SLACK) {
  if (bounds.width <= 0 || bounds.height <= 0) return false;
  return width >= bounds.width - slack || height >= bounds.height - slack;
}

export function overlapsPoint(rect, px, py, pad = 0) {
  return (
    px >= rect.x - pad &&
    px <= rect.x + rect.w + pad &&
    py >= rect.y - pad &&
    py <= rect.y + rect.h + pad
  );
}

export function eatPad(fontSize) {
  return Math.max(8, fontSize * 0.22);
}

/** Grow the font without leaping to the ceiling in a single bite. */
export function growFont(size, max = 520) {
  const next = size + Math.max(2.5, size * 0.055);
  return Math.min(max, Math.round(next * 10) / 10);
}

/** How far a press can wander and still be the same click, not a drag. */
export const PRESS_SLOP = 12;

/**
 * A touch press is often followed almost immediately by a compatibility
 * mouse press at the same spot. Treat that pair as one click.
 */
export const PRESS_DEDUPE_MS = 80;

const NAME_MAX = 16;

export function createPointerPresses() {
  return { active: new Map(), recent: [] };
}

/**
 * One physical press sprinkles once. A second pointerdown for the same
 * finger, or a compatibility mouse event on top of it, does not.
 */
export function pressDown(state, pointerId, x, y, now, dedupeMs = PRESS_DEDUPE_MS) {
  if (state.active.has(pointerId)) return false;
  const echo = state.recent.some(
    (press) =>
      press.pointerId !== pointerId &&
      now - press.at <= dedupeMs &&
      Math.hypot(press.x - x, press.y - y) <= PRESS_SLOP * 2,
  );
  if (echo) return false;
  state.active.set(pointerId, { x, y, at: now, last: now });
  state.recent.push({ pointerId, x, y, at: now });
  const cutoff = now - dedupeMs;
  state.recent = state.recent.filter((press) => press.at >= cutoff);
  return true;
}

/** Trail food only after the pointer has actually moved away from the press. */
export function pressMove(state, pointerId, x, y, now, gapMs = 48) {
  const press = state.active.get(pointerId);
  if (!press) return false;
  if (Math.hypot(x - press.x, y - press.y) < PRESS_SLOP) return false;
  if (now - press.last < gapMs) return false;
  press.last = now;
  return true;
}

export function pressUp(state, pointerId) {
  state.active.delete(pointerId);
}

/** Trim a typed fish name so it can sit inside the body glyph. */
export function sanitizeFishName(name, max = NAME_MAX) {
  const cleaned = String(name ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(cleaned).slice(0, max).join('');
}

/**
 * Place a name in the belly, keeping the tail and the head.
 * `><(((°>` becomes `><(((goldie°>`; `<><` becomes `<bub><`.
 */
export function glyphFor(species, vx, name = '') {
  const glyph = vx < 0 ? species.left : species.right;
  const label = sanitizeFishName(name);
  if (!label) return glyph;
  if (vx < 0) {
    const cut = glyph.length > 3 ? 2 : 1;
    return `${glyph.slice(0, cut)}${label}${glyph.slice(cut)}`;
  }
  const cut = glyph.length > 3 ? glyph.length - 2 : glyph.length - 1;
  return `${glyph.slice(0, cut)}${label}${glyph.slice(cut)}`;
}

export function poofRemaining(now, stuckAt, poofMs = POOF_MS) {
  return Math.max(0, poofMs - (now - stuckAt));
}

/**
 * Viewport aspect is what the page can lay out.
 * `screenOrientation` is the device reading, when the browser provides one.
 */
export function classifyOrientation(width, height, screenOrientation) {
  const type = screenOrientation?.type || 'unknown';
  const angle = Number.isFinite(screenOrientation?.angle) ? screenOrientation.angle : null;
  const portrait = height > width;
  return {
    type,
    angle,
    portrait,
    label: portrait ? 'portrait' : 'landscape',
  };
}

export function formatOrientation(orientation, width, height) {
  const label = orientation?.label ?? 'screen';
  const box = `${Math.round(width)}×${Math.round(height)}`;
  const windowPart = `window ${label} ${box}`;
  if (!orientation || orientation.type === 'unknown') return windowPart;
  const angle = orientation.angle == null ? '' : ` ${orientation.angle}°`;
  return `${windowPart} · screen ${orientation.type}${angle}`;
}

/** Degrees to spin the tank so it visually follows a turn of the screen. */
export function spinDegrees(prev, next) {
  if (!prev || !next) return 0;
  if (prev.angle != null && next.angle != null && prev.angle !== next.angle) {
    let delta = prev.angle - next.angle;
    delta = ((((delta + 180) % 360) + 360) % 360) - 180;
    if (delta !== 0) return delta;
  }
  if (prev.portrait !== next.portrait) return prev.portrait ? -90 : 90;
  return 0;
}

export function pickVelocity(rand, speed) {
  let angle = rand() * Math.PI * 2;
  const half = Math.PI / 2;
  const mod = ((angle % half) + half) % half;
  if (mod < AXIS_MARGIN) angle += 0.5;
  else if (mod > half - AXIS_MARGIN) angle -= 0.5;
  return {
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

export function cruiseSpeed(rand, bounds) {
  const shorter = Math.max(1, Math.min(bounds.width, bounds.height));
  const base = Math.max(70, Math.min(150, shorter * 0.28));
  return base * (0.85 + rand() * 0.4);
}
