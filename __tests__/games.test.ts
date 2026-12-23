/// <reference types="jest" />
import * as Notifications from 'expo-notifications';

import { ART } from '@/art';
import { follow, shuffleFor } from '@/components/play/cups';
import { FULL_HEARTS, newRain, POOL, type Rain, stepRain, weatherAt } from '@/components/play/rain';
import { BONUS_EVERY, hop, newTower, pile, SLOTS, stepTower, THICK, type Tower, towerSpeed, towerWidth } from '@/components/play/tower';
import { diaryPages } from '@/lib/diary';
import { beats, clockText, GAMES, rivalry, scoreText, shownScore } from '@/lib/games';
import { scheduleCatNotifications } from '@/lib/notifications';
import { newsLines } from '@/lib/news';
import { nudgeFor } from '@/lib/nudges';
import { initialOf, PARTNER, tagName, TheirName, theirName, YOU } from '@/lib/people';
import { setPrefs } from '@/lib/prefs';
import { canStep, dailyPuzzle, extraPuzzle, isSolved, makePuzzle, moveTo, neighbours, type Puzzle } from '@/lib/puzzle';
import { patchFor } from '@/lib/quilt';
import { addDays } from '@/lib/time';
import { countIn, SETS, TREASURES } from '@/lib/treasures';
import { trickAt, TRICKS } from '@/lib/tricks';
import type { Activity, Cat, Member, Score } from '@/lib/types';
import { weatherFor, windowLine } from '@/lib/weather';
import { wishFor } from '@/lib/wishes';

const DAYS = Array.from({ length: 420 }, (_, i) => addDays('2026-12-01', i));

// ------------------------------------------------------------ Cushion Tower

/** Plays by the clock: hops `early` seconds before the perfect moment. */
function climb(s: Tower, cushions: number, early = 0) {
  const events: string[] = [];
  for (let i = 0; i < 60 * 400 && s.on === 1 && s.n < cushions; i++) {
    const eta = s.wait > 0 ? s.wait + s.reach / s.v : -(s.x * s.dir) / s.v;
    if (!s.up && s.grow >= 1 && eta > 0 && eta - early <= 0.488) hop(s);
    const e = stepTower(s, 1 / 60);
    if (e) events.push(e);
  }
  return events;
}

describe('Cushion Tower', () => {
  const ready = (width = 384, seed = 77) => Object.assign(newTower(width, seed), { on: 1 });
  test('nothing moves before the first tap', () => {
    const s = newTower(384);
    for (let i = 0; i < 300; i++) expect(stepTower(s, 1 / 60)).toBeNull();
    expect([s.n, s.y, hop(s)]).toEqual([0, 0, false]);
  });
  test('good timing climbs to the moon and beyond, on phones and tablets', () => {
    for (const width of [320, 384, 430, 820]) {
      const s = ready(width);
      const events = climb(s, 70);
      expect([width, s.n >= 70]).toEqual([width, true]);
      expect(events).toContain('perfect');
      expect(events).not.toContain('bump');
      expect(pile(s)).toBeGreaterThan(68 * THICK);
    }
  });
  test('four perfect landings in a row earn a free cushion', () => {
    const s = ready();
    const events = climb(s, BONUS_EVERY + 1);
    expect(events).toEqual([...Array(BONUS_EVERY - 1).fill('perfect'), 'bonus']);
    expect(s.n).toBe(BONUS_EVERY + 1);
  });
  test('standing still ends the round', () => {
    const s = ready();
    let e = null;
    for (let i = 0; i < 600 && !e; i++) e = stepTower(s, 1 / 60);
    expect([e, s.on, s.n]).toEqual(['bump', 2, 0]);
    for (let i = 0; i < 60; i++) stepTower(s, 1 / 60);
    expect(s.y).toBeLessThan(0); // she tumbles down
    expect(hop(s)).toBe(false);
  });
  test('hopping on the spot never scores, and never freezes the game', () => {
    const s = ready(384, 5);
    s.n = 60; // fast cushions
    let seen = 0;
    let dir = s.dir;
    for (let i = 0; i < 60 * 40 && s.on === 1; i++) {
      hop(s);
      stepTower(s, 1 / 60);
      if (s.dir !== dir || s.wait > 0) seen += 1;
      dir = s.dir;
    }
    expect(Math.abs(s.x)).toBeLessThan(s.reach + 20);
    expect(seen).toBeGreaterThan(0);
  });
  test('a tap just before she lands still counts', () => {
    const s = ready();
    hop(s);
    while (s.y > 12 || s.vy > 0) stepTower(s, 1 / 120);
    expect(hop(s)).toBe(false);
    const e = [];
    for (let i = 0; i < 16; i++) e.push(stepTower(s, 1 / 120));
    expect(e).toContain('hop');
  });
  test('slow phones get the same game', () => {
    const smooth = ready(384, 9);
    const slow = ready(384, 9);
    for (let i = 0; i < 120; i++) stepTower(smooth, 1 / 120);
    for (let i = 0; i < 20; i++) stepTower(slow, 1 / 20);
    expect(Math.abs(smooth.x - slow.x)).toBeLessThan(6);
  });
  test('it gets harder, but never impossible', () => {
    for (let n = 0; n < 300; n++) {
      expect(towerSpeed(n, 1)).toBeLessThan(560);
      expect(towerSpeed(n, 0)).toBeGreaterThan(200);
      expect(towerWidth(n)).toBeGreaterThanOrEqual(0.68);
    }
    expect(towerSpeed(40)).toBeGreaterThan(towerSpeed(0) + 100);
    const s = ready();
    climb(s, 40);
    expect(s.off).toHaveLength(SLOTS);
    expect(s.off.every(Number.isFinite)).toBe(true);
  });
});

// ------------------------------------------------------------ Snack Shower

describe('Snack Shower', () => {
  const ready = (seed = 31) => Object.assign(newRain(384, 560, seed), { on: 1 });
  const runUnderFood = (s: Rain, seconds: number) => {
    const events: string[] = [];
    for (let t = 0; t < seconds && s.on === 1; t += 1 / 60) {
      const food = s.drops.filter((d) => d.on && d.k !== 2 && d.y < 600).sort((a, b) => b.y - a.y)[0];
      if (food) s.to = food.x;
      for (const e of stepRain(s, 1 / 60, 832)) events.push(e.what);
    }
    return events;
  };
  test('nothing falls before it starts, and she can already run about', () => {
    const s = newRain(384, 560);
    s.to = 80;
    for (let i = 0; i < 120; i++) expect(stepRain(s, 1 / 60, 832)).toEqual([]);
    expect(s.x).toBeCloseTo(80, 0);
    expect(s.drops.some((d) => d.on)).toBe(false);
  });
  test('running under the food fills her belly', () => {
    const s = ready();
    const events = runUnderFood(s, 12);
    expect(s.score).toBeGreaterThan(5);
    expect(events).toContain('fish');
    const worth = events.reduce((a, e) => a + (e === 'fish' ? 1 : e === 'coin' ? 3 : e === 'combo' ? 5 : 0), 0);
    expect(s.score).toBe(worth);
  });
  test('three burrs end it, and the ground is clean afterwards', () => {
    for (const seed of [3, 47, 990]) {
      const s = ready(seed);
      let burrs = 0;
      let hearts = 0;
      for (let t = 0; t < 900 && s.on === 1; t += 1 / 60) {
        const burr = s.drops.find((d) => d.on && d.k === 2 && d.y > 380 && d.y < 600);
        if (burr) s.to = burr.x;
        for (const e of stepRain(s, 1 / 60, 832)) {
          if (e.what === 'burr') burrs += 1;
          if (e.what === 'heart') hearts += 1;
        }
      }
      expect(s.on).toBe(2);
      expect(burrs).toBe(FULL_HEARTS + hearts);
      expect(s.drops.every((d) => !d.on)).toBe(true);
    }
  });
  test('a fish rain comes by itself and brings no burrs', () => {
    const s = ready(12);
    const events = runUnderFood(s, 19.9);
    expect(events).not.toContain('feast');
    s.hearts = 3;
    s.on = 1;
    const more = runUnderFood(s, 0.6);
    expect(more).toContain('feast');
    for (const d of s.drops) if (d.k === 2) d.on = false;
    runUnderFood(s, 2.5);
    expect(s.drops.filter((d) => d.on && d.k === 2)).toEqual([]);
    expect(s.drops.filter((d) => d.on).length).toBeGreaterThan(4);
  });
  test('the star pulls food towards her', () => {
    const s = ready();
    s.next = 99;
    s.pull = 5;
    const d = s.drops[0];
    Object.assign(d, { on: true, x: 130, y: 120, v: 200 });
    for (let i = 0; i < 100; i++) stepRain(s, 1 / 60, 832);
    expect(Math.abs(d.x - s.x)).toBeLessThan(25);
  });
  test('everything stays on the screen', () => {
    for (const width of [320, 384, 1024]) {
      const s = Object.assign(newRain(width, 560, 8), { on: 1 });
      for (let t = 0; t < 60; t += 1 / 60) {
        s.hearts = 3;
        s.to = Math.sin(t) * s.half;
        stepRain(s, 1 / 60, 832);
        for (const d of s.drops) if (d.on) expect(Math.abs(d.x)).toBeLessThanOrEqual(s.half + 0.01);
        expect(Math.abs(s.x)).toBeLessThanOrEqual(s.half + 0.01);
      }
    }
    expect(new Set(POOL).size).toBe(5);
    expect(weatherAt(300).burrs).toBeLessThan(0.45);
  });
});

// ------------------------------------------------------------ Peekaboo

describe('Peekaboo', () => {
  test('hats swap fairly, and faster every round', () => {
    let last = Infinity;
    for (let round = 1; round <= 40; round++) {
      const { hats, swaps, ms } = shuffleFor(round, 5);
      expect(hats).toBe(round < 6 ? 3 : 4);
      expect(ms).toBeLessThanOrEqual(last);
      expect(ms).toBeGreaterThanOrEqual(200);
      last = ms;
      swaps.forEach(([a, b], i) => {
        expect(a).not.toBe(b);
        expect(Math.max(a, b)).toBeLessThan(hats);
        if (i) expect([a, b].sort().join()).not.toBe([...swaps[i - 1]].sort().join());
      });
      // following every hat gives every place exactly once
      expect(Array.from({ length: hats }, (_, i) => follow(i, swaps)).sort()).toEqual(Array.from({ length: hats }, (_, i) => i));
    }
  });
  test('she does not always end up in the same place', () => {
    const ends = new Set(Array.from({ length: 30 }, (_, seed) => follow(1, shuffleFor(3, seed).swaps)));
    expect(ends.size).toBe(3);
  });
});

// ------------------------------------------------------------ Daily Stitch

const checkPuzzle = (p: Puzzle) => {
  const n = p.w * p.h;
  expect(new Set(p.solution).size).toBe(n);
  for (let i = 1; i < n; i++) expect(neighbours(p.solution[i - 1], p.w, p.h)).toContain(p.solution[i]);
  const order = p.stops.map((c) => p.solution.indexOf(c));
  expect(order[0]).toBe(0);
  expect(order[order.length - 1]).toBe(n - 1);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(new Set(order).size).toBe(order.length);
  // sewing it like a finger would
  let trail: readonly number[] = [];
  for (const c of p.solution) trail = moveTo(p, trail, c);
  expect(isSolved(p, trail)).toBe(true);
};

describe('Daily Stitch', () => {
  test('there is a solvable pattern for every day, the same on every phone', () => {
    for (const day of DAYS) checkPuzzle(dailyPuzzle(day));
    expect(dailyPuzzle('2027-01-05')).toEqual(dailyPuzzle('2027-01-05'));
    expect(new Set(DAYS.map((d) => dailyPuzzle(d).solution.join())).size).toBeGreaterThan(DAYS.length - 5);
  });
  test('and many more for whoever can’t stop', () => {
    for (let n = 0; n < 60; n++) checkPuzzle(extraPuzzle(n));
    expect(extraPuzzle(0).solution.length).toBeLessThan(extraPuzzle(50).solution.length);
  });
  test('the thread can’t cheat', () => {
    const p: Puzzle = { w: 3, h: 3, stops: [0, 2, 8], solution: [0, 1, 2, 5, 4, 3, 6, 7, 8] };
    expect(canStep(p, [], 4)).toBe(false); // starts at bead 1
    expect(moveTo(p, [], 0)).toEqual([0]);
    expect(moveTo(p, [0], 4)).toEqual([0]); // not diagonally
    expect(moveTo(p, [0], 2)).toEqual([0, 1, 2]); // a fast finger skips a hole
    expect(canStep(p, [0, 3, 6, 7], 8)).toBe(false); // the last bead comes last
    expect(canStep(p, [0, 1], 1)).toBe(false); // every hole once
    expect(moveTo(p, [0, 1, 2, 5], 1)).toEqual([0, 1]); // going back undoes stitches
    expect(moveTo(p, [0, 1], 1)).toEqual([0, 1]);
    const order: Puzzle = { w: 3, h: 1, stops: [0, 2, 1], solution: [0, 1, 2] };
    expect(canStep(order, [0], 1)).toBe(false); // bead 3 before bead 2
  });
  test('big patterns stay quick to make', () => {
    const t = Date.now();
    for (let i = 0; i < 20; i++) makePuzzle(i, 6, 7, 9);
    expect(Date.now() - t).toBeLessThan(1500);
  });
});

// ------------------------------------------------------------ scores

test('scores read like people say them, and lower is better only for sewing', () => {
  expect([scoreText('tower', 1), scoreText('snacks', 31), scoreText('peek', 2), scoreText('stitch', 83)]).toEqual(['1 cushion', '31 snacks', '2 rounds', '1:23']);
  expect(clockText(605)).toBe('10:05');
  expect([beats('stitch', 40, 60), beats('tower', 40, 60)]).toEqual([true, false]);
  const score: Score = { home_id: 'h', user_id: 'u', game: 'stitch', best: 30, best_at: '', day: '2026-12-22', day_score: 44, record_day: null, plays: 3 };
  expect(shownScore('stitch', score, '2026-12-22')).toBe(44);
  expect(shownScore('stitch', score, '2026-12-23')).toBeNull(); // a new day, a new race
  expect(shownScore('tower', { ...score, game: 'tower', best: 12 }, '2026-12-23')).toBe(12);
  expect(rivalry('tower', 12, 17, 'Amine')).toBe('6 more to pass Amine');
  expect(rivalry('tower', 18, 17, 'Amine')).toBe('You’re ahead of Amine');
  expect(rivalry('stitch', 80, 74, 'Amine')).toBe('Amine was 6 seconds faster');
  expect(rivalry('peek', null, 4, 'Amine')).toBe('Amine: 4 rounds. Your turn!');
  expect(rivalry('peek', 4, 4, 'Amine')).toBe('Exactly like Amine!');
  expect(rivalry('peek', null, null, 'Amine')).toBe('');
  expect(GAMES.map((g) => g.id).sort()).toEqual(['peek', 'snacks', 'stitch', 'tower']);
});

// ------------------------------------------------------------ reasons to come back

test('a different wish every day, and every wish gets its turn', () => {
  const wishes = DAYS.map((d) => wishFor(d));
  for (let i = 1; i < wishes.length; i++) expect(wishes[i].on).not.toBe(wishes[i - 1].on);
  expect(new Set(wishes.slice(0, 24).map((w) => w.on)).size).toBeGreaterThanOrEqual(11);
  for (const w of wishes) expect(ART[w.art]).toBeDefined();
});

test('a partner without a name still sounds natural', () => {
  expect([theirName(), TheirName(PARTNER), tagName(null), initialOf(PARTNER), initialOf(YOU)]).toEqual(['your partner', 'Your partner', 'Partner', null, null]);
  expect([theirName('Amine'), TheirName('Amine'), tagName('Amine'), initialOf('amine')]).toEqual(['Amine', 'Amine', 'Amine', 'A']);
  expect(rivalry('tower', 12, 17, PARTNER)).toBe('6 more to pass your partner');
  expect(rivalry('tower', 18, 17, PARTNER)).toBe('You’re ahead of your partner');
  expect(rivalry('stitch', 80, 74, PARTNER)).toBe('Your partner was 6 seconds faster');
  expect(rivalry('peek', null, 4, PARTNER)).toBe('Your partner: 4 rounds. Your turn!');
  expect(rivalry('peek', 4, 4, PARTNER)).toBe('Exactly like your partner!');
  expect(rivalry('stitch', 80, null, PARTNER)).toMatch(/^Your partner hasn’t played/);
});

test('evenings never repeat the same line', () => {
  const lines = DAYS.map((d) => nudgeFor(d, 'Mishmish'));
  for (let i = 1; i < lines.length; i++) expect(lines[i]).not.toEqual(lines[i - 1]);
  for (const l of lines) expect(`${l.title}${l.body}`).not.toMatch(/undefined/);
});

test('reminders are planned for six evenings, and tonight only if nothing was done yet', async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 23, 12, 0) });
  const schedule = jest.mocked(Notifications.scheduleNotificationAsync);
  const cancel = jest.mocked(Notifications.cancelScheduledNotificationAsync);
  const cat = { name: 'Mishmish', food: 80, joy: 80, energy: 80, asleep: false, status: 'ok', stats_at: new Date().toISOString(), neglect_since: null, sick_since: null } as Cat;
  const evenings = () => schedule.mock.calls.map(([n]) => n.identifier ?? '').filter((id) => id.startsWith('evening'));
  await scheduleCatNotifications(cat);
  expect(evenings()).toHaveLength(6);
  expect(cancel).toHaveBeenCalledWith('daily-quests'); // the nudge of the old version is gone
  schedule.mockClear();
  await scheduleCatNotifications(cat, true);
  expect(evenings()).toEqual(['evening-1', 'evening-2', 'evening-3', 'evening-4', 'evening-5']);
  for (const [n] of schedule.mock.calls) expect(+(n.trigger as { date: Date }).date).toBeGreaterThan(Date.now());
  schedule.mockClear();
  setPrefs({ dailyReminder: false });
  await scheduleCatNotifications(cat);
  expect(evenings()).toEqual([]);
  setPrefs({ dailyReminder: true });
  jest.useRealTimers();
});

test('the weather suits the season', () => {
  const of = (month: string) => DAYS.filter((d) => d.slice(5, 7) === month).map((d) => weatherFor(d));
  expect(of('07')).not.toContain('snow');
  expect(of('01')).toContain('snow');
  expect(weatherFor('2026-12-24')).toBe(weatherFor('2026-12-24'));
  for (const w of ['clear', 'cloudy', 'rain', 'snow', 'breeze'] as const) for (const night of [true, false]) for (let i = 0; i < 4; i++) expect(windowLine(w, night, i)).toMatch(/\w/);
});

test('treasures, tricks and quilt squares all have a picture', () => {
  expect(TREASURES.map((t) => t.id)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
  for (const t of TREASURES) expect([t.name, !!ART[t.art]]).toEqual([t.name, true]);
  const found = [1, 6, 7].map((treasure) => ({ home_id: 'h', treasure, found_by: 'u', found_at: '2026-12-22T10:00:00Z' }));
  expect(SETS.map((_, i) => countIn(found, i))).toEqual([2, 1, 0, 0]);
  for (const t of TRICKS) expect(ART[t.art]).toBeDefined();
  expect(trickAt(4)?.name).toBe('Dance');
  expect(trickAt(1)).toBeUndefined();
  for (const d of DAYS) expect(ART[patchFor(d, found, 'UTC').art]).toBeDefined();
  expect(patchFor('2026-12-22', found, 'UTC').art).toBe('t_acorn');
});

test('she tells you what your partner did while you were out, and only that', () => {
  const person = (id: string, name: string): Member => ({ home_id: 'h', user_id: id, display_name: name, search_tokens: 0, tokens_day: null, searches: 0, gift_day: null, note: null, note_at: null, last_seen: '', joined_at: '' });
  const act = (kind: string, user: string | null, detail: Record<string, unknown>, at: string): Activity => ({ id: Math.random(), home_id: 'h', user_id: user, kind, detail, created_at: at });
  const people = [person('u1', 'Zineb'), person('u2', 'أمين')];
  const log = [
    act('pet', 'u2', {}, '2026-12-23T10:00:00Z'), act('feed', 'u1', {}, '2026-12-23T09:50:00Z'), act('got_sick', null, {}, '2026-12-23T09:45:00Z'), act('quest', 'u2', { title: 'Go for a run' }, '2026-12-23T09:00:00Z'),
    act('game', 'u2', { game: 'tower', score: 17 }, '2026-12-23T08:00:00Z'), act('treasure', 'u2', {}, '2026-12-22T08:00:00Z'),
  ];
  const lines = newsLines(log, people, 'u1', Date.parse('2026-12-23T07:00:00Z'));
  expect(lines).toEqual(['I climbed 17 cushions with أمين!', '\u200Eأمين finished “Go for a run”!']);
  expect(newsLines(log, people, 'u1', Date.parse('2026-12-23T10:30:00Z'))).toEqual([]);
  expect(newsLines(log, [people[0]], 'u1', 0)).toEqual([]);
});

test('her diary is true, and never writes about today', () => {
  const person = (id: string, name: string): Member => ({ home_id: 'h', user_id: id, display_name: name, search_tokens: 0, tokens_day: null, searches: 0, gift_day: null, note: null, note_at: null, last_seen: '', joined_at: '' });
  const act = (kind: string, user: string, detail: Record<string, unknown>, at: string): Activity => ({ id: Math.random(), home_id: 'h', user_id: user, kind, detail, created_at: at });
  const log = [
    act('feed', 'u1', {}, '2026-12-23T09:00:00Z'),
    act('game', 'u2', { game: 'tower', score: 17 }, '2026-12-22T18:00:00Z'), act('feed', 'u2', {}, '2026-12-22T12:00:00Z'), act('feed', 'u1', {}, '2026-12-22T08:00:00Z'),
    act('treasure', 'u1', { treasure: 5 }, '2026-12-21T10:00:00Z'),
  ];
  const pages = diaryPages(log, [person('u1', 'Zineb'), person('u2', 'Amine')], 'u1', 'UTC', '2026-12-23', '2026-12-20T10:00:00Z');
  expect(pages.map((p) => p.day)).toEqual(['2026-12-22', '2026-12-21']);
  expect(pages[0].text).toMatch(/17 cushions with Amine/);
  expect(pages[0].text).toMatch(/twice/);
  expect(pages[1].text).toMatch(/Snail/);
  for (const p of pages) expect(p.text).not.toMatch(/undefined|NaN/);
});
