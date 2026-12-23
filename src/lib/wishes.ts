import type { ArtName } from '@/art';

import { hash } from './seed';
import type { GameId } from './types';

/** Things that can happen to her and that a wish may be about. */
export type Moment = 'cuddle' | 'belly' | 'boop' | 'feed' | 'yarn' | 'trick' | 'quest' | 'note' | GameId;

export type Wish = { on: Moment; times: number; art: ArtName; text: string; hint: string };

const WISHES: readonly Wish[] = [
  { on: 'cuddle', times: 1, art: 'heart', text: 'A long cuddle, please?', hint: 'Stroke her and keep going' },
  { on: 'tower', times: 1, art: 'cush0', text: 'I want to climb cushions!', hint: 'Play Cushion Tower once' },
  { on: 'boop', times: 3, art: 'paw', text: 'Boop my nose. Three times.', hint: 'Tap her nose three times' },
  { on: 'snacks', times: 1, art: 'treat', text: 'Make it rain fish today!', hint: 'Play Snack Shower once' },
  { on: 'yarn', times: 3, art: 'yball', text: 'Throw the yarn. Again! Again!', hint: 'Throw the yarn three times' },
  { on: 'peek', times: 1, art: 'cozy1', text: 'You hide me, you find me', hint: 'Play Peekaboo once' },
  { on: 'belly', times: 1, art: 'hearts2', text: 'Belly rubs. Just this once.', hint: 'Rub her belly' },
  { on: 'stitch', times: 1, art: 'needle', text: 'Sew something pretty with me', hint: 'Solve the Daily Stitch' },
  { on: 'trick', times: 1, art: 'star', text: 'Ask me to do a trick!', hint: 'Open the toy box and pick a trick' },
  { on: 'quest', times: 1, art: 'list', text: 'Finish one quest and tell me about it', hint: 'Sew on one quest' },
  { on: 'feed', times: 1, art: 'treat', text: 'Something yummy? I was very good', hint: 'Feed her' },
  { on: 'note', times: 1, art: 'note', text: 'Write to your partner. I’ll deliver it!', hint: 'Leave a note on the Us page' },
];

/** Today's wish: the same one on both phones, never the same two days in a row. */
export function wishFor(day: string): Wish {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const round = Math.floor(n / WISHES.length);
  const shuffled = (r: number) => WISHES.map((_, i) => i).sort((a, b) => hash(`${r}:${a}`) - hash(`${r}:${b}`));
  // a fresh order for every round of twelve days, that never starts with the wish the last round ended on
  const order = shuffled(round);
  if (order[0] === shuffled(round - 1)[WISHES.length - 1]) [order[0], order[1]] = [order[1], order[0]];
  return WISHES[order[((n % WISHES.length) + WISHES.length) % WISHES.length]];
}
