/** Small path helpers for hand-cut edges, thread and pinking shears. */

/** Tiny repeatable random generator, so a patch keeps its own fibres between renders. */
export function seeded(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function roundRectPath(x: number, y: number, w: number, h: number, r: number) {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M${x + q} ${y}H${x + w - q}A${q} ${q} 0 0 1 ${x + w} ${y + q}V${y + h - q}A${q} ${q} 0 0 1 ${x + w - q} ${y + h}H${x + q}A${q} ${q} 0 0 1 ${x} ${y + h - q}V${y + q}A${q} ${q} 0 0 1 ${x + q} ${y}Z`;
}

/** A point and outward normal at distance `d` along a rounded rectangle. */
function onRoundRect(d: number, w: number, h: number, r: number): [number, number, number, number] {
  const q = Math.max(0.01, Math.min(r, w / 2, h / 2));
  const sw = w - 2 * q;
  const sh = h - 2 * q;
  const c = (Math.PI / 2) * q;
  let t = d % (2 * sw + 2 * sh + 4 * c);
  const corner = (cx: number, cy: number, a0: number): [number, number, number, number] => {
    const a = a0 + t / q;
    return [cx + q * Math.cos(a), cy + q * Math.sin(a), Math.cos(a), Math.sin(a)];
  };
  if (t < sw) return [q + t, 0, 0, -1];
  t -= sw;
  if (t < c) return corner(w - q, q, -Math.PI / 2);
  t -= c;
  if (t < sh) return [w, q + t, 1, 0];
  t -= sh;
  if (t < c) return corner(w - q, h - q, 0);
  t -= c;
  if (t < sw) return [w - q - t, h, 0, 1];
  t -= sw;
  if (t < c) return corner(q, h - q, Math.PI / 2);
  t -= c;
  if (t < sh) return [0, h - q - t, -1, 0];
  t -= sh;
  return corner(q, q, Math.PI);
}

export const roundRectLength = (w: number, h: number, r: number) => {
  const q = Math.min(r, w / 2, h / 2);
  return 2 * (w - 2 * q) + 2 * (h - 2 * q) + 2 * Math.PI * q;
};

/** Loose wool strands sticking out of a felt edge, as one path. */
export function fuzzPath(w: number, h: number, r: number, seed: number, gap = 2.8, reach = 2.0) {
  const rand = seeded(seed);
  const total = roundRectLength(w, h, r);
  let out = '';
  for (let d = 0; d < total; d += gap * (0.6 + rand() * 0.9)) {
    const [x, y, nx, ny] = onRoundRect(d, w, h, r);
    const len = reach * (0.35 + rand() * 0.95) * (rand() < 0.05 ? 2 : 1);
    const side = (rand() - 0.5) * 5;
    const ex = x + nx * len - ny * side;
    const ey = y + ny * len + nx * side;
    const mx = x + nx * len * 0.9 - ny * side * 0.25;
    const my = y + ny * len * 0.9 + nx * side * 0.25;
    out += `M${(x - nx * 1.5).toFixed(1)} ${(y - ny * 1.5).toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }
  return out;
}

/** Edge cut with pinking shears: a zigzag along the top, straight sides. */
export function pinkedTop(w: number, h: number, tooth = 10, depth = 5) {
  const n = Math.max(2, Math.round(w / tooth));
  const s = w / n;
  let d = `M0 ${h}V${depth}`;
  for (let i = 0; i < n; i++) d += `L${((i + 0.5) * s).toFixed(2)} 0L${((i + 1) * s).toFixed(2)} ${depth}`;
  return `${d}V${h}Z`;
}

/** A square of fabric with all four edges pinked. */
export function pinkedSquare(size: number, tooth = 7, depth = 3.2) {
  const n = Math.max(3, Math.round(size / tooth));
  const s = (size - 2 * depth) / n;
  const a = depth;
  const b = size - depth;
  let d = `M${a} ${a}`;
  for (let i = 0; i < n; i++) d += `L${a + (i + 0.5) * s} 0L${a + (i + 1) * s} ${a}`;
  for (let i = 0; i < n; i++) d += `L${size} ${a + (i + 0.5) * s}L${b} ${a + (i + 1) * s}`;
  for (let i = 0; i < n; i++) d += `L${b - (i + 0.5) * s} ${size}L${b - (i + 1) * s} ${b}`;
  for (let i = 0; i < n; i++) d += `L0 ${b - (i + 0.5) * s}L${a} ${b - (i + 1) * s}`;
  return `${d}Z`;
}

/** Evenly spaced stitches around a circle, starting at the top; returns [filled, empty] paths. */
export function ringStitches(cx: number, cy: number, r: number, count: number, filled: number, fill = 0.62): [string, string] {
  let on = '';
  let off = '';
  const step = (2 * Math.PI) / count;
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + i * step + step * (1 - fill) * 0.5;
    const b = a + step * fill;
    const d = `M${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}A${r} ${r} 0 0 1 ${(cx + r * Math.cos(b)).toFixed(2)} ${(cy + r * Math.sin(b)).toFixed(2)}`;
    if (i < filled) on += d;
    else off += d;
  }
  return [on, off];
}
