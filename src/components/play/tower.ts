/**
 * Cushion Tower. Cushions slide in from the sides; hop at the right moment and she lands on them.
 * Pure and deterministic: the screen only draws what is in here. Distances are in points.
 */
export const THICK = 40;
export const HALF = 74;
/** half of her, at the paws */
const BODY = 20;
/** landing this close to the middle is perfect */
export const PERFECT = 9;
/** every so many perfect landings in a row, a free cushion grows under her */
export const BONUS_EVERY = 4;
/** how many cushions are kept on screen */
export const SLOTS = 16;
export const MOON = 50;

const GRAVITY = 3600;
const HOP = 960;

export type TowerEvent = 'hop' | 'land' | 'perfect' | 'bonus' | 'bump';

export type Tower = {
  /** 0 waiting, 1 climbing, 2 tumbling down */
  on: number;
  t: number;
  /** cushions under her */
  n: number;
  /** her feet above the top cushion, and how fast they rise */
  y: number;
  vy: number;
  up: boolean;
  /** the cushion on its way: centre (0 = middle of the tower), direction, speed, width, pause before it comes */
  x: number;
  dir: number;
  v: number;
  w: number;
  wait: number;
  /** where the last cushions ended up, by slot */
  off: number[];
  wid: number[];
  /** perfect landings in a row */
  run: number;
  /** 0..1 while a free cushion grows */
  grow: number;
  /** a tap that came a moment too early still counts */
  want: number;
  /** squash of the whole pile */
  q: number;
  vq: number;
  /** the tumble */
  fx: number;
  fvx: number;
  rot: number;
  vrot: number;
  reach: number;
  seed: number;
};

function next(s: Tower) {
  'worklet';
  s.seed = (s.seed * 16807.13 + 1.7) % 9973.7;
  return s.seed / 9973.7;
}

/** Points per second for cushion `n`, before a little mood of its own (`r` 0..1). */
export function towerSpeed(n: number, r = 0.5) {
  'worklet';
  const base = 240 + 210 * (1 - Math.exp(-n / 24));
  const wild = n < 12 ? 0 : Math.min(0.22, (n - 12) * 0.012);
  return base * (1 + (r * 2 - 1) * wild);
}

export function towerWidth(n: number) {
  'worklet';
  return Math.max(0.68, 1 - Math.max(0, n - 8) * 0.008);
}

/** Get cushion `s.n + 1` ready on one of the sides. */
function send(s: Tower, wait: number) {
  'worklet';
  const n = s.n;
  const same = n > 14 && next(s) < 0.28;
  s.dir = same ? s.dir : -s.dir;
  s.w = towerWidth(n);
  // wide screens: the same time to react as on a phone
  s.v = towerSpeed(n, next(s)) * Math.max(1, s.reach / 272);
  s.x = -s.dir * s.reach;
  s.wait = wait;
}

export function newTower(width: number, seed = 4211.3): Tower {
  const s: Tower = {
    on: 0, t: 0, n: 0, y: 0, vy: 0, up: false, x: 0, dir: 1, v: 0, w: 1, wait: 0.35,
    off: Array.from({ length: SLOTS }, () => 0), wid: Array.from({ length: SLOTS }, () => 1),
    run: 0, grow: 1, want: 0, q: 0, vq: 0, fx: 0, fvx: 0, rot: 0, vrot: 0, reach: width / 2 + HALF + 6, seed,
  };
  send(s, 0.35);
  return s;
}

/** How high the top of the pile is. */
export function pile(s: Tower) {
  'worklet';
  return (s.n - 1 + s.grow) * THICK;
}

export function hop(s: Tower): boolean {
  'worklet';
  if (s.on !== 1) return false;
  if (s.up || s.grow < 1) {
    s.want = 0.13;
    return false;
  }
  s.up = true;
  s.vy = HOP;
  s.want = 0;
  return true;
}

function put(s: Tower, x: number) {
  'worklet';
  s.n += 1;
  s.off[s.n % SLOTS] = x;
  s.wid[s.n % SLOTS] = s.w;
}

/** One frame. Returns what happened, if anything. */
export function stepTower(s: Tower, dtSec: number): TowerEvent | null {
  'worklet';
  const dt = Math.min(0.05, Math.max(0, dtSec));
  const steps = Math.max(1, Math.ceil(dt / 0.006));
  const h = dt / steps;
  let event: TowerEvent | null = null;
  for (let i = 0; i < steps; i++) {
    s.t += h;
    s.vq += (-s.q * 520 - s.vq * 17) * h;
    s.q += s.vq * h;
    if (s.on === 2) {
      s.vy -= 2300 * h;
      s.y += s.vy * h;
      s.fx += s.fvx * h;
      s.rot += s.vrot * h;
      continue;
    }
    if (s.on !== 1) continue;
    if (s.grow < 1) {
      s.grow = Math.min(1, s.grow + h * 4.2);
      if (s.grow < 1) continue;
    }
    if (s.want > 0) {
      s.want -= h;
      if (!s.up) {
        s.up = true;
        s.vy = HOP;
        s.want = 0;
        event = event ?? 'hop';
      }
    }
    if (s.wait > 0) s.wait -= h;
    else s.x += s.dir * s.v * h;
    // it slipped away under her: no harm done, another one is on its way
    if (s.x * s.dir > s.reach) {
      s.run = 0;
      send(s, 0.1);
    }

    const half = HALF * s.w;
    if (s.up) {
      const before = s.y;
      s.vy -= GRAVITY * h;
      s.y += s.vy * h;
      if (s.vy < 0 && before >= THICK && s.y <= THICK && Math.abs(s.x) <= half + 10) {
        const perfect = Math.abs(s.x) <= PERFECT;
        put(s, perfect ? 0 : s.x);
        s.y = 0;
        s.vy = 0;
        s.up = false;
        s.vq += 7;
        s.run = perfect ? s.run + 1 : 0;
        if (perfect && s.run % BONUS_EVERY === 0) {
          put(s, 0);
          s.grow = 0;
          send(s, 0.25);
          return 'bonus';
        }
        send(s, 0.14);
        return perfect ? 'perfect' : 'land';
      }
      if (s.y <= 0) {
        s.y = 0;
        s.vy = 0;
        s.up = false;
        s.vq += 5;
      }
    }
    if (s.wait <= 0 && Math.abs(s.x) < half + BODY - 4 && s.y < 14) {
      s.on = 2;
      s.up = true;
      s.vy = 640;
      s.fvx = s.dir * 210;
      s.vrot = s.dir * 330;
      return 'bump';
    }
  }
  return event;
}
