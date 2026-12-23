import type { ArtName } from '@/art';

import { english } from './bidi';
import { TheirName, theirName } from './people';
import type { GameId, Score } from './types';

export type GameInfo = { id: GameId; name: string; line: string; art: ArtName; cloth: string; route: `/play/${GameId}` };

export const GAMES: readonly GameInfo[] = [
  { id: 'stitch', name: 'Daily Stitch', line: 'One thread, every hole', art: 'needle', cloth: '#CFE0E6', route: '/play/stitch' },
  { id: 'tower', name: 'Cushion Tower', line: 'Tap, hop, reach the moon', art: 'cush0', cloth: '#FBE3C6', route: '/play/tower' },
  { id: 'snacks', name: 'Snack Shower', line: 'Catch fish, dodge burrs', art: 'treat', cloth: '#F8D9D3', route: '/play/snacks' },
  { id: 'peek', name: 'Peekaboo', line: 'Which hat is she under?', art: 'cozy1', cloth: '#DDE7D3', route: '/play/peek' },
];

export const gameOf = (id: GameId) => GAMES.find((g) => g.id === id)!;

/** 83 -> "1:23" */
export const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** A score the way people say it. */
export function scoreText(game: GameId, score: number): string {
  if (game === 'stitch') return clockText(score);
  if (game === 'tower') return `${score} cushion${score === 1 ? '' : 's'}`;
  if (game === 'snacks') return `${score} snack${score === 1 ? '' : 's'}`;
  return `${score} round${score === 1 ? '' : 's'}`;
}

export const beats = (game: GameId, a: number, b: number) => (game === 'stitch' ? a < b : a > b);

/** The number to show for a player: today's time for the daily puzzle, the best ever for the rest. */
export function shownScore(game: GameId, score: Score | undefined, today: string): number | null {
  if (!score) return null;
  if (game === 'stitch') return score.day === today ? score.day_score : null;
  return score.best;
}

/** One line about the two of you, to go with a score. */
export function rivalry(game: GameId, mine: number | null, theirs: number | null, name: string): string {
  if (theirs === null) return mine === null ? '' : english(`${TheirName(name)} hasn’t played this ${game === 'stitch' ? 'today' : 'yet'}`);
  if (mine === null) return english(`${TheirName(name)}: ${scoreText(game, theirs)}. Your turn!`);
  if (mine === theirs) return `Exactly like ${theirName(name)}!`;
  if (beats(game, mine, theirs)) return `You’re ahead of ${theirName(name)}`;
  const gap = Math.abs(theirs - mine);
  if (game === 'stitch') return english(`${TheirName(name)} was ${gap} second${gap === 1 ? '' : 's'} faster`);
  return `${gap + 1} more to pass ${theirName(name)}`;
}
