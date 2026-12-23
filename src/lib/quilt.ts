import type { ArtName } from '@/art';

import { hash, pick } from './seed';
import { dayIn } from './time';
import { treasureOf } from './treasures';
import type { Treasure } from './types';

export type QuiltPatch = { day: string; cloth: string; thread: string; art: ArtName; turn: number };

const CLOTH = ['#F6C9A8', '#F3B9AE', '#C9D8BB', '#BCD3DF', '#F5DDA2', '#D9CBE8', '#FBEFDF', '#E9B08C'] as const;
const THREAD = ['#E26D5C', '#FFF6E8', '#47718C', '#8A5C3E'] as const;
const MOTIFS: readonly ArtName[] = ['heart', 'star', 'paw', 'treat', 'house', 'moonp', 'sun', 'btn_orange', 'btn_sage', 'btn_blue', 'spool_o', 'cloud1', 'hearts2', 'yball', 'bird', 'balloon'];

/** One square for every day both partners looked after her. What she found that day decides the picture. */
export function patchFor(day: string, treasures: readonly Treasure[], tz: string): QuiltPatch {
  const h = hash(`patch:${day}`);
  const found = treasures.find((t) => dayIn(tz, new Date(t.found_at)) === day);
  const md = day.slice(5);
  const art: ArtName = md === '01-01' ? 'star' : md === '02-14' ? 'hearts2' : found ? treasureOf(found.treasure).art : pick(MOTIFS, h >>> 7);
  return { day, cloth: pick(CLOTH, h), thread: pick(THREAD, h >>> 3), art, turn: ((h >>> 11) % 17) - 8 };
}
