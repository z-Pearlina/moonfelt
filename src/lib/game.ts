import type { Cat, CatStatus, RoomTheme, Scarf } from './types';

// Keep in sync with private.advance() in supabase/migrations.
export const RATES = {
  awake: { food: 4, joy: 3, energy: 3 },
  asleep: { food: 2, energy: 12 },
} as const;
export const SICK_AFTER_H = 12;
export const AWAY_AFTER_H = 36;
export const FEED_COST = 3;
export const MEDICINE_COST = 15;
export const PLAY_MIN_ENERGY = 10;
export const GAME_FISH = 3;
export const STITCH_FISH = 5;
export const RECORD_FISH = 2;
export const WISH_FISH = 5;
export const GIFT_FISH = 8;
export const PET_COOLDOWN_MS = 10 * 60 * 1000;

const HOUR = 3600 * 1000;

export type LiveCat = {
  food: number;
  joy: number;
  energy: number;
  asleep: boolean;
  status: CatStatus;
  neglectSince: number | null;
  sickSince: number | null;
  at: number;
};

const ms = (s: string | null) => (s ? Date.parse(s) : null);

export function toLive(c: Cat): LiveCat {
  return {
    food: c.food,
    joy: c.joy,
    energy: c.energy,
    asleep: c.asleep,
    status: c.status,
    neglectSince: ms(c.neglect_since),
    sickSince: ms(c.sick_since),
    at: Date.parse(c.stats_at),
  };
}

/** Same rules as the database: where the stats will be at time `t` (ms). */
export function advance(input: LiveCat, t: number): LiveCat {
  const c = { ...input };
  if (c.status === 'away' || t <= c.at) return c;
  let t0 = c.at;
  let h = (t - t0) / HOUR;

  if (c.asleep) {
    const seg = Math.min(h, Math.max(0, (100 - c.energy) / RATES.asleep.energy));
    if (c.neglectSince === null) {
      if (c.food <= 0 || c.joy <= 0) c.neglectSince = t0;
      else if (c.food - RATES.asleep.food * seg <= 0) c.neglectSince = t0 + (c.food / RATES.asleep.food) * HOUR;
    }
    c.food = Math.max(0, c.food - RATES.asleep.food * seg);
    c.energy = Math.min(100, c.energy + RATES.asleep.energy * seg);
    t0 += seg * HOUR;
    h -= seg;
    if (c.energy >= 100) c.asleep = false;
  }

  if (h > 0 && !c.asleep) {
    if (c.neglectSince === null) {
      if (c.food <= 0 || c.joy <= 0) c.neglectSince = t0;
      else {
        const hz = Math.min(c.food / RATES.awake.food, c.joy / RATES.awake.joy);
        if (hz <= h) c.neglectSince = t0 + hz * HOUR;
      }
    }
    c.food = Math.max(0, c.food - RATES.awake.food * h);
    c.joy = Math.max(0, c.joy - RATES.awake.joy * h);
    c.energy = Math.max(0, c.energy - RATES.awake.energy * h);
  }

  c.at = t;
  if (c.status === 'ok' && c.neglectSince !== null && t >= c.neglectSince + SICK_AFTER_H * HOUR) {
    c.status = 'sick';
    c.sickSince = c.neglectSince + SICK_AFTER_H * HOUR;
  }
  if (c.status === 'sick' && c.sickSince !== null && t >= c.sickSince + AWAY_AFTER_H * HOUR) {
    c.status = 'away';
    c.asleep = false;
  }
  return c;
}

export type Forecast = {
  hungryAt: number | null;
  sickAt: number | null;
  awayWarnAt: number | null;
};

/** When the cat will need someone, for local reminders. */
export function forecast(cat: Cat, now: number): Forecast {
  let live = advance(toLive(cat), now);
  const out: Forecast = { hungryAt: null, sickAt: null, awayWarnAt: null };
  if (live.status === 'away') return out;
  if (live.status === 'sick' && live.sickSince) {
    out.awayWarnAt = live.sickSince + (AWAY_AFTER_H - 6) * HOUR;
    return out;
  }
  const step = 10 * 60 * 1000;
  for (let t = now + step; t <= now + 120 * HOUR; t += step) {
    live = advance(live, t);
    if (out.hungryAt === null && live.food <= 25) out.hungryAt = t;
    if (live.status === 'sick') {
      const sickSince = live.sickSince ?? t;
      out.sickAt = sickSince - 2 * HOUR;
      out.awayWarnAt = sickSince + (AWAY_AFTER_H - 6) * HOUR;
      break;
    }
  }
  return out;
}

export const levelOf = (xp: number) => Math.floor(xp / 100) + 1;
export const levelProgress = (xp: number) => (xp % 100) / 100;

export function stageName(level: number) {
  if (level < 5) return 'Kitten';
  if (level < 10) return 'Young cat';
  return 'Grown cat';
}

/** Knitted scarves. `mint` is the sage she was made with; the others are dyed. */
export const SCARVES: { id: Scarf; name: string; price: number; color: string; /** can't be bought: comes with a full set of treasures */ set?: number }[] = [
  { id: 'sunset', name: 'Apricot', price: 0, color: '#EE9562' },
  { id: 'mint', name: 'Sage', price: 40, color: '#9DB48F' },
  { id: 'ocean', name: 'Ocean', price: 40, color: '#83AECB' },
  { id: 'berry', name: 'Berry', price: 40, color: '#D67A92' },
  { id: 'lavender', name: 'Lavender', price: 40, color: '#B09DD2' },
  { id: 'honey', name: 'Honey', price: 0, color: '#E4B24A', set: 0 },
  { id: 'cherry', name: 'Cherry', price: 0, color: '#CF4B44', set: 1 },
  { id: 'lagoon', name: 'Lagoon', price: 0, color: '#4FA79E', set: 2 },
  { id: 'midnight', name: 'Midnight', price: 0, color: '#5C69A6', set: 3 },
];

/** Wallpaper and quilt fabrics, as they look in daylight. */
export const ROOMS: { id: RoomTheme; name: string; price: number; swatch: [string, string] }[] = [
  { id: 'peach', name: 'Peach', price: 0, swatch: ['#F8CDAA', '#9DB48C'] },
  { id: 'mint', name: 'Mint', price: 60, swatch: ['#C9D3B4', '#CBA984'] },
  { id: 'lavender', name: 'Lavender', price: 60, swatch: ['#DDBFD6', '#9B9BB4'] },
  { id: 'sky', name: 'Sky', price: 60, swatch: ['#C5CBDD', '#D0BE86'] },
];

export const SPOTS = [
  { id: 1, name: 'Rooftop' },
  { id: 2, name: 'Garden' },
  { id: 3, name: 'Bakery' },
  { id: 4, name: 'Park' },
  { id: 5, name: 'Library' },
  { id: 6, name: 'Parked car' },
] as const;

export function hintText(hint: string | null, catName: string) {
  switch (hint) {
    case 'high':
      return `Someone heard a tiny meow from up high. Is ${catName} somewhere tall?`;
    case 'green':
      return `A neighbor saw a little scarf near some plants and grass.`;
    case 'shop':
      return `The baker says a fish went missing this morning…`;
    case 'street':
      return `Paw prints lead under something with wheels.`;
    default:
      return '';
  }
}

export const QUEST_SIZES = [
  { reward: 2 as const, label: 'Small' },
  { reward: 4 as const, label: 'Medium' },
  { reward: 6 as const, label: 'Big' },
];
