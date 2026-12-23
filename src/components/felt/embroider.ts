import glyphs from './glyphs.json';

type Glyph = [number, number[][]];
const FONT = glyphs as unknown as Record<string, Glyph>;

const ACCENTS: Record<string, number[][]> = {
  '\u0300': [[-3, -4, 1, -1]], // grave
  '\u0301': [[-1, -1, 3, -4]], // acute
  '\u0302': [[-3, -1, 0, -4, 3, -1]], // circumflex
  '\u0303': [[-4, -2, -2, -4, 1, -2, 3, -4]], // tilde
  '\u0308': [
    [-3, -3, -2.6, -2.6],
    [2, -3, 2.4, -2.6],
  ], // diaeresis
  '\u0327': [[0, 10, 1, 12, -1, 13]], // cedilla
};

/** Can this text be sewn with the thread alphabet? (Latin letters, digits, punctuation) */
export function canEmbroider(text: string) {
  return [...text.normalize('NFD')].every((c) => c in FONT || c in ACCENTS);
}

function smooth(p: number[], ox: number, oy: number, k: number) {
  const X = (i: number) => ((p[i * 2] + ox) * k).toFixed(1);
  const Y = (i: number) => ((p[i * 2 + 1] + oy) * k).toFixed(1);
  const n = p.length / 2;
  if (n === 2) return `M${X(0)} ${Y(0)}L${X(1)} ${Y(1)}`;
  const mx = (i: number) => (((p[i * 2] + p[i * 2 + 2]) / 2 + ox) * k).toFixed(1);
  const my = (i: number) => (((p[i * 2 + 1] + p[i * 2 + 3]) / 2 + oy) * k).toFixed(1);
  let d = `M${X(0)} ${Y(0)}L${mx(0)} ${my(0)}`;
  for (let i = 1; i < n - 1; i++) d += `Q${X(i)} ${Y(i)} ${mx(i)} ${my(i)}`;
  return `${d}L${X(n - 1)} ${Y(n - 1)}`;
}

/**
 * Turns text into one continuous thread path. `size` is roughly the height of a capital letter.
 * `tail` is how far letters like p, g and f reach below the line.
 */
export function embroider(text: string, size: number): { d: string; width: number; height: number; tail: number } {
  const k = size / 21;
  const top = 21.5; // capitals run from -12 to 9, so this centres them in the 40-unit line
  let x = 2;
  let d = '';
  let last = 0;
  let deepest = 0;
  for (const c of text.normalize('NFD')) {
    const mark = ACCENTS[c];
    if (mark) {
      for (const s of mark) d += smooth(s, last, -6 + top, k);
      continue;
    }
    const g = FONT[c];
    if (!g) continue;
    for (const s of g[1]) {
      d += smooth(s, x, top, k);
      for (let i = 1; i < s.length; i += 2) deepest = Math.max(deepest, s[i]);
    }
    last = x + g[0] / 2;
    x += c === ' ' ? 9 : g[0];
  }
  return { d, width: (x + 3) * k, height: 40 * k, tail: Math.max(0, deepest + top + 3 - 40) * k };
}
