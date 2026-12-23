/**
 * Snack Shower. Food falls from the sky and she runs under it with her mouth open.
 * Pure and deterministic, in points; `x` counts from the middle of the screen, `y` from the top.
 */
export const FULL_HEARTS = 3;
export const COIN_WORTH = 3;
/** seconds the star keeps pulling snacks towards her */
export const PULL_S = 6;

/** caught in a row for an extra helping, and how much that is */
export const COMBO = 10;
export const COMBO_WORTH = 5;

/** 0 fish, 1 coin, 2 burr, 3 heart, 4 star */
export type DropKind = 0 | 1 | 2 | 3 | 4;
/** What each slot on the screen can be. */
export const POOL: readonly DropKind[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 4];
export type Drop = { on: boolean; k: DropKind; x: number; y: number; v: number; r: number; vr: number; sway: number };
export type RainEvent = { what: 'fish' | 'coin' | 'burr' | 'heart' | 'star' | 'miss' | 'combo' | 'feast'; x: number; y: number };

export type Rain = {
  /** 0 waiting, 1 raining, 2 over */
  on: number;
  t: number;
  drops: Drop[];
  /** seconds until the next one */
  next: number;
  /** where she is, where the finger wants her, and how fast she runs (points per second) */
  x: number;
  to: number;
  vx: number;
  hearts: number;
  score: number;
  /** caught in a row */
  run: number;
  pull: number;
  /** seconds left of a fish rain (nothing but snacks), and when the next one starts */
  feast: number;
  feastAt: number;
  /** a moment to recover after a burr */
  safe: number;
  /** distance from her open mouth to the closest snack */
  near: number;
  /** what to look at */
  lx: number;
  ly: number;
  lastX: number;
  half: number;
  mouth: number;
  seed: number;
};

function rnd(s: Rain) {
  'worklet';
  s.seed = (s.seed * 16807.13 + 1.7) % 9973.7;
  return s.seed / 9973.7;
}

/** How wild the weather is after `t` seconds: seconds between drops, falling speed, share of burrs. */
export function weatherAt(t: number) {
  'worklet';
  const p = 1 - Math.exp(-t / 42);
  return { gap: 0.95 - 0.6 * p, fall: 205 + 235 * p, burrs: t < 5 ? 0 : 0.1 + 0.3 * p };
}

export function newRain(width: number, mouth: number, seed = 731.9): Rain {
  return {
    on: 0, t: 0, drops: POOL.map((k) => ({ on: false, k, x: 0, y: -100, v: 0, r: 0, vr: 0, sway: 0 })), feast: 0, feastAt: 20,
    next: 0.2, x: 0, to: 0, vx: 0, hearts: FULL_HEARTS, score: 0, run: 0, pull: 0, safe: 0, near: 9999, lx: 0, ly: 0, lastX: 0,
    half: Math.min(width, 560) / 2 - 60, mouth, seed,
  };
}

function drop(s: Rain) {
  'worklet';
  const w = weatherAt(s.t);
  const r = rnd(s);
  let k: DropKind = 0;
  if (s.feast > 0) k = r > 0.84 ? 1 : 0;
  else if (r < w.burrs) k = 2;
  else if (r > 0.982 && s.t > 12) k = 4;
  else if (r > 0.95 && s.hearts < FULL_HEARTS) k = 3;
  else if (r > 0.86) k = 1;
  let d: Drop | null = null;
  for (let i = 0; i < s.drops.length; i++) if (!s.drops[i].on && s.drops[i].k === k) d = s.drops[i];
  if (!d) return;
  // never out of reach: the next snack lands within a run of the last one; burrs like to aim at her
  const span = s.feast > 0 ? 70 : Math.min(s.half, 95 + s.t * 2.2) * 1.5;
  const at = k === 2 ? s.x + (rnd(s) * 2 - 1) * 90 : s.lastX + (rnd(s) * 2 - 1) * span;
  d.on = true;
  d.x = Math.max(-s.half, Math.min(s.half, at));
  d.y = -40;
  d.v = s.feast > 0 ? 300 : w.fall * (0.86 + rnd(s) * 0.3) * (k === 2 ? 0.94 : 1);
  d.r = rnd(s) * 360;
  d.vr = (rnd(s) * 2 - 1) * (k === 2 ? 240 : 90);
  d.sway = rnd(s) * 6.28;
  if (k !== 2) s.lastX = d.x;
}

const NAMES = ['fish', 'coin', 'burr', 'heart', 'star'] as const;

/** One frame. Returns everything that happened. */
export function stepRain(s: Rain, dtSec: number, height: number): RainEvent[] {
  'worklet';
  const dt = Math.min(0.05, Math.max(0, dtSec));
  const out: RainEvent[] = [];
  // she runs after the finger, a little breathless
  const before = s.x;
  s.x += (s.to - s.x) * (1 - Math.exp(-dt * 15));
  const v = dt > 0 ? (s.x - before) / dt : 0;
  s.vx += (v - s.vx) * (1 - Math.exp(-dt * 12));
  if (s.on !== 1) {
    s.near = 9999;
    return out;
  }
  s.t += dt;
  s.pull = Math.max(0, s.pull - dt);
  s.safe = Math.max(0, s.safe - dt);
  s.feast = Math.max(0, s.feast - dt);
  if (s.t > s.feastAt) {
    s.feast = 3.6;
    s.feastAt = s.t + 27;
    s.next = 0.5;
    out.push({ what: 'feast', x: 0, y: 0 });
  }
  s.next -= dt;
  if (s.next <= 0) {
    drop(s);
    s.next = s.feast > 0 ? 0.17 : weatherAt(s.t).gap * (0.75 + rnd(s) * 0.5);
  }
  let near = 9999;
  let low = -999;
  for (let i = 0; i < s.drops.length; i++) {
    const d = s.drops[i];
    if (!d.on) continue;
    d.y += d.v * dt;
    d.r += d.vr * dt;
    const good = d.k !== 2;
    if (good && s.pull > 0 && d.y > height * 0.12) d.x += (s.x - d.x) * (1 - Math.exp(-dt * 4.6));
    // the last bit: straight into her mouth
    if (good && Math.abs(d.x - s.x) < 60 && d.y > s.mouth - 105) d.x += (s.x - d.x) * (1 - Math.exp(-dt * 10));
    const dx = d.x - s.x;
    const dy = d.y - s.mouth;
    if (good && dy < 30) {
      const far = Math.hypot(dx, dy);
      if (far < near) near = far;
      if (d.y > low) {
        low = d.y;
        s.lx = d.x;
        s.ly = d.y;
      }
    }
    // snacks are easy to catch, burrs are easy to dodge
    if (good ? Math.abs(dx) < 58 && dy > -26 && dy < 74 : Math.abs(dx) < 33 && dy > -30 && dy < 92) {
      if (!good && s.safe > 0) continue;
      d.on = false;
      out.push({ what: NAMES[d.k], x: d.x, y: d.y });
      if (d.k === 0 || d.k === 1) {
        s.score += d.k ? COIN_WORTH : 1;
        s.run += 1;
        if (s.run % COMBO === 0) {
          s.score += COMBO_WORTH;
          out.push({ what: 'combo', x: d.x, y: d.y });
        }
      } else if (d.k === 3) s.hearts = Math.min(FULL_HEARTS, s.hearts + 1);
      else if (d.k === 4) s.pull = PULL_S;
      else {
        s.hearts -= 1;
        s.run = 0;
        s.safe = 1.3;
        if (s.hearts <= 0) {
          s.on = 2;
          for (let j = 0; j < s.drops.length; j++) s.drops[j].on = false;
          return out;
        }
      }
    } else if (d.y > height + 50) {
      d.on = false;
      if (d.k === 0 || d.k === 1) {
        s.run = 0;
        out.push({ what: 'miss', x: d.x, y: d.y });
      }
    }
  }
  if (low < 0) s.ly = 0;
  s.near = near;
  return out;
}
