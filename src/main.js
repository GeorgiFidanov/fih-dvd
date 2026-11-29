import './style.css';
import {
  BURST,
  COLORS,
  FLAKES,
  POOF_MS,
  SPECIES,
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
  spinDegrees,
  stepBody,
} from './tank.js';

const DEFAULT_NAMES = ['maznio', 'telec', 'antonio'];
const NAME_KEY = 'fih-nam';
const FLAKE_CAP = 80;
const POOF_HOLD_MS = 680;

const crt = document.querySelector('#crt');
const tank = document.querySelector('#tank');
const water = document.querySelector('#water');
const sand = document.querySelector('#sand');
const foodLayer = document.querySelector('#food');
const fishLayer = document.querySelector('#fishes');
const bubbleLayer = document.querySelector('#bubbles');
const readout = document.querySelector('#orient-readout');
const status = document.querySelector('#status');

const fishes = [];
const flakes = [];
const presses = createPointerPresses();

let orientation = null;
let lastFrame = 0;
let lastStatus = '';
let waterKey = '';
let spinTimer = 0;
let swimming = false;

sand.textContent = '≈~'.repeat(80);

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function readDeviceOrientation() {
  const source = window.screen?.orientation;
  return classifyOrientation(window.innerWidth, window.innerHeight, source);
}

function syncOrientation() {
  const next = readDeviceOrientation();
  const spin = spinDegrees(orientation, next);
  orientation = next;
  readout.textContent = formatOrientation(next, tank.clientWidth || window.innerWidth, tank.clientHeight || window.innerHeight);
  document.documentElement.dataset.orientation = next.label;
  if (spin !== 0 && !reducedMotion()) {
    tank.style.setProperty('--spin-from', `${spin}deg`);
    crt.classList.remove('turning');
    void crt.offsetWidth;
    crt.classList.add('turning');
    window.clearTimeout(spinTimer);
    spinTimer = window.setTimeout(() => crt.classList.remove('turning'), 520);
  }
  layoutWater();
}

function layoutWater() {
  const width = tank.clientWidth;
  const height = tank.clientHeight;
  const cols = Math.max(8, Math.ceil(width / 9));
  const rows = Math.max(4, Math.ceil(height / 16));
  const key = `${cols}x${rows}`;
  if (key === waterKey) return;
  waterKey = key;
  const glyphs = '      .    ~     ·     °    ~   .       ';
  let text = '';
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      line += glyphs[(r * 17 + c * 13) % glyphs.length];
    }
    text += r === rows - 1 ? line : `${line}\n`;
  }
  water.textContent = text;
}

function tankBounds() {
  return {
    width: tank.clientWidth,
    height: Math.max(0, tank.clientHeight - sand.offsetHeight),
  };
}

function spawnBubbles() {
  const count = 7;
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('span');
    bit.textContent = i % 3 === 0 ? '°' : i % 3 === 1 ? 'o' : '.';
    bit.style.left = `${8 + ((i * 13) % 84)}%`;
    bit.style.animationDuration = `${7 + (i % 5) * 1.6}s`;
    bit.style.animationDelay = `${-i * 1.7}s`;
    bit.style.fontSize = `${11 + (i % 3) * 3}px`;
    bubbleLayer.appendChild(bit);
  }
}

function makeFish(bounds, name) {
  const el = document.createElement('span');
  el.className = 'fish';
  const fish = {
    el,
    name,
    species: SPECIES[Math.floor(Math.random() * SPECIES.length)],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w: 8,
    h: 8,
    fontSize: bounds.width < 640 ? 18 : 22,
    state: 'swim',
    stuckAt: 0,
    poofAt: 0,
    colorIndex: Math.floor(Math.random() * COLORS.length),
  };
  relaunch(fish, bounds);
  fishLayer.appendChild(el);
  paintFish(fish, performance.now());
  fish.w = el.offsetWidth || fish.fontSize * 4;
  fish.h = el.offsetHeight || fish.fontSize;
  fish.x = Math.random() * Math.max(1, bounds.width - fish.w);
  fish.y = Math.random() * Math.max(1, bounds.height - fish.h);
  return fish;
}

function relaunch(fish, bounds) {
  fish.state = 'swim';
  fish.fontSize = bounds.width < 640 ? 18 : 22;
  fish.species = SPECIES[Math.floor(Math.random() * SPECIES.length)];
  const speed = cruiseSpeed(Math.random, bounds);
  const velocity = pickVelocity(Math.random, speed);
  fish.vx = velocity.vx;
  fish.vy = velocity.vy;
  fish.w = fish.fontSize * 4.2;
  fish.h = fish.fontSize;
  fish.x = Math.random() * Math.max(1, bounds.width - fish.w);
  fish.y = Math.random() * Math.max(1, bounds.height * 0.75 - fish.h);
}

function paintFish(fish, now) {
  const poofing = fish.state === 'poof';
  fish.el.textContent = poofing ? '* poof *' : glyphFor(fish.species, fish.vx, fish.name);
  fish.el.style.fontSize = `${poofing ? Math.max(18, fish.fontSize * 0.45) : fish.fontSize}px`;
  fish.el.style.color = fish.state === 'swim' ? COLORS[fish.colorIndex % COLORS.length] : 'var(--stuck)';
  fish.el.style.zIndex = fish.state === 'swim' ? '3' : '1';
  fish.el.dataset.name = fish.name;
  const jiggle = fish.state === 'stuck' ? Math.sin(now / 90) * 2.2 : 0;
  fish.el.style.transform = `translate3d(${fish.x + jiggle}px, ${fish.y}px, 0) rotate(${jiggle * 0.8}deg)`;
  fish.el.style.opacity = poofing ? String(Math.max(0, 1 - (now - fish.poofAt) / POOF_HOLD_MS)) : '1';
}

function makeRoom(extra) {
  while (flakes.length + extra > FLAKE_CAP) {
    const edible = flakes.findIndex((flake) => flake.kind === 'flake');
    const index = edible === -1 ? 0 : edible;
    flakes[index].el.remove();
    flakes.splice(index, 1);
  }
}

function spawnFlake(x, y, opts = {}) {
  const kind = opts.kind ?? 'flake';
  makeRoom(1);
  const el = document.createElement('span');
  el.className = kind === 'burst' ? 'flake burst' : 'flake';
  const alphabet = kind === 'burst' ? BURST : FLAKES;
  el.textContent = alphabet[Math.floor(Math.random() * alphabet.length)];
  const flake = {
    el,
    x,
    y,
    vx: opts.vx ?? (Math.random() - 0.5) * 28,
    vy: opts.vy ?? 14 + Math.random() * 26,
    phase: Math.random() * Math.PI * 2,
    kind,
    born: performance.now(),
    life: opts.life ?? 12000 + Math.random() * 4000,
    size: kind === 'burst' ? 15 + Math.floor(Math.random() * 8) : 13 + Math.floor(Math.random() * 5),
    dead: false,
  };
  el.style.fontSize = `${flake.size}px`;
  foodLayer.appendChild(el);
  flakes.push(flake);
}

function tankPoint(clientX, clientY) {
  const rect = tank.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
  return { x, y, rect };
}

function fishAt(x, y) {
  let hit = null;
  let best = Infinity;
  for (const fish of fishes) {
    if (fish.state === 'poof') continue;
    if (!overlapsPoint(fish, x, y, 0)) continue;
    const dx = fish.x + fish.w / 2 - x;
    const dy = fish.y + fish.h / 2 - y;
    const dist = dx * dx + dy * dy;
    if (dist < best) {
      best = dist;
      hit = fish;
    }
  }
  return hit;
}

function sprinkle(clientX, clientY, count, exact = false) {
  const point = tankPoint(clientX, clientY);
  if (!point) return;
  const { x, y, rect } = point;
  for (let i = 0; i < count; i++) {
    const ox = exact ? 0 : (Math.random() + Math.random() - 1) * 42;
    const oy = exact ? 0 : (Math.random() + Math.random() - 1) * 32;
    spawnFlake(
      Math.min(rect.width - 6, Math.max(2, x + ox)),
      Math.min(rect.height - sand.offsetHeight - 6, Math.max(2, y + oy)),
    );
  }
}

function beginPoof(fish, now) {
  fish.state = 'poof';
  fish.poofAt = now;
  const cx = fish.x + fish.w / 2;
  const cy = fish.y + fish.h / 2;
  const bits = 18;
  makeRoom(bits);
  for (let i = 0; i < bits; i++) {
    const angle = (Math.PI * 2 * i) / bits + Math.random() * 0.2;
    const speed = 90 + Math.random() * 180;
    spawnFlake(cx, cy, {
      kind: 'burst',
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 600 + Math.random() * 350,
    });
  }
}

function statusLine(now) {
  const parts = fishes.map((fish) => {
    if (fish.state === 'stuck') {
      const seconds = Math.ceil(poofRemaining(now, fish.stuckAt) / 1000);
      return `${fish.name} wedged ${seconds}s`;
    }
    if (fish.state === 'poof') return `${fish.name} poof`;
    return `${fish.name} ${Math.round(fish.fontSize)}px`;
  });
  const edible = flakes.reduce((count, flake) => count + (flake.kind === 'flake' && !flake.dead ? 1 : 0), 0);
  return `${parts.join('  ·  ')}  ·  flakes ${edible}`;
}

function tick(now) {
  const dt = Math.min(0.032, lastFrame ? (now - lastFrame) / 1000 : 0.016);
  lastFrame = now;
  const bounds = tankBounds();
  if (bounds.width < 2 || bounds.height < 2) return;

  for (const flake of flakes) {
    if (flake.kind === 'burst') {
      flake.x += flake.vx * dt;
      flake.y += flake.vy * dt;
    } else {
      flake.x += (flake.vx + Math.sin(now / 260 + flake.phase) * 16) * dt;
      flake.y += flake.vy * dt;
    }
    const age = now - flake.born;
    const sunk = flake.kind === 'flake' && flake.y > bounds.height + 8;
    const gone = flake.x < -30 || flake.x > bounds.width + 30 || flake.y < -40;
    if (age > flake.life || sunk || (flake.kind === 'burst' && gone)) flake.dead = true;
  }

  for (const fish of fishes) {
    if (fish.state === 'poof') {
      if (now - fish.poofAt > POOF_HOLD_MS) {
        relaunch(fish, bounds);
        paintFish(fish, now);
        fish.w = fish.el.offsetWidth || fish.w;
        fish.h = fish.el.offsetHeight || fish.h;
      }
      continue;
    }

    if (fish.state === 'swim') {
      const next = stepBody(fish, dt, bounds);
      fish.x = next.x;
      fish.y = next.y;
      fish.vx = next.vx;
      fish.vy = next.vy;
      if (next.bouncedX || next.bouncedY) fish.colorIndex += 1;
      if (isWedged(fish.w, fish.h, bounds)) {
        fish.state = 'stuck';
        fish.stuckAt = now;
        fish.vx = 0;
        fish.vy = 0;
      }
    } else if (!isWedged(fish.w, fish.h, bounds)) {
      fish.state = 'swim';
      const velocity = pickVelocity(Math.random, cruiseSpeed(Math.random, bounds));
      fish.vx = velocity.vx;
      fish.vy = velocity.vy;
    } else if (now - fish.stuckAt >= POOF_MS) {
      beginPoof(fish, now);
    }

    if (fish.state === 'stuck') {
      fish.x = (bounds.width - fish.w) / 2;
      fish.y = (bounds.height - fish.h) / 2;
    }
  }

  for (const flake of flakes) {
    if (flake.dead || flake.kind !== 'flake') continue;
    const px = flake.x + flake.size * 0.35;
    const py = flake.y + flake.size * 0.45;
    let eater = null;
    let best = Infinity;
    for (const fish of fishes) {
      if (fish.state === 'poof') continue;
      if (!overlapsPoint(fish, px, py, eatPad(fish.fontSize))) continue;
      const dx = fish.x + fish.w / 2 - px;
      const dy = fish.y + fish.h / 2 - py;
      const dist = dx * dx + dy * dy;
      if (dist < best) {
        best = dist;
        eater = fish;
      }
    }
    if (!eater) continue;
    flake.dead = true;
    if (eater.state === 'swim') eater.fontSize = growFont(eater.fontSize);
  }

  for (const fish of fishes) paintFish(fish, now);
  for (const flake of flakes) {
    if (flake.dead) continue;
    flake.el.style.transform = `translate3d(${flake.x}px, ${flake.y}px, 0)`;
    if (flake.kind === 'burst') {
      flake.el.style.opacity = String(Math.max(0, 1 - (now - flake.born) / flake.life));
    }
  }

  for (let i = flakes.length - 1; i >= 0; i--) {
    if (!flakes[i].dead) continue;
    flakes[i].el.remove();
    flakes.splice(i, 1);
  }

  for (const fish of fishes) {
    fish.w = fish.el.offsetWidth;
    fish.h = fish.el.offsetHeight;
  }

  const line = statusLine(now);
  if (line !== lastStatus) {
    status.textContent = line;
    lastStatus = line;
    status.classList.toggle('alert', fishes.some((fish) => fish.state !== 'swim'));
  }
}

function frame(now) {
  try {
    tick(now);
  } catch (error) {
    status.textContent = `tank fault: ${error instanceof Error ? error.message : 'unknown'}`;
    console.error(error);
    return;
  }
  requestAnimationFrame(frame);
}

tank.addEventListener('pointerdown', (event) => {
  if (!swimming || event.button !== 0) return;
  const point = tankPoint(event.clientX, event.clientY);
  if (!point) return;
  const now = performance.now();
  if (!pressDown(presses, event.pointerId, point.x, point.y, now)) return;
  event.preventDefault();
  try {
    tank.setPointerCapture?.(event.pointerId);
  } catch {
    /* a drag can still feed while the pointer stays over the tank */
  }
  const onFish = fishAt(point.x, point.y);
  sprinkle(event.clientX, event.clientY, onFish ? 1 : 12, Boolean(onFish));
});

tank.addEventListener('pointermove', (event) => {
  if (!swimming) return;
  const now = performance.now();
  const point = tankPoint(event.clientX, event.clientY);
  if (!point) return;
  if (!pressMove(presses, event.pointerId, point.x, point.y, now)) return;
  const onFish = fishAt(point.x, point.y);
  sprinkle(event.clientX, event.clientY, onFish ? 1 : 3, Boolean(onFish));
});

function endPointer(event) {
  pressUp(presses, event.pointerId);
}

tank.addEventListener('pointerup', endPointer);
tank.addEventListener('pointercancel', endPointer);
tank.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('resize', syncOrientation);
window.addEventListener('orientationchange', syncOrientation);
window.screen?.orientation?.addEventListener?.('change', syncOrientation);
window.matchMedia('(orientation: portrait)').addEventListener('change', syncOrientation);

function savedNames() {
  try {
    const raw = JSON.parse(localStorage.getItem(NAME_KEY) || 'null');
    if (!Array.isArray(raw)) return DEFAULT_NAMES.slice();
    return DEFAULT_NAMES.map((fallback, index) => sanitizeFishName(raw[index]) || fallback);
  } catch {
    return DEFAULT_NAMES.slice();
  }
}

function startSwimming(names) {
  if (swimming) return;
  swimming = true;
  const opening = tankBounds();
  for (const name of names) fishes.push(makeFish(opening, name));
  requestAnimationFrame(frame);
}

function openNameGate() {
  const form = document.querySelector('#name-gate');
  const remembered = savedNames();
  remembered.forEach((name, index) => {
    form.elements[`fish${index}`].value = name;
  });
  status.textContent = 'name your fish';
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const names = DEFAULT_NAMES.map((fallback, index) => {
      return sanitizeFishName(form.elements[`fish${index}`].value) || fallback;
    });
    try {
      localStorage.setItem(NAME_KEY, JSON.stringify(names));
    } catch {
      /* the names still swim for this visit */
    }
    form.hidden = true;
    startSwimming(names);
  });
  form.hidden = false;
  form.elements.fish0.focus();
}

spawnBubbles();
syncOrientation();
openNameGate();
