import { gameOf } from './games';
import { theirName } from './people';
import { hash, pick } from './seed';
import { addDays, dayIn } from './time';
import { treasureOf } from './treasures';
import type { Activity, GameId, Member } from './types';
import { weatherFor } from './weather';

export type Page = { day: string; text: string };

const SKY = {
  clear: ['Sunny day.', 'Blue sky all day.', 'The sun sat on my rug.'],
  cloudy: ['Cloudy. I like cloudy.', 'The sky wore a blanket today.'],
  rain: ['It rained. I stayed dry, because I am clever.', 'Rain on the window. Plip, plop.'],
  snow: ['It snowed! I watched every single flake.', 'Snow. My paws stayed inside.'],
  breeze: ['Windy. A leaf waved at me.', 'The wind was very chatty.'],
} as const;
const END = [
  'Tonight I will dream of fish.',
  'Now I am very round and very sleepy.',
  'I love it here. Good night.',
  'Tomorrow I will be even fluffier.',
  'I purred until I fell asleep.',
  'Best day since yesterday.',
];
const QUIET = ['Quiet day. I practised being a cushion.', 'Nobody came. I told the yarn everything.', 'I waited by the window. The bird says hi.', 'I slept on your side of the rug.'];

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What she writes about one day, from what really happened. */
export function diaryPage(day: string, acts: readonly Activity[], members: readonly Member[], userId: string | null): string {
  const seed = hash(`diary:${day}`);
  const say = (options: readonly string[], n: number) => pick(options, seed >>> n);
  const name = (id: string | null) => (id === userId ? 'you' : theirName(members.find((m) => m.user_id === id)?.display_name));
  const of = (kind: string) => acts.filter((a) => a.kind === kind);
  const who = (list: readonly Activity[]) => {
    const names = [...new Set(list.map((a) => name(a.user_id)))];
    return names.length > 1 ? `${names[0]} and ${names[1]}` : (names[0] ?? 'someone');
  };
  const out: string[] = [];

  const fed = of('feed');
  if (fed.length) out.push(say([`${cap(who(fed))} fed me ${times(fed.length)}. I acted surprised.`, `Fish ${times(fed.length)}, thanks to ${who(fed)}. I am mostly fish now.`, `${cap(who(fed))} filled my bowl ${times(fed.length)}. I licked it clean.`], 2));
  const found = of('treasure')[0];
  if (found) {
    const t = treasureOf(Number(found.detail.treasure));
    if (t) out.push(say([`I found a treasure for ${name(found.user_id)}: “${t.name}”. Nobody asked where I got it.`, `Look what I brought home for ${name(found.user_id)}: “${t.name}”!`], 4));
  }
  const played = of('game')[0];
  if (played) {
    const id = String(played.detail.game) as GameId;
    const score = Number(played.detail.score ?? 0);
    const n = name(played.user_id);
    if (id === 'tower') out.push(`I climbed ${score} cushions with ${n}. I could almost lick the moon.`);
    else if (id === 'snacks') out.push(`It rained snacks! I caught ${score} with ${n}.`);
    else if (id === 'peek') out.push(`I hid under a hat. ${cap(n)} found me ${times(score)}. Rude.`);
    else if (id === 'stitch') out.push(`${cap(n)} sewed today’s pattern. I only sat on it a little.`);
    else if (gameOf(id)) out.push(`We played ${gameOf(id).name}.`);
  }
  const quests = of('quest');
  if (quests.length) {
    const q = quests[seed % quests.length];
    const hero = name(q.user_id);
    out.push(say([`${cap(hero)} finished “${String(q.detail.title ?? 'a quest')}”. I helped by watching.`, `“${String(q.detail.title ?? 'A quest')}” is done. ${hero === theirName() ? 'That was your partner!' : `Well done, ${hero}!`}`], 6));
  }
  const pets = of('pet');
  if (pets.length) out.push(say([`${cap(who(pets))} found the good spot behind my ear.`, `I got cuddles from ${who(pets)}. Five stars.`], 8));
  const yarn = of('play');
  if (yarn.length && !played) out.push(say(['The yarn tried to run away. I was faster.', `${cap(who(yarn))} threw the yarn. I showed it who’s boss.`], 9));
  if (of('streak').length) out.push('We got a new square on our quilt!');
  if (of('got_sick').length) out.push('My tummy hurt. Please don’t forget me.');
  if (of('ran_away').length) out.push('I went out to look for you.');
  if (of('found').length) out.push('You both came to find me. I will never tell you how happy I was. (Very.)');

  if (!out.length) return say(QUIET, 1);
  const sky = SKY[weatherFor(day)];
  // three little facts are enough for a small paw
  return [say(sky, 12), ...out.slice(0, 3), say(END, 15)].join(' ');
}

/** Her last days, newest first. Today isn't written yet: she does that at bedtime. */
export function diaryPages(activity: readonly Activity[], members: readonly Member[], userId: string | null, tz: string, today: string, since: string, count = 7): Page[] {
  const byDay = new Map<string, Activity[]>();
  for (const a of activity) {
    const d = dayIn(tz, new Date(a.created_at));
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }
  const oldest = activity.length ? dayIn(tz, new Date(activity[activity.length - 1].created_at)) : today;
  const born = dayIn(tz, new Date(since));
  const pages: Page[] = [];
  for (let i = 1; i <= count; i++) {
    const day = addDays(today, -i);
    // only days that are completely in the log
    if (day < born || (day < oldest && !byDay.has(day))) break;
    pages.push({ day, text: diaryPage(day, byDay.get(day) ?? [], members, userId) });
  }
  return pages;
}
