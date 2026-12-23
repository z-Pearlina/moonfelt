import { RIG } from './rig';

/**
 * The kitten's body language. A pure function advances a handful of springs each frame, so every
 * movement flows into the next one and she can always be interrupted (petted, called, fed).
 */
export type CatMood =
  | 'idle' // looks around, blinks, breathes
  | 'pet' // finger on the wool: leans in, eyes shut, purring
  | 'bliss' // long cuddle
  | 'eat'
  | 'crouch' // just before a jump
  | 'jump'
  | 'air' // in the air for as long as a game says so
  | 'watch' // follows something, wiggles before the pounce
  | 'yum'
  | 'no'
  | 'wake' // a big stretch
  | 'droop' // hungry, tired or lonely
  | 'sleep'
  | 'sad'
  | 'sick'
  | 'hooray' // both paws up
  | 'wave'
  | 'dance'
  | 'tickle' // belly rubs: rolls over laughing
  | 'giggle' // paws over her mouth
  | 'wash'
  | 'yawn'
  | 'meow'
  | 'sing'
  | 'sneeze'
  | 'knead' // making biscuits
  | 'pat' // one paw taps the floor
  | 'loaf' // lies down, wide awake
  | 'hop' // little steps across the room
  | 'twirl'
  | 'flip' // backflip
  | 'dizzy'
  | 'catch' // under falling snacks: nose up, mouth ready
  | 'five'; // paw up, waiting for yours

const POSE_OF: Record<CatMood, number> = {
  idle: 1, pet: 1, bliss: 2, eat: 3, crouch: 1, jump: 4, air: 4, watch: 1, yum: 1, no: 1, wake: 1, droop: 1, sleep: 5, sad: 6, sick: 6,
  hooray: 7, wave: 7, dance: 7, tickle: 4, giggle: 3, wash: 3, yawn: 8, meow: 8, sing: 8, sneeze: 1, knead: 1, pat: 1, loaf: 9, hop: 1, twirl: 7, flip: 4, dizzy: 1, five: 7, catch: 1,
};
/** Every move she knows. */
export const MOODS = Object.keys(POSE_OF) as readonly CatMood[];
/** Everything that can be drawn, back to front. 10 and 11 are the raised arms of poses 4 and 7: loose pieces, like a jointed doll. */
export const LAYERS = [10, 11, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** How long the moves that play once take. */
export const MOVE_MS: Partial<Record<CatMood, number>> = {
  hooray: 1500, wave: 1900, dance: 4200, yawn: 1700, meow: 750, sing: 3600, sneeze: 1450, knead: 3200, pat: 1100, twirl: 1000, flip: 950, wash: 2900, giggle: 1300, wake: 1400, dizzy: 1600, tickle: 1800,
};

/** Which wool texture a mood shows at `mt` seconds. Some moves swap between two, like stop motion. */
export function poseAt(mood: CatMood, mt: number, vel = 0): number {
  'worklet';
  if (mood === 'catch') return vel > 0.5 ? 8 : 1;
  if (mood === 'yawn') return mt > 0.24 && mt < 1.3 ? 8 : 1;
  if (mood === 'meow') return mt < 0.52 ? 8 : 1;
  if (mood === 'sing') return (mt * 1.4) % 1 < 0.62 ? 8 : 1;
  return POSE_OF[mood];
}

export type CatInput = {
  mood: CatMood;
  key: number;
  /** finger on the cat, in frame units */
  down: number;
  fx: number;
  fy: number;
  vx: number;
  vy: number;
  /** something worth looking at (0 = nothing) */
  look: number;
  lx: number;
  ly: number;
  /** which way she moves (-1 left, 1 right) and how fast she rises (1) or falls (-1); for `catch`, 1 opens her mouth */
  dir?: number;
  vel?: number;
};

export type CatEnv = { tint: number[]; amb: number[]; lamp: number[]; glow: number; sick: number };

export type CatState = {
  t: number;
  mt: number;
  mood: CatMood;
  key: number;
  pose: number;
  prev: number;
  swap: number;
  x: number[];
  v: number[];
  goal: number[];
  lookAt: number;
  lookX: number;
  lookY: number;
  tilt: number;
  blinkAt: number;
  blink: number;
  earAt: number;
  /** the whole toy: lifted off the floor (frame units), turned (degrees), and which way it faces (1 .. -1) */
  y: number;
  rot: number;
  vrot: number;
  flip: number;
  boil: number;
  seed: number;
  /** light on her wool, eased so lamps never pop */
  amb: number[];
  lamp: number[];
  glow: number;
};

// spring indexes
const HA = 0, HX = 1, HY = 2, TX = 3, TY = 4, HS = 5, TS = 6, TC = 7, EL = 8, ER = 9, SX = 10, SY = 11, LEAN = 12, LID = 13, CUR = 14, BL = 15, GX = 16, GY = 17, PX = 18, PY = 19, BR = 20, AL = 21, AR = 22, LL = 23, LR = 24;
const REST = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const STIFF = [70, 90, 90, 55, 55, 120, 26, 22, 150, 150, 210, 210, 60, 1300, 160, 14, 110, 110, 130, 130, 60, 240, 240, 320, 320];
const ZETA = [0.7, 0.8, 0.8, 0.85, 0.85, 0.6, 0.38, 0.45, 0.34, 0.34, 0.33, 0.33, 0.6, 1, 1, 1, 0.9, 0.9, 0.55, 0.55, 1, 0.55, 0.55, 0.75, 0.75];

export const JUMP_MS = 620;
export const CHEW_MS = 2500;
/** One little step while she hops around the room. */
export const HOP_MS = 330;

export function initialCat(mood: CatMood = 'idle'): CatState {
  return {
    t: 0, mt: 0, mood, key: 0, pose: poseAt(mood, 0), prev: 0, swap: 1,
    x: REST.slice(), v: REST.map(() => 0), goal: REST.slice(),
    lookAt: 1.2, lookX: 0, lookY: 0, tilt: 0, blinkAt: 1.6, blink: -1, earAt: 2.4, y: 0, rot: 0, vrot: 0, flip: 1, boil: 0, seed: 7.13,
    amb: [], lamp: [], glow: 0,
  };
}

function rnd(s: CatState) {
  'worklet';
  s.seed = (s.seed * 16807.13) % 9973.7;
  return s.seed / 9973.7;
}
function clamp(v: number, a: number, b: number) {
  'worklet';
  return v < a ? a : v > b ? b : v;
}
function ease(p: number) {
  'worklet';
  return p * p * (3 - 2 * p);
}

/** One frame. Mutates and returns `s`. */
export function stepCat(s: CatState, i: CatInput, dtMs: number): CatState {
  'worklet';
  const dt = clamp(dtMs / 1000, 0, 0.05);
  s.t += dt;
  s.mt += dt;
  if (i.mood !== s.mood || i.key !== s.key) {
    if (i.mood === 'yum' || i.mood === 'hooray') s.v[SY] += 2.4;
    if (i.mood === 'crouch') s.v[SY] -= 1.2;
    s.mood = i.mood;
    s.key = i.key;
    s.mt = 0;
    s.y = 0;
  }
  const next = poseAt(s.mood, s.mt, i.vel);
  if (next !== s.pose) {
    s.prev = s.pose;
    s.pose = next;
    s.swap = 0;
    // little stop-motion squash that hides the swap
    s.v[SY] -= 2.6;
    s.v[SX] += 1.7;
  }
  s.swap = Math.min(1, s.swap + dt / 0.2);
  s.boil = Math.floor(s.t * 7);

  const g = s.goal;
  for (let k = 0; k < g.length; k++) g[k] = REST[k];
  const t = s.t;
  const mt = s.mt;
  const mood = s.mood;
  const dir = i.dir ?? 0;
  let lid = 0;
  let curve = 0.35;
  let canBlink = true;
  let breathe = 1;
  let pace = 3.4;
  let purr = 0;
  let turn = 0; // whole body, degrees
  let face = 1; // 1 = as she was sewn, -1 = mirrored

  // tail always has a life of its own
  g[TS] = 0.06 * Math.sin(t * 1.15) + 0.025 * Math.sin(t * 2.7 + 1);
  g[TC] = 0.11 * Math.sin(t * 0.83 + 0.8);

  // look around, or at whatever is interesting
  if (t > s.lookAt) {
    s.lookAt = t + 1.8 + rnd(s) * 3.4;
    const away = rnd(s) < 0.68;
    s.lookX = away ? (rnd(s) * 2 - 1) * 24 : 0;
    s.lookY = away ? (rnd(s) * 2 - 1) * 9 : 0;
    s.tilt = (rnd(s) * 2 - 1) * 0.055;
  }
  if (t > s.earAt) {
    s.earAt = t + 2.2 + rnd(s) * 4.5;
    const kick = 5.5 + rnd(s) * 4;
    if (rnd(s) < 0.5) s.v[EL] -= kick;
    else s.v[ER] += kick;
    if (rnd(s) < 0.25) s.v[TS] += 1.6;
  }

  if (mood === 'idle' || mood === 'watch' || mood === 'droop' || mood === 'loaf' || mood === 'knead' || mood === 'pat' || mood === 'hop' || mood === 'catch') {
    let lx = s.lookX;
    let ly = s.lookY;
    let tilt = s.tilt;
    if (i.look > 0) {
      lx = clamp((i.lx - 552) / 420, -1, 1) * 30;
      ly = clamp((i.ly - 592) / 420, -1, 1) * 17;
      tilt = lx * 0.0026;
    }
    const soft = mood === 'loaf' ? 0.6 : 1;
    g[TX] = lx * soft;
    g[TY] = ly * soft;
    g[HA] = tilt * soft;
    g[HX] = lx * 0.35 * soft;
    g[GX] = lx * 0.2;
    g[GY] = ly * 0.2;
    g[LEAN] = mood === 'loaf' ? 0 : lx * 0.25;
  }

  if (mood === 'watch') {
    // ears forward, bottom wiggle, then pounce
    g[EL] = 0.1;
    g[ER] = -0.1;
    if (mt > 0.35) g[LEAN] += Math.sin(mt * 26) * 9;
    g[SY] = mt > 0.3 ? 0.955 : 1;
    g[TS] = 0.16 * Math.sin(mt * 11);
    canBlink = false;
  } else if (mood === 'droop') {
    lid = 0.6;
    curve = 0.55;
    g[HY] = 9 + Math.sin(t * 0.9) * 3;
    g[EL] = -0.24;
    g[ER] = 0.24;
    g[TS] *= 0.4;
    pace = 4.4;
  } else if (mood === 'pet') {
    const nx = clamp((i.fx - 552) / 300, -1, 1);
    const ny = clamp((i.fy - 600) / 420, -1, 1);
    lid = 1;
    curve = 1;
    canBlink = false;
    g[HA] = nx * 0.1;
    g[HX] = nx * 16;
    g[HY] = -5 + ny * 6;
    g[HS] = ny < -0.2 ? -0.025 : 0.01;
    g[TX] = nx * 14;
    g[TY] = ny * 8;
    g[EL] = -0.2 - Math.max(0, -nx) * 0.1;
    g[ER] = 0.2 + Math.max(0, nx) * 0.1;
    g[BL] = 0.85;
    g[TS] = 0.13 * Math.sin(t * 3.1);
    g[TC] = 0.16 * Math.sin(t * 2.3);
    // happy paws
    g[LL] = -Math.max(0, Math.sin(mt * 5)) * 16;
    g[LR] = -Math.max(0, -Math.sin(mt * 5)) * 16;
    purr = 1;
    breathe = 1.35;
    pace = 2.6;
  } else if (mood === 'bliss') {
    g[HA] = 0.05 * Math.sin(t * 2.1);
    g[HX] = 8 * Math.sin(t * 2.1);
    g[HY] = 3 * Math.sin(t * 4.2);
    g[EL] = -0.1 + 0.05 * Math.sin(t * 2.1);
    g[ER] = 0.1;
    g[BL] = 0.6;
    g[TS] = 0.12 * Math.sin(t * 2.6);
    purr = 1;
    breathe = 1.5;
    pace = 2.6;
  } else if (mood === 'eat') {
    const chew = Math.abs(Math.sin(mt * 9.2));
    const done = mt * 1000 > CHEW_MS;
    g[HY] = done ? 0 : chew * 11;
    g[HS] = done ? 0 : chew * 0.018;
    g[HA] = 0.025 * Math.sin(mt * 4.6);
    g[EL] = 0.07 * Math.sin(mt * 9.2);
    g[ER] = -0.07 * Math.sin(mt * 9.2);
    g[BL] = 0.45;
    g[TS] = 0.12 * Math.sin(mt * 4.2);
    breathe = 0.6;
  } else if (mood === 'crouch') {
    g[SY] = 0.84;
    g[SX] = 1.09;
    g[EL] = -0.24;
    g[ER] = 0.24;
    g[HY] = 10;
    canBlink = false;
  } else if (mood === 'jump' || mood === 'air') {
    const p = clamp((mt * 1000) / JUMP_MS, 0, 1);
    const vel = mood === 'air' ? clamp(i.vel ?? 0, -1, 1) : 1 - 2 * p; // 1 going up, -1 coming down
    if (mood === 'jump') s.y = -4 * 190 * p * (1 - p);
    const flying = mood === 'air' || p < 1;
    g[SY] = flying ? 1 + 0.05 * Math.abs(vel) : 0.9;
    g[SX] = flying ? 1 - 0.03 * Math.abs(vel) : 1.07;
    g[HA] = -0.05 * vel;
    g[EL] = -0.3 * vel;
    g[ER] = 0.3 * vel;
    g[TS] = 0.34 * vel;
    g[TC] = 0.18 * vel;
    g[AL] = 0.34 * vel;
    g[AR] = -0.34 * vel;
    g[LEAN] = mood === 'jump' ? Math.sin(p * 6.28) * 10 : 0;
  } else if (mood === 'yum') {
    lid = 1;
    curve = 1;
    canBlink = false;
    g[BL] = 0.9;
    g[HA] = 0.07 * Math.sin(mt * 6.5) * Math.exp(-mt * 0.8);
    g[SY] = 1 + 0.035 * Math.sin(mt * 13) * Math.exp(-mt * 1.6);
    g[TS] = 0.16 * Math.sin(mt * 6);
    g[EL] = -0.08;
    g[ER] = 0.08;
  } else if (mood === 'no') {
    g[TX] = 30 * Math.sin(mt * 15) * Math.exp(-mt * 1.7);
    g[EL] = -0.26;
    g[ER] = 0.26;
    lid = 0.52;
    curve = 0.4;
    canBlink = false;
  } else if (mood === 'wake') {
    // a big stretch, then the ears get shaken awake
    const p = clamp(mt / 1.1, 0, 1);
    g[SY] = p < 0.55 ? 1.075 : 1;
    g[SX] = p < 0.55 ? 0.965 : 1;
    lid = p < 0.45 ? 1 : p < 0.8 ? 0.45 : 0;
    curve = p < 0.45 ? -1 : 0.3;
    g[HA] = p > 0.6 && p < 0.95 ? 0.07 * Math.sin(mt * 44) : 0;
    g[TS] = -0.18;
    canBlink = false;
  } else if (mood === 'sleep') {
    pace = 4.8;
    breathe = 1.7;
    g[TS] = 0;
    g[TC] = 0.02 * Math.sin(t * 0.6);
    g[HY] = 2 * Math.sin((t * 6.283) / 4.8);
    canBlink = false;
  } else if (mood === 'sad' || mood === 'sick') {
    const sniff = mt % 4.3;
    g[HY] = 7 + 2.5 * Math.sin(t * 0.9) - (sniff < 0.14 || (sniff > 0.26 && sniff < 0.4) ? 13 : 0);
    g[HA] = 0.022 * Math.sin(t * 0.7);
    g[EL] = 0.05 * Math.sin(t * 0.8);
    g[ER] = -0.05 * Math.sin(t * 0.8 + 0.4);
    g[TS] *= 0.35;
    g[GY] = 4;
    curve = -0.6;
    pace = mood === 'sick' ? 2.5 : 4.2;
    if (mood === 'sick') purr = 0.55;
  } else if (mood === 'hooray') {
    const beat = Math.sin(mt * 15);
    s.y = -Math.abs(Math.sin(mt * 7.5)) * 34 * Math.max(0, 1 - mt / 1.6);
    g[AL] = 0.08 + 0.3 * beat;
    g[AR] = -0.08 - 0.3 * beat;
    g[HY] = -4;
    g[HA] = 0.05 * Math.sin(mt * 7.5);
    g[EL] = -0.1;
    g[ER] = 0.1;
    g[TS] = 0.2 * Math.sin(mt * 9);
    g[BL] = 0.7;
  } else if (mood === 'wave') {
    g[AR] = 0.12 + 0.42 * Math.sin(mt * 11);
    g[AL] = -0.3 + 0.08 * Math.sin(mt * 4);
    g[HA] = 0.05 + 0.03 * Math.sin(mt * 4);
    g[HX] = 8;
    g[LEAN] = 12;
    g[TS] = 0.12 * Math.sin(mt * 5);
    g[BL] = 0.5;
  } else if (mood === 'five') {
    g[AR] = 0.1 + 0.05 * Math.sin(mt * 6);
    g[AL] = -0.42;
    g[HA] = 0.05;
    g[HX] = 6;
    g[LEAN] = 14;
    g[TS] = 0.14 * Math.sin(mt * 5);
    g[EL] = 0.06;
    g[ER] = -0.06;
  } else if (mood === 'dance') {
    const b = mt * 6.6;
    s.y = -Math.abs(Math.sin(b)) * 20;
    g[LEAN] = 34 * Math.sin(b);
    g[HA] = 0.1 * Math.sin(b + 0.6);
    g[HX] = -10 * Math.sin(b);
    g[AL] = 0.36 * Math.sin(b);
    g[AR] = 0.36 * Math.sin(b);
    g[SY] = 1 + 0.045 * Math.cos(b * 2);
    g[SX] = 1 - 0.03 * Math.cos(b * 2);
    g[TS] = -0.2 * Math.sin(b);
    g[TC] = 0.16 * Math.sin(b * 0.5);
    g[EL] = 0.12 * Math.sin(b);
    g[ER] = 0.12 * Math.sin(b);
    g[BL] = 0.6;
  } else if (mood === 'tickle') {
    // flop! on her side, paws in the air, laughing
    turn = -80;
    s.y = mt < 0.3 ? -4 * 70 * (mt / 0.3) * (1 - mt / 0.3) : -Math.abs(Math.sin(mt * 13)) * 7;
    g[AL] = 0.32 * Math.sin(mt * 19);
    g[AR] = -0.32 * Math.sin(mt * 17 + 1);
    g[HA] = 0.07 * Math.sin(mt * 9);
    g[HY] = 5 * Math.sin(mt * 24);
    g[SX] = 1 + 0.02 * Math.sin(mt * 24);
    g[TS] = 0.26 * Math.sin(mt * 8);
    g[EL] = 0.12 * Math.sin(mt * 19);
    g[ER] = -0.12 * Math.sin(mt * 19);
    g[BL] = 1;
  } else if (mood === 'giggle') {
    g[HY] = 5 * Math.sin(mt * 26);
    g[SY] = 1 + 0.02 * Math.sin(mt * 26);
    g[HA] = 0.05 * Math.sin(mt * 6);
    g[LL] = 5 * Math.sin(mt * 26);
    g[LR] = 5 * Math.sin(mt * 26);
    g[EL] = -0.16;
    g[ER] = 0.16;
    g[BL] = 1;
  } else if (mood === 'wash') {
    const b = mt * 8.4;
    g[LL] = 20 * Math.sin(b);
    g[LR] = 20 * Math.sin(b + 0.35);
    g[AL] = 0.05 * Math.sin(b);
    g[AR] = -0.05 * Math.sin(b);
    g[HY] = -5 * Math.sin(b);
    g[HA] = 0.06 * Math.sin(mt * 2.1);
    g[EL] = -0.08 + 0.1 * Math.max(0, Math.sin(b * 0.5));
    g[ER] = 0.08 - 0.1 * Math.max(0, -Math.sin(b * 0.5));
    g[TS] = 0.1 * Math.sin(mt * 2.6);
    breathe = 0.6;
  } else if (mood === 'yawn') {
    const open = mt > 0.24 && mt < 1.3;
    lid = open ? 0 : mt < 0.24 ? 0.7 : Math.max(0, 1 - (mt - 1.3) * 3);
    curve = 0.2;
    canBlink = false;
    g[HY] = open ? -16 : 2;
    g[HA] = open ? -0.09 : 0;
    g[SY] = open ? 1.07 : 0.98;
    g[SX] = open ? 0.965 : 1.01;
    g[EL] = open ? -0.3 : 0;
    g[ER] = open ? 0.3 : 0;
    g[TS] = open ? -0.2 : 0;
  } else if (mood === 'meow') {
    g[HY] = mt < 0.52 ? -10 : 0;
    g[HA] = mt < 0.52 ? -0.05 : 0;
    g[SY] = mt < 0.52 ? 1.035 : 1;
    g[EL] = 0.08;
    g[ER] = -0.08;
  } else if (mood === 'sing') {
    const b = mt * 4.4;
    g[HA] = 0.09 * Math.sin(b);
    g[HX] = 9 * Math.sin(b);
    g[LEAN] = 18 * Math.sin(b);
    g[SY] = 1 + 0.03 * Math.sin(b * 2);
    g[TS] = 0.17 * Math.sin(b);
    g[LL] = -Math.max(0, Math.sin(b * 2)) * 18;
    lid = 1;
    curve = 1;
    canBlink = false;
    g[BL] = 0.5;
  } else if (mood === 'sneeze') {
    canBlink = false;
    if (mt < 0.72) {
      // ah… ah…
      const up = clamp(mt / 0.72, 0, 1);
      lid = 0.35 + 0.65 * up;
      g[HY] = -14 * up + 5 * Math.sin(mt * 19);
      g[HA] = -0.07 * up;
      g[SY] = 1 + 0.05 * up;
      g[EL] = -0.3 * up;
      g[ER] = 0.3 * up;
    } else if (mt < 0.9) {
      // …choo!
      lid = 1;
      g[HY] = 34;
      g[HA] = 0.08;
      g[SY] = 0.84;
      g[SX] = 1.1;
      g[EL] = 0.3;
      g[ER] = -0.3;
      s.v[TS] += dt * 26;
    } else {
      lid = mt < 1.2 ? 1 : 0;
      g[HA] = 0.075 * Math.sin(mt * 46) * Math.max(0, 1 - (mt - 0.9) / 0.42);
    }
    curve = 0.8;
  } else if (mood === 'knead') {
    const b = Math.sin(mt * 6.2);
    g[LL] = -Math.max(0, b) * 44;
    g[LR] = -Math.max(0, -b) * 44;
    g[HA] = 0.03 * b;
    g[HY] = 4 - 3 * Math.abs(b);
    g[LEAN] = 7 * b;
    lid = 1;
    curve = 1;
    canBlink = false;
    g[BL] = 0.5;
    purr = 0.7;
  } else if (mood === 'pat') {
    g[LL] = mt < 0.95 ? -18 - 34 * Math.abs(Math.sin(mt * 9.5)) : 0;
    g[HA] = -0.05;
    g[HY] = 5;
    g[EL] = 0.08;
    g[ER] = -0.06;
  } else if (mood === 'loaf') {
    pace = 4.4;
    breathe = 1.3;
    g[TS] = 0;
    // the tip of her tail taps now and then
    g[TC] = 0.05 * Math.sin(t * 0.7) + (t % 5.2 < 0.7 ? 0.1 * Math.sin(t * 13) : 0);
  } else if (mood === 'hop') {
    const p = ((mt * 1000) % HOP_MS) / HOP_MS;
    s.y = -4 * 62 * p * (1 - p);
    const vel = 1 - 2 * p;
    g[SY] = p > 0.1 && p < 0.9 ? 1.045 : 0.93;
    g[SX] = p > 0.1 && p < 0.9 ? 0.975 : 1.045;
    g[EL] = -0.2 * vel;
    g[ER] = 0.2 * vel;
    g[TS] = 0.2 * vel;
    g[LL] = -20 * Math.sin(p * Math.PI);
    g[LR] = -20 * Math.sin(p * Math.PI);
    g[LEAN] = -9; // she always leads with her nose; the mirror takes care of left and right
    turn = 2.6 * Math.sin((mt * 1000 * Math.PI) / HOP_MS);
    canBlink = false;
  } else if (mood === 'catch') {
    const run = clamp(dir, -1, 1);
    const fast = Math.min(1, Math.abs(run) * 1.4);
    const b = mt * 13;
    s.y = -Math.abs(Math.sin(b)) * 30 * fast;
    g[LL] = -Math.max(0, Math.sin(b * 2)) * 30 * fast;
    g[LR] = -Math.max(0, -Math.sin(b * 2)) * 30 * fast;
    g[LEAN] = 30 * run;
    g[HA] = 0.07 * run + g[TX] * 0.002;
    g[HX] = 12 * run;
    g[HY] = -7;
    g[EL] = 0.05 - 0.16 * run;
    g[ER] = -0.05 - 0.16 * run;
    g[TS] = 0.1 * Math.sin(mt * 5) - 0.2 * run;
    curve = 0.7;
  } else if (mood === 'twirl') {
    const p = clamp(mt / 0.92, 0, 1);
    s.y = -4 * 90 * p * (1 - p);
    face = Math.cos(ease(p) * Math.PI * 4);
    g[AL] = 0.3;
    g[AR] = -0.3;
    g[TS] = 0.3;
    g[EL] = -0.2;
    g[ER] = 0.2;
    g[BL] = 0.6;
  } else if (mood === 'flip') {
    const p = clamp(mt / 0.86, 0, 1);
    s.y = -4 * 330 * p * (1 - p);
    turn = -360 * ease(p);
    g[SY] = p < 1 ? 1 : 0.86;
    g[SX] = p < 1 ? 1 : 1.09;
    g[EL] = 0.2;
    g[ER] = -0.2;
    g[TS] = -0.24;
    g[AL] = 0.4;
    g[AR] = -0.4;
  } else if (mood === 'dizzy') {
    const w = Math.max(0, 1 - mt / 1.7);
    g[HX] = 26 * Math.sin(mt * 7) * w;
    g[HY] = 12 * Math.cos(mt * 7) * w;
    g[HA] = 0.1 * Math.sin(mt * 7 + 1) * w;
    g[EL] = 0.2 * Math.sin(mt * 7);
    g[ER] = 0.2 * Math.sin(mt * 7);
    lid = 0.5;
    curve = 0.2;
    canBlink = false;
  }

  // blinking (sometimes twice; a slow blink means "I trust you")
  if (canBlink) {
    if (s.blink < 0 && t > s.blinkAt) s.blink = 0;
    if (s.blink >= 0) {
      s.blink += dt;
      if (s.blink < 0.17) lid = 1;
      else {
        s.blink = -1;
        s.blinkAt = t + (rnd(s) < 0.2 ? 0.16 : 1.8 + rnd(s) * 3.6);
      }
    }
  } else s.blink = -1;
  g[LID] = lid;
  g[CUR] = curve;
  g[BR] = breathe * Math.sin((t * 6.283) / pace);

  // the finger drags the wool
  if (i.down > 0) {
    g[PX] = clamp(i.vx * 0.055, -46, 46);
    g[PY] = clamp(i.vy * 0.055, -40, 40) + 7;
  }

  // integrate springs in small steps, so the quick eyelids stay stable even when a slow phone drops frames
  const steps = Math.max(1, Math.ceil(dt / 0.0085));
  const h = dt / steps;
  for (let n = 0; n < steps; n++) {
    for (let k = 0; k < g.length; k++) {
      const c = 2 * ZETA[k] * Math.sqrt(STIFF[k]);
      s.v[k] += ((g[k] - s.x[k]) * STIFF[k] - s.v[k] * c) * h;
      s.x[k] += s.v[k] * h;
    }
  }

  // the whole toy turns: exactly on cue for tricks, softly for everything else
  if (mood === 'flip') {
    s.rot = turn;
    s.vrot = 0;
  } else {
    if (s.rot < -180) s.rot += 360;
    for (let n = 0; n < steps; n++) {
      s.vrot += ((turn - s.rot) * 150 - s.vrot * 17) * h;
      s.rot += s.vrot * h;
    }
  }
  // moving right she is mirrored, so her tail always follows behind
  const want = mood === 'hop' && dir > 0 ? -1 : 1;
  s.flip = mood === 'twirl' ? face : s.flip + (want - s.flip) * (1 - Math.exp(-dt * 16));

  // purring and shivering ride on top of the springs
  s.x[HX] += purr * Math.sin(t * 150) * 0.9;
  return s;
}

/** Ease the light on the kitten towards the light of the room. */
export function settleLight(s: CatState, e: CatEnv, dtMs: number) {
  'worklet';
  const k = s.amb.length ? 1 - Math.exp(-dtMs / 260) : 1;
  if (!s.amb.length) {
    s.amb = e.amb.slice();
    s.lamp = e.lamp.slice();
  }
  for (let i = 0; i < 3; i++) {
    s.amb[i] += (e.amb[i] - s.amb[i]) * k;
    s.lamp[i] += (e.lamp[i] - s.lamp[i]) * k;
  }
  s.glow += (e.glow - s.glow) * k;
}

const PI = Math.PI;
const NO_ARMS = [0, 0, 0, 0];

/** Everything the shader needs to draw pose `p` in state `s`. */
export function uniformsFor(p: number, s: CatState, i: CatInput, env: CatEnv, fade: number): Record<string, number[]> {
  'worklet';
  const r = RIG[p];
  const x = s.x;
  const deg = (r.moon[3] * PI) / 180;
  // the fish cookie: nibbled away while she eats, gone when she only washes or giggles
  const bite = p === 3 && s.mood === 'eat' ? clamp((s.mt * 1000 - 180) / (CHEW_MS - 420), 0, 1) : p === 3 ? 1 : 0;
  const pb = r.patch ?? [0, 0, 1, 1];
  const at = r.armAt;
  const loose = p > 9; // a pair of arms on their own
  const reach = loose ? 1 : 0.3;
  return {
    uBox: r.box,
    uPBox: pb,
    uSq: [clamp(x[SX], 0.7, 1.35), clamp(x[SY], 0.6, 1.3), x[BR], x[LEAN]],
    uNeck: [r.neck[0], r.neck[1], x[HA], x[HS]],
    uHead: [x[HX], x[HY], x[TX], x[TY]],
    uFace: r.face,
    uTail: [r.tail[0], r.tail[1], clamp(x[TS], -0.4, 0.4), clamp(x[TC], -0.24, 0.24)],
    uTailC: [r.tailc[0], r.tailc[1], env.tint[3], 0],
    uEarP: [r.earL[0], r.earL[1], r.earR[0], r.earR[1]],
    uEar: [clamp(x[EL], -0.5, 0.5), clamp(x[ER], -0.5, 0.5), r.split, r.eyeR],
    uArmP: r.arms ?? NO_ARMS,
    uArm: [clamp(x[AL], -reach, reach), clamp(x[AR], -reach, reach), at ? at[0] : 0, at ? at[1] : 9999],
    uArmT: [0, clamp(x[LL], -60, 30), 0, clamp(x[LR], -60, 30)],
    uPress: [i.fx, i.fy, x[PX], x[PY]],
    uEyes: [r.eyes[0][0], r.eyes[0][1], r.eyes[1][0], r.eyes[1][1]],
    uEye: [clamp(x[LID], 0, 1), x[CUR], deg, x[GX]],
    uCheek: [r.cheeks[0][0], r.cheeks[0][1], r.cheeks[1][0], r.cheeks[1][1]],
    uMoon: [r.moon[0], r.moon[1], r.moon[2], loose ? 0 : s.glow],
    uMoon2: [deg, loose ? 0 : clamp(x[BL], 0, 1), bite, x[GY]],
    uScarf: r.scarf,
    uTint: [env.tint[0], env.tint[1], env.tint[2], fade],
    uAmb: [s.amb[0], s.amb[1], s.amb[2], s.boil % 17],
    uLamp: [s.lamp[0], s.lamp[1], s.lamp[2], env.sick],
  };
}

/** How visible each pose is during a swap: the new one grows in while the old one frays away. */
export function fadeOf(layer: number, s: CatState): number {
  'worklet';
  const p = layer === 10 ? 4 : layer === 11 ? 7 : layer;
  if (p === s.pose) return s.pose > s.prev ? clamp(s.swap / 0.62, 0, 1) : 1;
  if (p === s.prev && s.swap < 1) return s.pose > s.prev ? clamp(1 - (s.swap - 0.3) / 0.7, 0, 1) : clamp(1 - s.swap / 0.75, 0, 1);
  return 0;
}

/** Where a point glued to the head (like the ice pack) ends up. */
export function headPoint(p: number, s: CatState, px: number, py: number): { x: number; y: number; a: number } {
  'worklet';
  const r = RIG[p];
  const a = s.x[HA];
  const c = Math.cos(a);
  const n = Math.sin(a);
  const dx = px - r.neck[0];
  const dy = (py - r.neck[1]) * (1 + s.x[HS]);
  const hx = r.neck[0] + dx * c - dy * n + s.x[HX];
  const hy = r.neck[1] + dx * n + dy * c + s.x[HY] - s.x[BR] * 12;
  return { x: 560 + (hx - 560) * s.x[SX], y: 1190 + (hy - 1190) * s.x[SY], a };
}
