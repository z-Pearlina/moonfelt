import { deviceTimeZone } from '@/lib/time';

/**
 * Light of the room for any minute of the day. Four real light sources were rendered separately
 * (daylight, sun through the hoop, golden evening sun, lamp, string of bulbs), so the app only has
 * to decide how strong and how warm each one is.
 */
export type Light = {
  /** linear-light colours for the room shader */
  amb: number[];
  sun: number[];
  gold: number[];
  lamp: number[];
  bulbs: number[];
  /** same light on the kitten, tuned for her wool */
  catAmb: number[];
  catLamp: number[];
  skyTop: number[];
  skyLow: number[];
  /** 0 day .. 1 night */
  night: number;
};

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (h: string, k: number) => hex(h).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * k);

const NIGHT_L: Light = {
  amb: lin('#6A7BC0', 0.2), sun: lin('#9DBBFF', 0.3), gold: [0, 0, 0], lamp: lin('#FFBC78', 1.05), bulbs: lin('#FFC88C', 0.95),
  catAmb: [0.5, 0.49, 0.64], catLamp: [0.42, 0.28, 0.1], skyTop: hex('#1E2A52'), skyLow: hex('#4A5488'), night: 1,
};
const DAWN_L: Light = {
  amb: lin('#D6B7C6', 0.5), sun: lin('#FFC7A0', 0.5), gold: [0, 0, 0], lamp: lin('#FFBC78', 0.5), bulbs: lin('#FFC88C', 0.5),
  catAmb: [0.82, 0.74, 0.78], catLamp: [0.16, 0.1, 0.04], skyTop: hex('#8FA0D0'), skyLow: hex('#FFC9B0'), night: 0.4,
};
const MORNING_L: Light = {
  amb: lin('#FFF3E4', 0.9), sun: lin('#FFDCA6', 1.15), gold: [0, 0, 0], lamp: [0, 0, 0], bulbs: [0, 0, 0],
  catAmb: [1.0, 0.975, 0.93], catLamp: [0.03, 0.02, 0], skyTop: hex('#A9CDE8'), skyLow: hex('#FFE6C9'), night: 0,
};
const DAY_L: Light = {
  amb: lin('#FFFFFF', 0.98), sun: lin('#FFF4E0', 0.7), gold: [0, 0, 0], lamp: [0, 0, 0], bulbs: [0, 0, 0],
  catAmb: [1, 1, 1], catLamp: [0, 0, 0], skyTop: hex('#8FC1E3'), skyLow: hex('#D8ECF3'), night: 0,
};
const EVENING_L: Light = {
  amb: lin('#EFC5B4', 0.6), sun: [0, 0, 0], gold: lin('#FFAE5C', 1.0), lamp: lin('#FFC27A', 0.4), bulbs: lin('#FFC98A', 0.35),
  catAmb: [0.92, 0.8, 0.74], catLamp: [0.12, 0.07, 0.02], skyTop: hex('#F2A08A'), skyLow: hex('#FFD9A0'), night: 0.25,
};
const DUSK_L: Light = {
  amb: lin('#A98FC0', 0.36), sun: [0, 0, 0], gold: lin('#FF9A58', 0.22), lamp: lin('#FFBE78', 0.85), bulbs: lin('#FFC88C', 0.75),
  catAmb: [0.66, 0.58, 0.68], catLamp: [0.32, 0.2, 0.07], skyTop: hex('#4F4F8C'), skyLow: hex('#E79A8E'), night: 0.75,
};
/** Lights out: only the moon and one dim string. */
const SLEEP_NIGHT = { lamp: [0, 0, 0], bulbs: lin('#FFB878', 0.34), amb: lin('#5F70B8', 0.17), sun: lin('#9DBBFF', 0.42), catAmb: [0.46, 0.46, 0.66], catLamp: [0.13, 0.08, 0.03] };
const SLEEP_DAY = { amb: 0.66, sun: 0.75, cat: 0.8 };

function mixLight(a: Light, b: Light, t: number): Light {
  const m = (x: number[], y: number[]) => x.map((v, i) => v + (y[i] - v) * t);
  return {
    amb: m(a.amb, b.amb), sun: m(a.sun, b.sun), gold: m(a.gold, b.gold), lamp: m(a.lamp, b.lamp), bulbs: m(a.bulbs, b.bulbs),
    catAmb: m(a.catAmb, b.catAmb), catLamp: m(a.catLamp, b.catLamp), skyTop: m(a.skyTop, b.skyTop), skyLow: m(a.skyLow, b.skyLow),
    night: a.night + (b.night - a.night) * t,
  };
}

const SOUTH = /^(Australia|Antarctica)\/|Auckland|Johannesburg|Harare|Maputo|Sao_Paulo|Buenos_Aires|Santiago|Montevideo|Lima|La_Paz|Asuncion/;

/** Sunrise and sunset for the time of year (short winter days, long summer evenings). */
export function sunTimes(d = new Date()): { rise: number; set: number } {
  const start = Date.UTC(d.getFullYear(), 0, 0);
  const day = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86_400_000;
  const decl = (-23.44 * Math.PI) / 180 * Math.cos((2 * Math.PI * (day + 10)) / 365);
  const lat = ((SOUTH.test(deviceTimeZone()) ? -33 : 36) * Math.PI) / 180;
  const half = (Math.acos(Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(decl)))) * 12) / Math.PI;
  const noon = 12.7;
  return { rise: noon - half, set: noon + half };
}

export function lightAt(h: number, asleep = false, d = new Date()): Light {
  const { rise, set } = sunTimes(d);
  const keys: [number, Light][] = [
    [rise - 1.1, NIGHT_L], [rise - 0.2, DAWN_L], [rise + 0.7, MORNING_L], [rise + 2.4, MORNING_L], [rise + 3.6, DAY_L],
    [set - 2.6, DAY_L], [set - 1.1, EVENING_L], [set, EVENING_L], [set + 0.6, DUSK_L], [set + 1.3, NIGHT_L],
  ];
  let out = NIGHT_L;
  for (let i = 0; i < keys.length - 1; i++) {
    const [a, la] = keys[i];
    const [b, lb] = keys[i + 1];
    if (h >= a && h < b) out = mixLight(la, lb, (h - a) / (b - a));
  }
  if (!asleep) return out;
  const n = out.night;
  const dim = (v: number[], k: number) => v.map((x) => x * k);
  const day: Light = { ...out, amb: dim(out.amb, SLEEP_DAY.amb), sun: dim(out.sun, SLEEP_DAY.sun), gold: dim(out.gold, SLEEP_DAY.sun), lamp: dim(out.lamp, 0.15), bulbs: dim(out.bulbs, 0.4), catAmb: dim(out.catAmb, SLEEP_DAY.cat), catLamp: dim(out.catLamp, 0.3) };
  return n > 0.02 ? mixLight(day, { ...out, ...SLEEP_NIGHT }, Math.min(1, n * 1.2)) : day;
}

/** The shop needs to show true colours, so its lamps are on after dark. */
export function showroom(l: Light): Light {
  if (l.night < 0.05) return l;
  const lit: Light = { ...DUSK_L, amb: lin('#E8D2D8', 0.5), sun: [0, 0, 0], gold: [0, 0, 0], lamp: lin('#FFC27A', 0.7), bulbs: lin('#FFCF98', 0.85), catAmb: [0.86, 0.78, 0.8], catLamp: [0.16, 0.1, 0.04], skyTop: l.skyTop, skyLow: l.skyLow, night: l.night };
  return mixLight(l, lit, Math.min(1, l.night * 1.4));
}

/** Position (0..1 across the window) and height of the sun or the moon on its thread. */
export function skyBody(h: number, d = new Date()): { kind: 'sun' | 'moon'; x: number; y: number } {
  const { rise, set } = sunTimes(d);
  const up = h >= rise - 0.3 && h <= set + 0.3;
  const span = up ? set - rise + 0.6 : 24 - (set - rise) - 0.6;
  const from = up ? rise - 0.3 : set + 0.3;
  const p = Math.max(0, Math.min(1, (((h - from) % 24) + 24) % 24 / span));
  return { kind: up ? 'sun' : 'moon', x: 0.12 + 0.76 * p, y: 1 - Math.sin(Math.PI * p) };
}

export const rgb = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`;
