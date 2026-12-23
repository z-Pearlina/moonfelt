import 'expo-sqlite/localStorage/install';
import { AppState, Platform } from 'react-native';

import { asIfAt, now, nowIso, pinHour, travel } from './clock';
import { advance, FEED_COST, GAME_FISH, GIFT_FISH, MEDICINE_COST, PLAY_MIN_ENERGY, RECORD_FISH, ROOMS, SCARVES, STITCH_FISH, toLive, WISH_FISH } from './game';
import { beats, gameOf, scoreText } from './games';
import { cancelAllCatNotifications, scheduleCatNotifications } from './notifications';
import { PARTNER, TheirName, theirName, YOU } from './people';
import { useStore } from './store';
import { isConfigured } from './supabase';
import { addDays, dayIn, deviceTimeZone } from './time';
import { countIn, SETS, setOf, TREASURES } from './treasures';
import type { Activity, Cat, CatAction, Completion, GameId, GameResult, GiftResult, Home, Member, Quest, RoomTheme, Scarf, Score, SearchResult } from './types';

/**
 * Practice mode: the whole game without a server, with a pretend partner. It follows the same rules as
 * the database functions in supabase/migrations. On phones the home is kept on the phone, so she is
 * still there tomorrow; the browser preview always starts fresh.
 */
let on = false;
let keep = false;
const KEY = 'kitten.practice.v1';
let secret = 0;
let nextId = 1;
let partnerTimer: ReturnType<typeof setTimeout> | null = null;

export const isDemo = () => on;
/** Playing on a phone that isn't connected to a server yet: the invite code would lead nowhere. */
export const isPractice = () => on && keep;
/** How to get from the pretend partner to the real one. */
export const TO_REAL_PARTNER = isConfigured
  ? 'Close the app and open it again when you’re online, and your real home is back.'
  : 'To raise a kitten with your real partner, give the app its own small, free home online. The README shows how.';
export const ME = 'demo-me';
export const THEM = 'demo-partner';
const HOME = 'demo-home';

const get = () => useStore.getState();
const set = useStore.setState;
const today = () => dayIn(deviceTimeZone(), new Date(now()));
const fail = (code: string) => {
  throw new Error(code);
};

function log(kind: string, user: string | null, detail: Record<string, unknown> = {}) {
  const a: Activity = { id: nextId++, home_id: HOME, user_id: user, kind, detail, created_at: nowIso() };
  set((s) => ({ activity: [a, ...s.activity].slice(0, 200), quilt: kind === 'streak' && !s.quilt.includes(today()) ? [...s.quilt, today()] : s.quilt }));
}

/** Bring the cat up to this moment, like private.refresh() does on the server. */
function fresh(): Cat {
  const c = get().cat;
  if (!c) return fail('not_member');
  const l = advance(toLive(c), now());
  const iso = (t: number | null) => (t ? new Date(t).toISOString() : null);
  const next: Cat = { ...c, food: l.food, joy: l.joy, energy: l.energy, asleep: l.asleep, status: l.status, neglect_since: iso(l.neglectSince), sick_since: iso(l.sickSince), stats_at: nowIso() };
  if (c.status === 'ok' && l.status !== 'ok') log('got_sick', null);
  if (c.status !== 'away' && l.status === 'away') {
    next.away_since = nowIso();
    log('ran_away', null);
    set((s) => ({ members: s.members.map((m) => ({ ...m, searches: 0 })) }));
  }
  return next;
}

function act(user: string, action: CatAction): Cat {
  const c = fresh();
  let logged = true;
  if (c.status === 'away') fail('cat_away');
  if (action === 'feed') {
    if (c.fish < FEED_COST) fail('no_fish');
    Object.assign(c, { fish: c.fish - FEED_COST, food: Math.min(100, c.food + 25), asleep: false, xp: c.xp + 2 });
  } else if (action === 'play') {
    if (c.status === 'sick') fail('cat_sick');
    if (c.energy < PLAY_MIN_ENERGY) fail('too_tired');
    Object.assign(c, { asleep: false, joy: Math.min(100, c.joy + 20), energy: Math.max(0, c.energy - 10), food: Math.max(0, c.food - 5), xp: c.xp + 2 });
  } else if (action === 'pet') {
    if (!c.last_pet_at || Date.parse(c.last_pet_at) < now() - 600_000) Object.assign(c, { joy: Math.min(100, c.joy + 5), xp: c.xp + 1, last_pet_at: nowIso() });
    else logged = false;
  } else if (action === 'sleep') {
    if (c.energy >= 95) fail('not_sleepy');
    c.asleep = true;
  } else if (action === 'wake') c.asleep = false;
  else {
    if (c.status !== 'sick') fail('not_sick');
    if (c.fish < MEDICINE_COST) fail('no_fish');
    Object.assign(c, { fish: c.fish - MEDICINE_COST, status: 'ok', sick_since: null, neglect_since: null, food: Math.max(c.food, 30), joy: Math.max(c.joy, 30) });
  }
  if (c.food > 0 && c.joy > 0) c.neglect_since = null;
  set({ cat: c });
  if (logged) log(action, user);
  return c;
}

function complete(user: string, quest: Quest) {
  const d = today();
  const s = get();
  if (s.completions.some((x) => x.quest_id === quest.id && (x.day === d || quest.repeat === 'once'))) fail('already_done');
  const c = fresh();
  const reward = s.completions.filter((x) => x.user_id === user && x.day === d && x.reward > 0).length >= 8 ? 0 : quest.reward;
  const row: Completion = { quest_id: quest.id, home_id: HOME, user_id: user, day: d, reward, completed_at: nowIso() };
  set((st) => ({ completions: [...st.completions, row] }));
  c.fish += reward;
  c.xp += 10;
  if (c.status === 'away') set((st) => ({ members: st.members.map((m) => (m.user_id === user ? { ...m, search_tokens: m.search_tokens + 1 } : m)) }));
  let bonus = 0;
  const finished = new Set(get().completions.filter((x) => x.day === d).map((x) => x.user_id)).size;
  if (finished >= get().members.length && c.streak_day !== d) {
    c.streak = c.streak_day === addDays(d, -1) ? c.streak + 1 : 1;
    c.streak_day = d;
    if (c.bonus_day !== d) {
      bonus = 10;
      c.fish += bonus;
      c.bonus_day = d;
    }
  }
  set({ cat: c });
  log('quest', user, { title: quest.title, reward });
  if (bonus) log('streak', null, { streak: c.streak, bonus });
  return { reward, bonus, streak: c.streak };
}

function look(user: string, spot: number): SearchResult {
  const c = fresh();
  if (c.status !== 'away') fail('cat_not_away');
  const d = today();
  const m = get().members.find((x) => x.user_id === user);
  if (!m) return fail('not_member');
  const tokens = (m.tokens_day === d ? m.search_tokens : m.search_tokens + 2) - 1;
  if (tokens < 0) fail('no_searches');
  set((s) => ({ members: s.members.map((x) => (x.user_id === user ? { ...x, search_tokens: tokens, tokens_day: d, searches: x.searches + 1 } : x)) }));
  secret ||= 1 + Math.floor(Math.random() * 6);
  if (spot !== secret) {
    log('searched', user, { spot });
    set({ cat: c });
    return { result: 'miss', hint: secret === 1 || secret === 5 ? 'high' : secret === 2 || secret === 4 ? 'green' : secret === 3 ? 'shop' : 'street', tokens };
  }
  if (get().members.some((x) => x.searches === 0)) {
    log('spotted', user, { spot });
    set({ cat: { ...c, spotted_by: user } });
    return { result: 'spotted', hint: null, tokens };
  }
  secret = 0;
  set((s) => ({
    cat: { ...c, status: 'ok', away_since: null, sick_since: null, neglect_since: null, spotted_by: null, found_at: nowIso(), food: 40, joy: 25, energy: 60, asleep: false, stats_at: nowIso() },
    members: s.members.map((x) => ({ ...x, searches: 0 })),
  }));
  log('found', user, { spot });
  return { result: 'found', hint: null, tokens };
}

// ------------------------------------------------------------ games, presents, wishes, notes

/** Same rules as public.finish_game(). */
function finish(user: string, game: GameId, score: number): GameResult {
  const c = fresh();
  if (c.status === 'away') fail('cat_away');
  if (c.status === 'sick') fail('cat_sick');
  const d = today();
  const old = get().scores.find((x) => x.user_id === user && x.game === game);
  const first = !old || old.day !== d;
  const record = !!old && beats(game, score, old.best);
  const bonus = record && old.record_day !== d;
  const row: Score = {
    home_id: HOME, user_id: user, game, plays: (old?.plays ?? 0) + 1, day: d,
    best: !old || record ? score : old.best,
    best_at: !old || record ? nowIso() : old.best_at,
    day_score: first ? score : game === 'stitch' ? Math.min(old.day_score, score) : Math.max(old.day_score, score),
    record_day: record ? d : (old?.record_day ?? null),
  };
  const fish = (first ? (game === 'stitch' ? STITCH_FISH : GAME_FISH) : 0) + (bonus ? RECORD_FISH : 0);
  if (!c.asleep) Object.assign(c, { joy: Math.min(100, c.joy + 6), energy: Math.max(Math.min(c.energy, 15), c.energy - 3) });
  Object.assign(c, { fish: c.fish + fish, xp: c.xp + (first ? 3 : 0) + (bonus ? 2 : 0) });
  if (c.food > 0 && c.joy > 0) c.neglect_since = null;
  set((s) => ({ cat: c, scores: [...s.scores.filter((x) => x !== old), row] }));
  if (first || bonus) log('game', user, { game, score, record });
  return { fish, record, first, best: row.best };
}

/** Same rules as public.open_gift(). */
function unwrap(user: string): GiftResult {
  const c = fresh();
  if (c.status === 'away') fail('cat_away');
  const d = today();
  if (get().members.find((m) => m.user_id === user)?.gift_day === d) fail('gift_opened');
  set((s) => ({ members: s.members.map((m) => (m.user_id === user ? { ...m, gift_day: d } : m)) }));
  const left = TREASURES.filter((t) => !get().treasures.some((x) => x.treasure === t.id));
  if (!left.length) {
    set({ cat: { ...c, fish: c.fish + GIFT_FISH } });
    return { treasure: null, fish: GIFT_FISH, item: null };
  }
  const { id } = left[Math.floor(Math.random() * left.length)];
  set((s) => ({ cat: c, treasures: [...s.treasures, { home_id: HOME, treasure: id, found_by: user, found_at: nowIso() }] }));
  log('treasure', user, { treasure: id });
  if (countIn(get().treasures, setOf(id)) < 6) return { treasure: id, fish: 0, item: null };
  const item = `scarf:${SETS[setOf(id)].scarf}`;
  set((s) => ({ inventory: s.inventory.includes(item) ? s.inventory : [...s.inventory, item] }));
  log('set', user, { item });
  return { treasure: id, fish: 0, item };
}

// ------------------------------------------------------------ the pretend partner

const NOTES = ['Don’t forget your water today!', 'I beat your cushion record. Sorry. (Not sorry.)', 'She sneezed on me this morning. So cute.', 'Good luck with studying! We believe in you.'];
let noteNo = 0;

/** While the app is closed the partner does one of their own quests a day, and now and then plays or leaves something. Feeding her is your job. */
function quietVisit() {
  const s = get();
  const partner = s.members.find((m) => m.user_id === THEM);
  if (!partner) return;
  const c = fresh();
  set((st) => ({ cat: c, members: st.members.map((m) => (m.user_id === THEM ? { ...m, last_seen: nowIso() } : m)) }));
  if (c.status !== 'ok') return;
  const open = s.quests.find((q) => q.owner_id === THEM && !s.completions.some((x) => x.quest_id === q.id && x.day === today()));
  const roll = Math.random();
  try {
    if (open && roll < 0.55) complete(THEM, open);
    else if (partner.gift_day !== today() && roll < 0.7) unwrap(THEM);
    else if (roll < 0.85) playGame();
    else if (!partner.note_at || Date.parse(partner.note_at) < now() - 40 * HOUR) writeNote();
  } catch {
    // the partner had other plans
  }
}

const HOUR = 3_600_000;

/** Fills in what happened between `since` and now. A good partner, but one who gives up after three days. */
function catchUp(since: number) {
  const end = Math.min(Date.now() - HOUR / 4, since + 72 * HOUR);
  for (let t = since + (2 + Math.random() * 4) * HOUR; t < end; t += (5 + Math.random() * 5) * HOUR) asIfAt(t, quietVisit);
}

function writeNote() {
  const text = NOTES[noteNo++ % NOTES.length];
  set((st) => ({ members: st.members.map((m) => (m.user_id === THEM ? { ...m, note: text, note_at: nowIso() } : m)) }));
  log('note', THEM);
}

function playGame() {
  const game = (['tower', 'snacks', 'peek'] as const)[Math.floor(Math.random() * 3)];
  const score = game === 'tower' ? 9 + Math.floor(Math.random() * 16) : game === 'snacks' ? 14 + Math.floor(Math.random() * 26) : 3 + Math.floor(Math.random() * 6);
  finish(THEM, game, score);
  return { game, score };
}

/** The partner pops in now and then: feeds, plays, cuddles, does a quest, or helps to search. */
export function partnerVisit() {
  const s = get();
  if (!on || !s.cat || !s.members.some((m) => m.user_id === THEM)) return;
  set((st) => ({ members: st.members.map((m) => (m.user_id === THEM ? { ...m, last_seen: nowIso() } : m)) }));
  const c = fresh();
  try {
    if (c.status === 'away') {
      const tried = new Set(s.activity.filter((a) => a.kind === 'searched').map((a) => Number(a.detail.spot)));
      const left = [1, 2, 3, 4, 5, 6].filter((x) => !tried.has(x));
      const spot = left.find((x) => x !== secret) ?? left[0];
      if (spot) {
        look(THEM, spot);
        s.toast(`${TheirName()} is helping you search`, 'info');
      }
      return;
    }
    const open = s.quests.find((q) => q.owner_id === THEM && !s.completions.some((x) => x.quest_id === q.id && x.day === today()));
    const roll = Math.random();
    const partner = s.members.find((m) => m.user_id === THEM);
    if (c.status === 'ok' && Math.random() < 0.34) {
      // sometimes they play, find a present or write a note instead
      if (partner?.gift_day !== today() && roll < 0.35) {
        const g = unwrap(THEM);
        if (g.treasure) s.toast(`${c.name} brought ${theirName()} a treasure: ${TREASURES[g.treasure - 1].name}`, 'star');
      } else if (roll < 0.68) {
        writeNote();
        s.toast(`${TheirName()} left you a note`, 'good');
      } else {
        const { game, score } = playGame();
        s.toast(`${TheirName()} got ${scoreText(game, score)} in ${gameOf(game).name}`, 'star');
      }
      return;
    }
    const kind: CatAction | 'quest' = c.status === 'sick' && c.fish >= MEDICINE_COST ? 'medicine' : open && roll < 0.4 ? 'quest' : c.asleep ? 'pet' : c.food < (keep ? 35 : 80) && c.fish >= FEED_COST && roll < 0.72 ? 'feed' : c.energy > 30 && c.status === 'ok' && roll < 0.88 ? 'play' : 'pet';
    if (kind === 'quest' && open) {
      const r = complete(THEM, open);
      s.toast(`${TheirName()} finished “${open.title}” (+${r.reward} fish)`, 'fish');
      if (r.bonus) setTimeout(() => get().toast(`${r.streak}-day streak! +${r.bonus} bonus fish`, 'fish'), 900);
    } else if (kind !== 'quest') {
      if (kind === 'pet') set({ cat: { ...c, last_pet_at: null } });
      act(THEM, kind);
      const verb: Record<CatAction, string> = { feed: 'fed', play: 'played with', pet: 'cuddled', medicine: 'gave medicine to', sleep: 'tucked in', wake: 'woke' };
      s.toast(`${TheirName()} ${verb[kind]} ${c.name}`, 'info');
    }
  } catch {
    // they simply changed their mind
  }
}

function keepVisiting() {
  if (partnerTimer) clearTimeout(partnerTimer);
  partnerTimer = setTimeout(
    () => {
      partnerVisit();
      keepVisiting();
    },
    // the preview shows everything in a few minutes; on a phone the partner has a life too
    keep ? (4 + Math.random() * 6) * 60_000 : 38_000 + Math.random() * 30_000,
  );
}

/** Jump ahead in time, so you can see hunger, sickness and the note she leaves. */
export function skip(hours: number) {
  travel(hours * 3_600_000);
  if (get().cat) set({ cat: fresh() });
}

const member = (id: string, name: string, daysAgo = 0): Member => ({
  home_id: HOME, user_id: id, display_name: name, search_tokens: 0, tokens_day: null, searches: 0, gift_day: null, note: null, note_at: null, last_seen: nowIso(), joined_at: new Date(now() - daysAgo * 86_400_000).toISOString(),
});

function newCat(name: string, scarf: Scarf): Cat {
  return {
    home_id: HOME, name, scarf, room: 'peach', food: 80, joy: 80, energy: 80, asleep: false, stats_at: nowIso(), fish: 20, xp: 0, status: 'ok', neglect_since: null, sick_since: null, away_since: null, spotted_by: null, found_at: null,
    last_pet_at: null, streak: 0, streak_day: null, bonus_day: null, wish_day: null, created_at: nowIso(),
  };
}

const quest = (owner: string, title: string, reward: 2 | 4 | 6, repeat: 'once' | 'daily' = 'daily'): Quest => ({ id: `demo-${nextId++}`, home_id: HOME, owner_id: owner, title, reward, repeat, created_by: owner, created_at: nowIso() });
const home = (): Home => ({ id: HOME, code: 'MEOW42', timezone: deviceTimeZone(), created_by: ME, created_at: nowIso() });

/** The partner gets the bracelet a little later. */
function partnerJoins() {
  setTimeout(() => {
    if (get().members.length !== 1) return;
    set((s) => ({ members: [...s.members, member(THEM, PARTNER)], quests: [...s.quests, quest(THEM, 'Practice guitar', 4), quest(THEM, 'Go for a run', 6)] }));
    log('joined', THEM);
    get().toast(`${TheirName()} joined the home`, 'good');
  }, 14_000);
}

/** Replaces every server call in the store. */
const actions = {
  boot: async () => {},
  loadHome: async () => {},
  reload: async () => {},
  refreshCat: async () => {
    if (get().cat) set({ cat: fresh() });
  },
  createHome: async (name: string, scarf: Scarf) => {
    const { draftName } = get();
    set({ home: home(), members: [member(ME, draftName || YOU)], cat: newCat(name, scarf), quests: [], completions: [], doneBefore: 0, inventory: [...new Set(['scarf:sunset', 'room:peach', `scarf:${scarf}`])], activity: [], scores: [], treasures: [], quilt: [] });
    log('created', ME, { cat: name });
    partnerJoins();
    keepVisiting();
  },
  previewHome: async (code: string) => (code.length === 6 ? { cat_name: 'Mishmish', scarf: 'mint' as Scarf, full: false, members: [{ user_id: THEM, display_name: PARTNER, can_reclaim: false }] } : fail('invalid_code')),
  joinHome: async () => begin(get().draftName || YOU),
  reclaimSpot: async () => begin(get().draftName || YOU),
  catAction: async (a: CatAction) => act(ME, a),
  addQuest: async (q: { title: string; ownerId: string; reward: 2 | 4 | 6; repeat: 'once' | 'daily' }) => set((s) => ({ quests: [...s.quests, { ...quest(q.ownerId, q.title.trim(), q.reward, q.repeat), created_by: ME }] })),
  deleteQuest: async (id: string) => set((s) => ({ quests: s.quests.filter((q) => q.id !== id) })),
  completeQuest: async (q: Quest) => complete(ME, q),
  undoQuest: async (q: Quest) => {
    const row = get().completions.find((c) => c.quest_id === q.id && c.day === today());
    if (!row) return;
    const c = fresh();
    set((s) => ({ completions: s.completions.filter((x) => x !== row), cat: { ...c, fish: Math.max(0, c.fish - row.reward), xp: Math.max(0, c.xp - 10) } }));
  },
  buyItem: async (item: string) => {
    const c = fresh();
    const [kind, id] = item.split(':');
    const price = (kind === 'scarf' ? SCARVES.filter((x) => x.set === undefined) : ROOMS).find((x) => x.id === id)?.price ?? fail('bad_item');
    if (c.fish < price) fail('no_fish');
    set((s) => ({ cat: { ...c, fish: c.fish - price, ...(kind === 'scarf' ? { scarf: id as Scarf } : { room: id as RoomTheme }) }, inventory: [...s.inventory, item] }));
    log('bought', ME, { item });
  },
  equipItem: async (item: string) => {
    const [kind, id] = item.split(':');
    set({ cat: { ...fresh(), ...(kind === 'scarf' ? { scarf: id as Scarf } : { room: id as RoomTheme }) } });
  },
  renameCat: async (name: string) => {
    set({ cat: { ...fresh(), name } });
    log('renamed', ME, { name });
  },
  setDisplayName: async (name: string) => set((s) => ({ members: s.members.map((m) => (m.user_id === ME ? { ...m, display_name: name } : m)) })),
  leaveHome: async () => {
    if (partnerTimer) clearTimeout(partnerTimer);
    forget();
    set({ home: null, members: [], cat: null, quests: [], completions: [], doneBefore: 0, inventory: [], activity: [], scores: [], treasures: [], quilt: [] });
  },
  search: async (spot: number) => {
    const r = look(ME, spot);
    if (r.result === 'spotted') setTimeout(partnerVisit, 2600);
    return r;
  },
  finishGame: async (game: GameId, score: number) => finish(ME, game, Math.round(score)),
  openGift: async () => unwrap(ME),
  grantWish: async () => {
    const c = fresh();
    if (c.status === 'away') fail('cat_away');
    if (c.wish_day === today()) fail('wish_done');
    set({ cat: { ...c, fish: c.fish + WISH_FISH, xp: c.xp + 3, joy: Math.min(100, c.joy + 10), neglect_since: null, wish_day: today() } });
    log('wish', ME);
  },
  leaveNote: async (text: string) => {
    const t = text.trim();
    if (!t || t.length > 140) fail('bad_note');
    set((s) => ({ members: s.members.map((m) => (m.user_id === ME ? { ...m, note: t, note_at: nowIso() } : m)) }));
    log('note', ME);
  },
};

/** A home that's already been lived in for a while. */
function begin(name: string) {
  const d = today();
  const mine = [quest(ME, 'Drink 8 glasses of water', 2), quest(ME, 'Read 20 pages', 4), quest(ME, 'Study for one hour', 6)];
  const theirs = [quest(THEM, 'Practice guitar', 4), quest(THEM, 'Go for a run', 6)];
  const past: Completion[] = [1, 2, 3, 5, 6].flatMap((n) => [mine[0], theirs[0]].map((q) => ({ quest_id: q.id, home_id: HOME, user_id: q.owner_id, day: addDays(d, -n), reward: q.reward, completed_at: nowIso() })));
  past.push({ quest_id: theirs[0].id, home_id: HOME, user_id: THEM, day: d, reward: 4, completed_at: nowIso() });
  const ago = (min: number) => new Date(now() - min * 60_000).toISOString();
  const story: [string, string | null, Record<string, unknown>, number][] = [
    ['quest', THEM, { title: 'Practice guitar', reward: 4 }, 26], ['pet', THEM, {}, 31], ['feed', ME, {}, 190], ['play', THEM, {}, 420], ['streak', null, { streak: 3, bonus: 10 }, 1100], ['quest', ME, { title: 'Drink 8 glasses of water', reward: 2 }, 1130],
    ['game', THEM, { game: 'tower', score: 17, record: true }, 1190], ['feed', THEM, {}, 1240], ['treasure', ME, { treasure: 5 }, 1300], ['quest', THEM, { title: 'Go for a run', reward: 6 }, 2650], ['pet', ME, {}, 2700], ['feed', ME, {}, 2750],
    ['bought', THEM, { item: 'scarf:berry' }, 2900], ['treasure', THEM, { treasure: 16 }, 4200], ['play', ME, {}, 4260], ['streak', null, { streak: 1, bonus: 10 }, 4300], ['quest', ME, { title: 'Read 20 pages', reward: 4 }, 4310],
    ['pet', THEM, {}, 5700], ['feed', THEM, {}, 5760], ['treasure', ME, { treasure: 8 }, 7200], ['feed', ME, {}, 7230], ['quest', THEM, { title: 'Practice guitar', reward: 4 }, 7300], ['play', THEM, {}, 8700], ['quest', ME, { title: 'Study for one hour', reward: 6 }, 8800],
    ['joined', THEM, {}, 12_900], ['created', ME, { cat: 'Mishmish' }, 13_000],
  ];
  const score = (user_id: string, game: GameId, best: number, daysAgo: number): Score => ({ home_id: HOME, user_id, game, best, best_at: nowIso(), day: addDays(d, -daysAgo), day_score: best, record_day: null, plays: 4 });
  set({
    home: home(),
    members: [member(ME, name, 9), { ...member(THEM, PARTNER, 9), last_seen: ago(26), gift_day: d, note: 'I left her some fish. Your turn to beat me at cushions!', note_at: ago(27) }],
    cat: { ...newCat('Mishmish', 'mint'), food: 58, joy: 64, energy: 72, fish: 64, xp: 268, streak: 3, streak_day: addDays(d, -1), bonus_day: addDays(d, -1), created_at: ago(13_000) },
    quests: [...mine, ...theirs],
    completions: past,
    doneBefore: 0,
    inventory: ['scarf:sunset', 'scarf:mint', 'scarf:berry', 'room:peach'],
    scores: [score(THEM, 'tower', 17, 1), score(THEM, 'snacks', 31, 2), score(THEM, 'stitch', 74, 0), score(ME, 'tower', 12, 2)],
    treasures: ([[8, ME, 5], [16, THEM, 3], [5, ME, 1], [20, THEM, 0]] as const).map(([treasure, found_by, ago_]) => ({ home_id: HOME, treasure, found_by, found_at: new Date(now() - ago_ * 86_400_000 - 1_800_000).toISOString() })),
    quilt: [6, 5, 3, 2, 1].map((n) => addDays(d, -n)),
    activity: story.map(([kind, user_id, detail, min]) => ({ id: nextId++, home_id: HOME, user_id, kind, detail, created_at: ago(min) })),
  });
  keepVisiting();
}

// ------------------------------------------------------------ kept on the phone

const SLICES = ['home', 'members', 'cat', 'quests', 'completions', 'doneBefore', 'inventory', 'activity', 'scores', 'treasures', 'quilt'] as const;
let saving: ReturnType<typeof setTimeout> | null = null;

function save() {
  if (saving) clearTimeout(saving);
  saving = null;
  const s = get();
  if (!s.home || !s.cat) return;
  // like the server: finished one-off quests are tidied away, the days they were done stay
  const old = addDays(today(), -60);
  const gone = new Set(s.quests.filter((q) => q.repeat === 'once' && s.completions.some((c) => c.quest_id === q.id && c.day < addDays(today(), -3))).map((q) => q.id));
  const state = Object.fromEntries(SLICES.map((k) => [k, s[k]]));
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), secret, nextId, noteNo, state: { ...state, quests: s.quests.filter((q) => !gone.has(q.id)), completions: s.completions.filter((c) => c.day >= old), doneBefore: s.doneBefore + s.completions.filter((c) => c.day < old).length } }));
  } catch {
    // the phone is full: keep playing, it just won't be remembered
  }
  void scheduleCatNotifications(s.cat, s.completions.some((c) => c.user_id === ME && c.day === today()));
}

function forget() {
  if (saving) clearTimeout(saving);
  saving = null;
  if (!keep) return;
  localStorage.removeItem(KEY);
  void cancelAllCatNotifications();
}

let watching = false;
function keepSafe() {
  if (!keep || watching) return;
  watching = true;
  useStore.subscribe((s, before) => {
    if (keep && s.home && SLICES.some((k) => s[k] !== before[k])) saving ??= setTimeout(save, 900);
  });
  AppState.addEventListener('change', (state) => {
    if (keep && state !== 'active' && saving) save();
  });
}

/** Back to the home that was kept on this phone. False if there is none. */
export function resumeDemo(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const kept = JSON.parse(raw) as { at: number; secret: number; nextId: number; noteNo: number; state: Pick<ReturnType<typeof get>, (typeof SLICES)[number]> };
    if (!kept.state.home || !kept.state.cat || !kept.state.members.length) return false;
    startDemo();
    ({ secret, nextId, noteNo } = kept);
    set({ ...kept.state, doneBefore: kept.state.doneBefore ?? 0 }); // homes from before this was counted
    catchUp(kept.at);
    set({ cat: fresh() });
    if (get().members.length < 2) partnerJoins();
    keepVisiting();
    return true;
  } catch {
    return false;
  }
}

/** The browser preview has a few buttons around the phone; they talk to the app through messages. */
function listenToPreview() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  window.addEventListener('message', (e: MessageEvent) => {
    const m = e.data as { purr?: string; value?: number } | null;
    if (m?.purr === 'hour') pinHour(typeof m.value === 'number' ? m.value : null);
    else if (m?.purr === 'skip' && typeof m.value === 'number') skip(m.value);
    else if (m?.purr === 'partner') partnerVisit();
    else if (m?.purr === 'reset') begin(YOU);
    else if (m?.purr === 'welcome') void get().leaveHome();
  });
}

/** Lets the page around the phone dress for day or night too. */
export function tellPreview(sky: { night: boolean; hour: number }) {
  if (!on || Platform.OS !== 'web' || typeof window === 'undefined' || window.parent === window) return;
  window.parent.postMessage({ purr: 'sky', ...sky }, '*');
}

/**
 * Play without a server. With `home`, as a preview: inside a home that's already lived in, forgotten afterwards.
 * Without it, on a phone, as practice: she is kept until you come back.
 */
export function startDemo(options: { home?: boolean; name?: string; keep?: boolean } = {}) {
  if (!on) listenToPreview();
  on = true;
  keep = options.keep ?? (!options.home && Platform.OS !== 'web');
  set({ ...actions, phase: 'ready', needsSetup: false, bootError: null, userId: ME } as Partial<ReturnType<typeof get>>);
  keepSafe();
  if (options.home) begin(options.name ?? YOU);
}
