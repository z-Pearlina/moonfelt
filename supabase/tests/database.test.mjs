// Runs every migration inside PGlite (Postgres in WebAssembly) with a
// Supabase-like setup, then checks the game rules, security and edge cases.
//
//   npm install --no-save @electric-sql/pglite
//   node supabase/tests/database.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
const read = (name) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8');
const MIGRATION = read('20261127000000_home_cat_and_quests');
const GAMES = read('20261223000000_games_and_keepsakes');
const HISTORY = read('20261224000000_history_that_stays');

await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key);
  create or replace function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create publication supabase_realtime;
  -- like Supabase: objects are owned by a non-superuser role that has BYPASSRLS
  create role supa nologin bypassrls;
  grant create on database postgres to supa;
  grant all on schema public to supa;
  grant usage on schema auth to supa;
  grant references, select on auth.users to supa;
  grant execute on function auth.uid() to supa;
  alter publication supabase_realtime owner to supa;
  grant anon, authenticated to supa;
`);
await db.exec('set role supa;\n' + MIGRATION + '\nreset role;');
const owner = await db.query(`select pg_get_userbyid(proowner) as o from pg_proc where proname = 'is_member'`);
console.log('functions owned by', owner.rows[0].o);
console.log('migration applied');

const U1 = '11111111-1111-1111-1111-111111111111';
const U2 = '22222222-2222-2222-2222-222222222222';
const U3 = '33333333-3333-3333-3333-333333333333';
await db.exec(`insert into auth.users values ('${U1}'), ('${U2}'), ('${U3}')`);

async function as(uid, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role;');
  }
}
async function su(sql, params = []) {
  await db.exec('reset role;');
  return db.query(sql, params);
}
async function fails(promise, msg) {
  try {
    await promise;
  } catch (e) {
    if (msg) assert.match(e.message, new RegExp(msg), `expected ${msg}, got ${e.message}`);
    return e.message;
  }
  throw new Error(`expected failure ${msg ?? ''}`);
}
const one = (r) => r.rows[0];

// ---------------------------------------------------------------- homes
const hid = one(await as(U1, `select public.create_home('Zineb', 'Mishmish', 'ocean', 'Africa/Algiers') as id`)).id;
assert.ok(hid);
const home = one(await as(U1, 'select * from public.homes'));
assert.equal(home.timezone, 'Africa/Algiers');
assert.match(home.code, /^[A-Z2-9]{6}$/);
let cat = one(await as(U1, 'select * from public.cats'));
assert.equal(cat.scarf, 'ocean');
assert.equal(cat.fish, 20);
const inv = (await as(U1, 'select item from public.inventory order by item')).rows.map((r) => r.item);
assert.deepEqual(inv, ['room:peach', 'scarf:ocean', 'scarf:sunset']);
await fails(as(U1, `select public.create_home('Zineb', 'Again', 'sunset', 'UTC')`), 'already_in_home');
await fails(as(U1, `select public.create_home('Zineb', 'X', 'gold', 'UTC')`), 'already_in_home');
assert.equal((await as(U3, 'select * from public.cats')).rows.length, 0, 'outsider cannot read the cat');
assert.equal((await as(null, 'select * from public.cats').catch(() => ({ rows: [] }))).rows.length, 0);
await fails(as(null, `select public.create_home('A', 'B', 'sunset', 'UTC')`), 'permission denied|not_authenticated');
console.log('homes ok');

// ---------------------------------------------------------------- joining
const preview = one(await as(U2, 'select public.home_preview($1) as p', [home.code.toLowerCase()])).p;
assert.equal(preview.cat_name, 'Mishmish');
assert.equal(preview.full, false);
await fails(as(U2, `select public.home_preview('ZZZZZZ')`), 'invalid_code');
await as(U2, 'select public.join_home($1, $2)', [` ${home.code.toLowerCase()} `, 'Amine']);
await fails(as(U3, 'select public.join_home($1, $2)', [home.code, 'Eve']), 'home_full');
assert.equal((await as(U2, 'select * from public.home_members')).rows.length, 2);
console.log('join ok');

// ---------------------------------------------------------------- direct writes are blocked
await fails(as(U1, 'update public.cats set fish = 9999'), 'permission denied');
await fails(as(U1, 'insert into public.activity (home_id, kind) values ($1, $2)', [hid, 'x']), 'permission denied');
await fails(as(U1, 'select * from private.cat_secrets'), 'permission denied');
await fails(as(U1, `select private.refresh($1, now() + interval '100 days')`, [hid]), 'permission denied');
await fails(as(U1, `select private.advance(c, now()) from public.cats c`), 'permission denied');
console.log('direct writes blocked ok');

// ---------------------------------------------------------------- quests
const q2 = one(await as(U1, `insert into public.quests (home_id, owner_id, title, reward, repeat) values ($1, $2, 'Read 20 pages', 4, 'daily') returning id`, [hid, U2])).id;
const q1 = one(await as(U1, `insert into public.quests (home_id, owner_id, title, reward) values ($1, $2, 'Finish the report', 6) returning id`, [hid, U1])).id;
await fails(as(U3, `insert into public.quests (home_id, owner_id, title, reward) values ($1, $2, 'hack', 6)`, [hid, U3]), 'row-level security');
await fails(as(U1, `insert into public.quests (home_id, owner_id, title, reward) values ($1, $2, 'bad owner', 6)`, [hid, U3]), 'row-level security');
await fails(as(U1, `insert into public.quests (home_id, owner_id, title, reward) values ($1, $2, 'bad reward', 50)`, [hid, U1]), 'check constraint');
await fails(as(U1, `insert into public.quests (home_id, owner_id, title, reward, created_by) values ($1, $2, 'spoof', 2, $3)`, [hid, U1, U2]), 'row-level security');
await fails(as(U1, 'select public.complete_quest($1)', [q2]), 'not_your_quest');

let r = one(await as(U2, 'select public.complete_quest($1) as r', [q2])).r;
assert.deepEqual(r, { reward: 4, bonus: 0, streak: 0 });
await fails(as(U2, 'select public.complete_quest($1)', [q2]), 'already_done');
r = one(await as(U1, 'select public.complete_quest($1) as r', [q1])).r;
assert.deepEqual(r, { reward: 6, bonus: 10, streak: 1 }, 'both did a quest today: streak + bonus');
cat = one(await as(U1, 'select * from public.cats'));
assert.equal(cat.fish, 20 + 4 + 6 + 10);
assert.equal(cat.xp, 20);

// undo
await as(U1, 'select public.undo_quest($1)', [q1]);
cat = one(await as(U1, 'select * from public.cats'));
assert.equal(cat.fish, 20 + 4 + 10);
await fails(as(U1, 'select public.undo_quest($1)', [q1]), 'not_done_today');
// a "once" quest done on an earlier day cannot be done again
await su(`update public.quest_completions set day = day - 1 where quest_id = $1`, [q2]);
await as(U1, 'select public.complete_quest($1)', [q1]);
await su(`update public.quest_completions set day = day - 3 where quest_id = $1`, [q1]);
await fails(as(U1, 'select public.complete_quest($1)', [q1]), 'already_done');
// daily quests can be done again the next day
r = one(await as(U2, 'select public.complete_quest($1) as r', [q2])).r;
assert.equal(r.reward, 4);
// daily cap: 8 rewarded completions per person per day
for (let i = 0; i < 9; i++) {
  const id = one(await as(U2, `insert into public.quests (home_id, owner_id, title, reward) values ($1, $2, $3, 2) returning id`, [hid, U2, `task ${i}`])).id;
  r = one(await as(U2, 'select public.complete_quest($1) as r', [id])).r;
  assert.equal(r.reward, i < 7 ? 2 : 0, `cap at completion ${i}`);
}
console.log('quests ok');

// ---------------------------------------------------------------- care actions
await su(`update public.cats set fish = 5, food = 50, joy = 50, energy = 50, stats_at = now()`);
cat = one(await as(U1, `select * from public.cat_action($1, 'feed')`, [hid]));
assert.equal(cat.fish, 2);
assert.ok(Math.abs(cat.food - 75) < 0.5);
await fails(as(U1, `select public.cat_action($1, 'feed')`, [hid]), 'no_fish');
cat = one(await as(U2, `select * from public.cat_action($1, 'play')`, [hid]));
assert.ok(Math.abs(cat.joy - 70) < 0.5 && Math.abs(cat.energy - 40) < 0.5 && Math.abs(cat.food - 70) < 0.5);
cat = one(await as(U2, `select * from public.cat_action($1, 'pet')`, [hid]));
assert.ok(Math.abs(cat.joy - 75) < 0.5);
cat = one(await as(U1, `select * from public.cat_action($1, 'pet')`, [hid]));
assert.ok(Math.abs(cat.joy - 75) < 0.5, 'pet bonus has a 10 minute cooldown');
cat = one(await as(U1, `select * from public.cat_action($1, 'sleep')`, [hid]));
assert.equal(cat.asleep, true);
await fails(as(U1, `select public.cat_action($1, 'dance')`, [hid]), 'bad_action');
await fails(as(U3, `select public.cat_action($1, 'feed')`, [hid]), 'not_member');
await fails(as(U1, `select public.cat_action($1, 'medicine')`, [hid]), 'not_sick');
console.log('actions ok');

// ---------------------------------------------------------------- time: decay, sleep, auto-wake
// asleep with energy 40 for 2 h: energy +24, food -4, joy unchanged
await su(`update public.cats set asleep = true, energy = 40, food = 60, joy = 60, stats_at = now() - interval '2 hours', neglect_since = null`);
cat = one(await as(U1, `select * from public.refresh_cat($1)`, [hid]));
assert.ok(Math.abs(cat.energy - 64) < 0.2 && Math.abs(cat.food - 56) < 0.2 && Math.abs(cat.joy - 60) < 0.2, JSON.stringify(cat));
// asleep 10 h from energy 40: full after 5 h, then awake 5 h
await su(`update public.cats set asleep = true, energy = 40, food = 60, joy = 60, stats_at = now() - interval '10 hours'`);
cat = one(await as(U1, `select * from public.refresh_cat($1)`, [hid]));
assert.equal(cat.asleep, false);
assert.ok(Math.abs(cat.energy - 85) < 0.2, `energy ${cat.energy}`);
assert.ok(Math.abs(cat.food - (60 - 10 - 20)) < 0.2, `food ${cat.food}`);
assert.ok(Math.abs(cat.joy - (60 - 15)) < 0.2, `joy ${cat.joy}`);
console.log('decay ok');

// ---------------------------------------------------------------- sick and runaway
// food runs out after 5 h, sick 12 h later
await su(`update public.cats set asleep = false, food = 20, joy = 80, energy = 80, fish = 100, stats_at = now() - interval '18 hours', status = 'ok', neglect_since = null`);
cat = one(await as(U1, `select * from public.refresh_cat($1)`, [hid]));
assert.equal(cat.status, 'sick');
const sickSince = one(await su(`select extract(epoch from (now() - sick_since)) / 3600 as h from public.cats`)).h;
assert.ok(Math.abs(sickSince - 1) < 0.05, `sick for ${sickSince} h`);
await fails(as(U1, `select public.cat_action($1, 'play')`, [hid]), 'cat_sick');
cat = one(await as(U1, `select * from public.cat_action($1, 'feed')`, [hid]));
assert.equal(cat.status, 'sick', 'food alone does not cure');
cat = one(await as(U1, `select * from public.cat_action($1, 'medicine')`, [hid]));
assert.equal(cat.status, 'ok');
assert.equal(cat.fish, 100 - 3 - 15);
assert.equal(cat.neglect_since, null);

// neglected long enough to run away in a single refresh
await su(`update public.cats set food = 10, joy = 10, stats_at = now() - interval '60 hours', status = 'ok', neglect_since = null`);
cat = one(await as(U2, `select * from public.refresh_cat($1)`, [hid]));
assert.equal(cat.status, 'away');
const kinds = (await as(U1, `select kind from public.activity order by id`)).rows.map((x) => x.kind);
assert.ok(kinds.includes('ran_away'));
await fails(as(U1, `select public.cat_action($1, 'feed')`, [hid]), 'cat_away');
const spot = one(await su('select hiding_spot from private.cat_secrets')).hiding_spot;
const wrong = (spot % 6) + 1;
const wrong2 = (wrong % 6) + 1;
console.log('sick/away ok, hiding at', spot);

// ---------------------------------------------------------------- search
r = one(await as(U1, 'select public.search_spot($1, $2) as r', [hid, wrong])).r;
assert.equal(r.result, 'miss');
assert.ok(['high', 'green', 'shop', 'street'].includes(r.hint));
assert.equal(r.tokens, 1);
r = one(await as(U1, 'select public.search_spot($1, $2) as r', [hid, spot])).r;
assert.equal(r.result, 'spotted', 'partner has not helped yet');
await fails(as(U1, 'select public.search_spot($1, $2)', [hid, wrong2]), 'no_searches');
// a quest done while the cat is away gives one more search
const q3 = one(await as(U1, `insert into public.quests (home_id, owner_id, title, reward) values ($1, $2, 'walk', 2) returning id`, [hid, U1])).id;
await as(U1, 'select public.complete_quest($1)', [q3]);
r = one(await as(U2, 'select public.search_spot($1, $2) as r', [hid, wrong2])).r;
assert.equal(r.result, 'miss');
r = one(await as(U1, 'select public.search_spot($1, $2) as r', [hid, spot])).r;
assert.equal(r.result, 'found');
cat = one(await as(U1, 'select * from public.cats'));
assert.equal(cat.status, 'ok');
assert.ok(cat.found_at);
await fails(as(U1, 'select public.search_spot($1, 1)', [hid]), 'cat_not_away');
console.log('search ok');

// ---------------------------------------------------------------- shop
await su(`update public.cats set fish = 50`);
cat = one(await as(U1, `select * from public.buy_item($1, 'scarf:berry')`, [hid]));
assert.equal(cat.fish, 10);
assert.equal(cat.scarf, 'berry');
await fails(as(U1, `select public.buy_item($1, 'scarf:berry')`, [hid]), 'already_owned');
await fails(as(U1, `select public.buy_item($1, 'room:mint')`, [hid]), 'no_fish');
await fails(as(U1, `select public.buy_item($1, 'scarf:gold')`, [hid]), 'bad_item');
cat = one(await as(U2, `select * from public.equip_item($1, 'scarf:sunset')`, [hid]));
assert.equal(cat.scarf, 'sunset');
await fails(as(U2, `select public.equip_item($1, 'room:sky')`, [hid]), 'not_owned');
cat = one(await as(U2, `select * from public.rename_cat($1, '  Mimi ')`, [hid]));
assert.equal(cat.name, 'Mimi');
await fails(as(U2, `select public.rename_cat($1, '')`, [hid]), 'bad_name');
console.log('shop ok');

// ---------------------------------------------------------------- version 3 arrives in a home that is already lived in
const old = one(await su('select to_jsonb(c) as c from public.cats c')).c;
const oldLog = one(await su('select count(*)::int as n from public.activity')).n;
await db.exec('set role supa;\n' + GAMES + '\nreset role;');
assert.deepEqual(one(await su('select to_jsonb(c) as c from public.cats c')).c, { ...old, wish_day: null }, 'the cat is untouched');
assert.equal(one(await su('select count(*)::int as n from public.activity')).n, oldLog);
const calm = () => su(`update public.cats set status = 'ok', asleep = false, food = 80, joy = 50, energy = 80, fish = 50, xp = 100, stats_at = now(), neglect_since = null, sick_since = null, away_since = null`);
const finish = async (uid, game, score) => one(await as(uid, 'select public.finish_game($1, $2, $3) as r', [hid, game, score])).r;
const count = async (kind) => one(await su('select count(*)::int as n from public.activity where kind = $1', [kind])).n;
console.log('upgrade ok');

// ---------------------------------------------------------------- games
await calm();
assert.deepEqual(await finish(U1, 'tower', 10), { fish: 3, record: false, first: true, best: 10 });
cat = one(await as(U1, 'select * from public.cats'));
assert.equal(cat.fish, 53);
assert.equal(cat.xp, 103);
assert.ok(Math.abs(cat.joy - 56) < 0.2 && Math.abs(cat.energy - 77) < 0.2, 'playing makes her happy');
assert.deepEqual(await finish(U1, 'tower', 12), { fish: 2, record: true, first: false, best: 12 });
assert.deepEqual(await finish(U1, 'tower', 15), { fish: 0, record: true, first: false, best: 15 }, 'one record bonus a day');
assert.deepEqual(await finish(U1, 'tower', 5), { fish: 0, record: false, first: false, best: 15 });
assert.equal(await count('game'), 2, 'only rounds that bring fish are in the log');
assert.deepEqual(await finish(U2, 'tower', 17), { fish: 3, record: false, first: true, best: 17 }, 'each partner has their own score');
assert.deepEqual(await finish(U1, 'stitch', 80), { fish: 5, record: false, first: true, best: 80 });
assert.deepEqual(await finish(U1, 'stitch', 70), { fish: 2, record: true, first: false, best: 70 }, 'faster is better');
assert.deepEqual(await finish(U1, 'stitch', 95), { fish: 0, record: false, first: false, best: 70 });
let score = one(await as(U2, `select * from public.game_scores where user_id = $1 and game = 'stitch'`, [U1]));
assert.equal(score.day_score, 70);
assert.equal(score.plays, 3);
// the next day
await su(`update public.game_scores set day = day - 1, record_day = record_day - 1`);
assert.deepEqual(await finish(U1, 'stitch', 200), { fish: 5, record: false, first: true, best: 70 });
score = one(await as(U1, `select * from public.game_scores where user_id = $1 and game = 'stitch'`, [U1]));
assert.equal(score.day_score, 200, 'a new day starts a new race');
assert.deepEqual(await finish(U1, 'tower', 16), { fish: 5, record: true, first: true, best: 16 }, 'first round of the day and a record');
await fails(finish(U1, 'chess', 3), 'bad_game');
await fails(finish(U1, 'tower', -1), 'bad_score');
await fails(finish(U1, 'tower', 100001), 'bad_score');
await fails(finish(U3, 'tower', 3), 'not_member');
await fails(as(null, 'select public.finish_game($1, $2, 3)', [hid, 'tower']), 'permission denied');
await fails(as(U1, `update public.game_scores set best = 9999`), 'permission denied');
await fails(as(U1, `insert into public.game_scores (home_id, user_id, game, best, day, day_score) values ($1, $2, 'peek', 99, current_date, 99)`, [hid, U1]), 'permission denied');
assert.equal((await as(U3, 'select * from public.game_scores')).rows.length, 0, 'outsiders see no scores');
await su(`update public.cats set asleep = true, joy = 50, energy = 40`);
await finish(U2, 'peek', 4);
cat = one(await as(U1, 'select * from public.cats'));
assert.ok(cat.asleep && Math.abs(cat.joy - 50) < 0.2, 'dreams do not count as playtime');
await su(`update public.cats set asleep = false, energy = 10`);
await finish(U2, 'peek', 5);
cat = one(await as(U1, 'select * from public.cats'));
assert.ok(Math.abs(cat.energy - 10) < 0.2, 'games never wear her out');
await su(`update public.cats set status = 'sick', sick_since = now()`);
await fails(finish(U1, 'tower', 3), 'cat_sick');
await su(`update public.cats set status = 'away', away_since = now()`);
await fails(finish(U1, 'tower', 3), 'cat_away');
await fails(as(U1, 'select public.open_gift($1)', [hid]), 'cat_away');
await fails(as(U1, 'select public.grant_wish($1)', [hid]), 'cat_away');
console.log('games ok');

// ---------------------------------------------------------------- presents and treasures
await calm();
const unwrap = async (uid) => one(await as(uid, 'select public.open_gift($1) as r', [hid])).r;
const got = [await unwrap(U1)];
await fails(unwrap(U1), 'gift_opened');
got.push(await unwrap(U2));
for (let i = 0; i < 22; i++) {
  await su('update public.home_members set gift_day = gift_day - 1');
  got.push(await unwrap(i % 2 ? U2 : U1));
}
assert.deepEqual(got.map((g) => g.treasure).sort((a, b) => a - b), Array.from({ length: 24 }, (_, i) => i + 1), 'never the same treasure twice');
const scarves = ['scarf:honey', 'scarf:cherry', 'scarf:lagoon', 'scarf:midnight'];
got.forEach((g, i) => {
  if (!g.item) return;
  const set = scarves.indexOf(g.item);
  assert.equal(Math.floor((g.treasure - 1) / 6), set);
  assert.equal(got.slice(0, i + 1).filter((x) => Math.floor((x.treasure - 1) / 6) === set).length, 6, 'the scarf comes with the last piece of its set');
});
assert.deepEqual(got.map((g) => g.item).filter(Boolean).sort(), [...scarves].sort());
await su('update public.home_members set gift_day = null');
assert.deepEqual(await unwrap(U1), { treasure: null, fish: 8, item: null }, 'afterwards the presents hold fish');
cat = one(await as(U1, `select * from public.equip_item($1, 'scarf:honey')`, [hid]));
assert.equal(cat.scarf, 'honey');
assert.equal((await as(U3, 'select * from public.treasures')).rows.length, 0);
await fails(as(U1, `insert into public.treasures (home_id, treasure) values ($1, 3)`, [hid]), 'permission denied');
await su(`delete from public.inventory where item = 'scarf:midnight'`);
await fails(as(U1, `select public.buy_item($1, 'scarf:midnight')`, [hid]), 'bad_item');
console.log('presents ok');

// ---------------------------------------------------------------- wishes and notes
await calm();
cat = one(await as(U2, 'select * from public.grant_wish($1)', [hid]));
assert.equal(cat.fish, 55);
assert.equal(cat.xp, 103);
assert.ok(cat.wish_day);
cat = one(await as(U1, 'select * from public.cats'));
assert.ok(cat.wish_day, 'both partners see that it came true');
await fails(as(U1, 'select public.grant_wish($1)', [hid]), 'wish_done');
await su('update public.cats set wish_day = wish_day - 1');
await as(U1, 'select public.grant_wish($1)', [hid]);
await as(U1, 'select public.leave_note($1)', ['  Don’t forget to drink water!  ']);
const letter = one(await as(U2, 'select note, note_at from public.home_members where user_id = $1', [U1]));
assert.equal(letter.note, 'Don’t forget to drink water!');
assert.ok(letter.note_at);
await fails(as(U1, `select public.leave_note('   ')`), 'bad_note');
await fails(as(U1, 'select public.leave_note($1)', ['x'.repeat(141)]), 'bad_note');
await fails(as(U3, `select public.leave_note('hi')`), 'not_member');
await fails(as(U1, `update public.home_members set note = 'hacked' where user_id = $1`, [U2]), 'permission denied');
assert.equal(await count('note'), 1);
assert.equal(await count('wish'), 2);
console.log('wishes and notes ok');

// ---------------------------------------------------------------- history that stays
await db.exec('set role supa;\n' + HISTORY + '\nreset role;');
const done = async () => one(await as(U2, 'select count(*)::int as n from public.quest_completions')).n;
const chore = one(await as(U1, `insert into public.quests (home_id, owner_id, title, reward, repeat) values ($1, $2, 'Hang up the picture', 2, 'once') returning id`, [hid, U1])).id;
const doneBefore = await done();
await as(U1, 'select public.complete_quest($1)', [chore]);
assert.equal(await done(), doneBefore + 1);
await as(U2, 'delete from public.quests where id = $1', [chore]);
assert.equal(await done(), doneBefore + 1, 'a finished quest still counts after it is removed');
await fails(as(U1, 'select public.undo_quest($1)', [chore]), 'quest_not_found');
await fails(as(U1, 'delete from public.quest_completions where quest_id = $1', [chore]), 'permission denied');
console.log('history ok');

// ---------------------------------------------------------------- reclaim and leave
await fails(as(U3, 'select public.reclaim_spot($1, $2, $3)', [home.code, U2, 'Amine']), 'member_active');
await su(`update public.home_members set last_seen = now() - interval '2 hours' where user_id = $1`, [U2]);
const pv = one(await as(U3, 'select public.home_preview($1) as p', [home.code])).p;
assert.equal(pv.full, true);
assert.ok(pv.members.find((m) => m.user_id === U2).can_reclaim);
await as(U3, 'select public.reclaim_spot($1, $2, $3)', [home.code, U2, 'Amine']);
assert.equal((await as(U2, 'select * from public.cats')).rows.length, 0, 'old session lost access');
assert.equal((await as(U3, 'select * from public.quests where owner_id = $1', [U3])).rows.length > 0, true);
assert.equal(one(await as(U3, `select best from public.game_scores where user_id = $1 and game = 'tower'`, [U3])).best, 17, 'scores move along');
assert.ok((await as(U3, 'select * from public.treasures where found_by = $1', [U3])).rows.length > 0);
await as(U3, 'select public.leave_home()');
assert.equal((await as(U1, 'select * from public.home_members')).rows.length, 1);
assert.equal((await as(U1, 'select * from public.game_scores where user_id = $1', [U3])).rows.length, 0);
assert.equal(one(await as(U1, `select detail ->> 'name' as name from public.activity where kind = 'left'`)).name, 'Amine', 'the log knows who left');
await as(U1, 'select public.leave_home()');
assert.equal(one(await su('select count(*)::int as n from public.homes')).n, 0, 'empty home deleted');
assert.equal(one(await su('select count(*)::int as n from public.quest_completions')).n, 0, 'and everything in it');
console.log('reclaim/leave ok');

// ---------------------------------------------------------------- anon cannot call anything
await fails(as(null, `select public.join_home('ABCDEF', 'x')`), 'permission denied');
for (const call of [`public.leave_note('x')`, `public.open_gift('${hid}')`, `public.grant_wish('${hid}')`]) await fails(as(null, `select ${call}`), 'permission denied');
console.log('\nALL DATABASE TESTS PASSED');
