/// <reference types="jest" />
import { canEmbroider, embroider } from '@/components/felt/embroider';
import { fuzzPath, pinkedSquare, pinkedTop, ringStitches, roundRectPath } from '@/components/felt/shapes';
import { lightAt, showroom, skyBody, sunTimes } from '@/components/room/lighting';
import { english } from '@/lib/bidi';
import { friendlyError } from '@/lib/errors';
import { advance, forecast, levelOf, levelProgress, ROOMS, SCARVES, toLive } from '@/lib/game';
import { describeActivity } from '@/lib/store';
import { addDays, dayIn, greeting, timeAgo, todFromDate } from '@/lib/time';
import type { Cat } from '@/lib/types';

const H = 3600_000;
const cat = (p: Partial<Cat> = {}): Cat => ({
  home_id: 'h', name: 'Mishmish', scarf: 'sunset', room: 'peach', food: 80, joy: 80, energy: 80, asleep: false, stats_at: new Date().toISOString(), fish: 20, xp: 0, status: 'ok',
  neglect_since: null, sick_since: null, away_since: null, spotted_by: null, found_at: null, last_pet_at: null, streak: 0, streak_day: null, bonus_day: null, wish_day: null, created_at: new Date().toISOString(), ...p,
});

test('days and dates', () => {
  expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  expect(dayIn('Africa/Algiers', new Date('2026-11-27T23:30:00Z'))).toBe('2026-11-28');
  expect(dayIn('Not/AZone', new Date('2026-11-27T12:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const t = Date.parse('2026-12-22T12:00:00Z');
  expect(timeAgo('2026-12-22T11:34:00Z', t)).toBe('26 min ago');
});

test('greetings follow the clock', () => {
  const at = (h: number) => todFromDate(new Date(2026, 10, 27, h, 0));
  expect([at(7), at(13), at(18), at(22), at(23), at(3)]).toEqual(['morning', 'day', 'evening', 'evening', 'night', 'night']);
  for (const t of ['morning', 'day', 'evening', 'night'] as const) expect(greeting(t, 'Zineb')).toMatch(/Zineb/);
});

describe('light in the room', () => {
  const winter = new Date(2026, 11, 22);
  const summer = new Date(2026, 5, 21);
  test('days are short in winter and long in summer', () => {
    const w = sunTimes(winter);
    const s = sunTimes(summer);
    expect(w.set - w.rise).toBeLessThan(10.2);
    expect(s.set - s.rise).toBeGreaterThan(14);
  });
  test('lamps come on when the sun goes down, and the sky changes with them', () => {
    expect(lightAt(12.5, false, winter).night).toBe(0);
    expect(lightAt(12.5, false, winter).lamp).toEqual([0, 0, 0]);
    expect(lightAt(23, false, winter).night).toBe(1);
    expect(lightAt(23, false, winter).lamp[0]).toBeGreaterThan(0.5);
    expect(lightAt(19, false, winter).night).toBeGreaterThan(0.9); // dark at seven in December
    expect(lightAt(19, false, summer).night).toBeLessThan(0.3); // golden hour at seven in June
  });
  test('every minute of the day has a light, and it never jumps', () => {
    let last = lightAt(0, false, winter);
    for (let m = 1; m < 1440; m++) {
      const l = lightAt(m / 60, false, winter);
      for (const key of ['amb', 'sun', 'gold', 'lamp', 'bulbs', 'catAmb', 'catLamp', 'skyTop', 'skyLow'] as const) {
        expect(l[key]).toHaveLength(3);
        l[key].forEach((v, i) => {
          expect(Number.isFinite(v)).toBe(true);
          expect(Math.abs(v - last[key][i])).toBeLessThan(0.06);
        });
      }
      last = l;
    }
  });
  test('lights are out while she sleeps at night, and on in the shop', () => {
    expect(lightAt(23, true, winter).lamp[0]).toBeLessThan(0.05);
    expect(showroom(lightAt(23, false, winter)).catAmb[0]).toBeGreaterThan(0.7);
    expect(showroom(lightAt(12, false, winter))).toEqual(lightAt(12, false, winter));
  });
  test('sun by day, moon by night, always inside the window', () => {
    expect(skyBody(12.7, winter)).toMatchObject({ kind: 'sun' });
    expect(skyBody(0, winter)).toMatchObject({ kind: 'moon' });
    for (let h = 0; h < 24; h += 0.25) {
      const b = skyBody(h, winter);
      expect(b.x).toBeGreaterThan(0.05);
      expect(b.x).toBeLessThan(0.95);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeLessThanOrEqual(1);
    }
  });
});

test('names are sewn for real, in any Latin spelling', () => {
  for (const name of ['Mishmish', 'Zineb', 'Chloé', 'Garçon', 'Ñoño', 'O’Neil', 'Mr. Fluff 2']) {
    if (!canEmbroider(name)) continue; // falls back to the handwriting font
    const { d, width, height } = embroider(name, 24);
    expect(d).not.toMatch(/NaN|undefined|Infinity/);
    expect(width).toBeGreaterThan(10);
    expect(height).toBeGreaterThan(10);
  }
  expect(canEmbroider('Mishmish')).toBe(true);
  expect(canEmbroider('Chloé')).toBe(true);
  expect(canEmbroider('مشمش')).toBe(false);
});

test('sentences stay in English order around Arabic names', () => {
  expect(english('مشمش is home!')).toBe('\u200Eمشمش is home!');
  expect(english('Mishmish is home!')).toBe('Mishmish is home!');
  expect(english('Go to مشمش’s room')).toBe('Go to مشمش’s room');
  expect(english('Émile fed مشمش')).toBe('Émile fed مشمش');
});

test('felt shapes are valid at any size', () => {
  const paths = [fuzzPath(300, 80, 22, 7), fuzzPath(20, 20, 40, 1), roundRectPath(0, 0, 10, 4, 20), pinkedTop(390, 80), pinkedSquare(82), ...ringStitches(30, 30, 24, 24, 11), ...ringStitches(30, 30, 24, 24, 0)];
  for (const d of paths) expect(d).not.toMatch(/NaN|undefined|Infinity/);
});

test('the wallpaper and scarf that come for free exist in the shop', () => {
  expect(ROOMS.find((r) => r.id === 'peach')?.price).toBe(0);
  expect(SCARVES.filter((s) => s.set === undefined)).toHaveLength(5);
  expect(SCARVES.map((s) => s.set).filter((n) => n !== undefined)).toEqual([0, 1, 2, 3]); // one for every full set of treasures
  for (const s of SCARVES) expect(s.color).toMatch(/^#[0-9A-F]{6}$/i);
});

test('a sleeping cat wakes up by itself when rested', () => {
  const t0 = Date.now();
  const live = advance(toLive(cat({ asleep: true, energy: 40, food: 60, stats_at: new Date(t0).toISOString() })), t0 + 10 * H);
  expect(live.asleep).toBe(false);
  expect(Math.round(live.energy)).toBe(85);
});

test('neglect leads to sickness then running away', () => {
  const t0 = Date.now();
  const sick = advance(toLive(cat({ food: 20, joy: 80, stats_at: new Date(t0).toISOString() })), t0 + 18 * H);
  expect(sick.status).toBe('sick');
  const away = advance(sick, t0 + 60 * H);
  expect(away.status).toBe('away');
});

test('reminders are planned in the future', () => {
  const f = forecast(cat({ food: 60 }), Date.now());
  expect(f.hungryAt).toBeGreaterThan(Date.now());
  expect(f.sickAt).toBeGreaterThan(f.hungryAt ?? 0);
  expect(forecast(cat({ status: 'away' }), Date.now())).toEqual({ hungryAt: null, sickAt: null, awayWarnAt: null });
});

test('levels', () => {
  expect(levelOf(0)).toBe(1);
  expect(levelOf(250)).toBe(3);
  expect(levelProgress(250)).toBeCloseTo(0.5);
});

test('server errors become friendly messages', () => {
  expect(friendlyError(new Error('no_fish'))).toMatch(/fish/);
  expect(friendlyError(new Error('cat_not_away'))).toMatch(/already home/);
  expect(friendlyError(new Error('TypeError: Network request failed'))).toMatch(/connection/);
  expect(friendlyError(new Error('weird'))).toMatch(/Something went wrong/);
});

test('every activity reads well', () => {
  const person = (id: string, name: string) => ({ home_id: 'h', user_id: id, display_name: name, search_tokens: 0, tokens_day: null, searches: 0, gift_day: null, note: null, note_at: null, last_seen: '', joined_at: '' });
  const s = { userId: 'u1', cat: cat(), members: [person('u1', 'Zineb'), person('u2', 'Amine')] };
  const kinds = ['created', 'joined', 'left', 'reclaimed', 'feed', 'play', 'pet', 'sleep', 'wake', 'medicine', 'quest', 'streak', 'bought', 'renamed', 'got_sick', 'ran_away', 'searched', 'spotted', 'found', 'game', 'treasure', 'set', 'wish', 'note', 'mystery'];
  for (const kind of kinds) {
    const text = describeActivity({ id: 1, home_id: 'h', user_id: 'u2', kind, detail: { spot: 3, title: 'Read', reward: 4, streak: 2, bonus: 10, item: 'scarf:ocean', name: 'Mimi', game: 'tower', score: 12, record: true, treasure: 5 }, created_at: '' }, s);
    expect(text).not.toMatch(/undefined|NaN|\[object/);
  }
  expect(describeActivity({ id: 1, home_id: 'h', user_id: 'u2', kind: 'feed', detail: {}, created_at: '' }, s)).toBe('Amine fed Mishmish');
  expect(describeActivity({ id: 1, home_id: 'h', user_id: 'u2', kind: 'game', detail: { game: 'stitch', score: 74 }, created_at: '' }, s)).toBe('Amine solved today’s stitch in 1:14');
  expect(describeActivity({ id: 1, home_id: 'h', user_id: 'u1', kind: 'searched', detail: { spot: 3 }, created_at: '' }, s)).toBe('You searched the bakery');
});
