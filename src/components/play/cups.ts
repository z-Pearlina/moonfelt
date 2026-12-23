import { random } from '@/lib/seed';

/** Peekaboo: which hats trade places in a round, and how fast. */
export type Shuffle = { hats: number; /** pairs of places that swap */ swaps: [number, number][]; /** milliseconds per swap */ ms: number };

export function shuffleFor(round: number, seed: number): Shuffle {
  const rand = random(seed + round * 977);
  const hats = round < 6 ? 3 : 4;
  const count = Math.min(12, 2 + round);
  const swaps: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    let a = 0;
    let b = 0;
    // never undo the swap that was just made: that would be a wasted trick
    do {
      a = Math.floor(rand() * hats);
      b = Math.floor(rand() * hats);
    } while (a === b || (i > 0 && Math.min(a, b) === Math.min(...swaps[i - 1]) && Math.max(a, b) === Math.max(...swaps[i - 1])));
    swaps.push([a, b]);
  }
  return { hats, swaps, ms: Math.round(Math.max(215, 640 * 0.885 ** (round - 1))) };
}

/** Where the hat that starts at place `from` ends up. */
export function follow(from: number, swaps: readonly (readonly [number, number])[]): number {
  return swaps.reduce((at, [a, b]) => (at === a ? b : at === b ? a : at), from);
}
