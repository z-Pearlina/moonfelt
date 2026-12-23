/** One wool texture + motion map per pose; `patch` is the wool hidden under eyes or treat. */
export const POSE_TEXTURES: Record<number, readonly [number, number, number | null]> = {
  1: [require('@/assets/felt/cat/p1.webp'), require('@/assets/felt/cat/w1.png'), require('@/assets/felt/cat/u1.webp')],
  2: [require('@/assets/felt/cat/p2.webp'), require('@/assets/felt/cat/w2.png'), null],
  3: [require('@/assets/felt/cat/p3.webp'), require('@/assets/felt/cat/w3.png'), require('@/assets/felt/cat/u3.webp')],
  4: [require('@/assets/felt/cat/p4.webp'), require('@/assets/felt/cat/w4.png'), null],
  5: [require('@/assets/felt/cat/p5.webp'), require('@/assets/felt/cat/w5.png'), null],
  6: [require('@/assets/felt/cat/p6.webp'), require('@/assets/felt/cat/w6.png'), require('@/assets/felt/cat/u6.webp')],
  7: [require('@/assets/felt/cat/p7.webp'), require('@/assets/felt/cat/w7.png'), null],
  8: [require('@/assets/felt/cat/p8.webp'), require('@/assets/felt/cat/w8.png'), null],
  9: [require('@/assets/felt/cat/p9.webp'), require('@/assets/felt/cat/w9.png'), require('@/assets/felt/cat/u9.webp')],
  // raised arms, drawn behind poses 4 and 7
  10: [require('@/assets/felt/cat/pa.webp'), require('@/assets/felt/cat/wa.png'), null],
  11: [require('@/assets/felt/cat/pa.webp'), require('@/assets/felt/cat/wa.png'), null],
};

export const CAT_TEXTURES = Object.values(POSE_TEXTURES)
  .flat()
  .filter((m, i, all): m is number => m !== null && all.indexOf(m) === i);
