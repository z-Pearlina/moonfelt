import { hash, random } from './seed';

/**
 * One thread through every hole, visiting the numbered buttons in order.
 * Cells are numbered row by row. The same seed always makes the same pattern.
 */
export type Puzzle = { w: number; h: number; /** cell of button 1, 2, 3 … */ stops: number[]; /** one way to do it */ solution: number[] };

export function neighbours(cell: number, w: number, h: number): number[] {
  const x = cell % w;
  const y = Math.floor(cell / w);
  const out: number[] = [];
  if (x > 0) out.push(cell - 1);
  if (x < w - 1) out.push(cell + 1);
  if (y > 0) out.push(cell - w);
  if (y < h - 1) out.push(cell + w);
  return out;
}

export function makePuzzle(seed: number, w: number, h: number, stops: number): Puzzle {
  const rand = random(seed);
  // start with a plain zigzag, then keep re-tying its ends until nobody would recognise it
  let p: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.push(y * w + (y % 2 ? w - 1 - x : x));
  for (let i = 0; i < w * h * 14; i++) {
    if (rand() < 0.5) p.reverse();
    const near = neighbours(p[p.length - 1], w, h).filter((c) => c !== p[p.length - 2]);
    if (!near.length) continue;
    const at = p.indexOf(near[Math.floor(rand() * near.length)]);
    p = [...p.slice(0, at + 1), ...p.slice(at + 1).reverse()];
  }
  // buttons: both ends, and the rest spread along the thread with a little wobble
  const gap = (p.length - 1) / (stops - 1);
  const at = Array.from({ length: stops }, (_, i) => (i === 0 ? 0 : i === stops - 1 ? p.length - 1 : Math.round(i * gap + (rand() - 0.5) * gap * 0.7)));
  return { w, h, stops: at.map((i) => p[i]), solution: p };
}

/** Today's pattern, the same for both partners. Weekends are a little bigger. */
export function dailyPuzzle(day: string): Puzzle {
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
  const [w, h, n] = ([[6, 7, 8], [5, 5, 6], [5, 6, 6], [5, 6, 7], [6, 6, 7], [6, 6, 8], [6, 7, 9]] as const)[wd];
  return makePuzzle(hash(`stitch:${day}`), w, h, n);
}

/** More patterns for whoever can't stop: they slowly grow. */
export function extraPuzzle(n: number): Puzzle {
  const size = n < 3 ? [4, 5, 5] : n < 8 ? [5, 5, 6] : n < 16 ? [5, 6, 7] : n < 30 ? [6, 6, 8] : [6, 7, 9];
  return makePuzzle(hash(`extra:${n}`), size[0], size[1], size[2]);
}

/** May the thread go from the end of `trail` to `cell`? */
export function canStep(p: Puzzle, trail: readonly number[], cell: number): boolean {
  if (!trail.length) return cell === p.stops[0];
  if (trail.includes(cell) || !neighbours(trail[trail.length - 1], p.w, p.h).includes(cell)) return false;
  const stop = p.stops.indexOf(cell);
  if (stop < 0) return true;
  // buttons come in order, and the last one closes the pattern
  const reached = p.stops.filter((c) => trail.includes(c)).length;
  if (stop !== reached) return false;
  return stop < p.stops.length - 1 || trail.length === p.w * p.h - 1;
}

export const isSolved = (p: Puzzle, trail: readonly number[]) => trail.length === p.w * p.h && trail[trail.length - 1] === p.stops[p.stops.length - 1];

/** After a finger moves to `cell`: grow the thread, or pull it back to a cell it already crossed. */
export function moveTo(p: Puzzle, trail: readonly number[], cell: number): readonly number[] {
  const at = trail.indexOf(cell);
  if (at >= 0) return at === trail.length - 1 ? trail : trail.slice(0, at + 1);
  if (canStep(p, trail, cell)) return [...trail, cell];
  // a fast finger can skip a hole or two in a straight line
  const last = trail[trail.length - 1];
  if (last === undefined) return trail;
  const dx = (cell % p.w) - (last % p.w);
  const dy = Math.floor(cell / p.w) - Math.floor(last / p.w);
  if ((dx !== 0 && dy !== 0) || Math.abs(dx + dy) > 4) return trail;
  let out: readonly number[] = trail;
  let here = last;
  while (here !== cell) {
    here += dx ? Math.sign(dx) : Math.sign(dy) * p.w;
    if (!canStep(p, out, here)) return out;
    out = [...out, here];
  }
  return out;
}
