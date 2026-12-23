/**
 * The room was modelled for a 390-point-wide screen. `k` scales it to this phone and `top` slides it so
 * the rug always ends just above the care buttons.
 */
export type Stage = {
  k: number;
  top: number;
  width: number;
  height: number;
  sx: (x: number) => number;
  sy: (y: number) => number;
};

/** The front edge of the rug and the top of the picture, in room units. */
const RUG = 668;
const CEILING = 56;
/** Where the floor boards end. */
const FLOOR = 872;

export function makeStage(width: number, height: number, floor: number): Stage {
  let k = width / 390;
  // short phones: step back a little, so the window stays below the name tag
  if (floor - RUG * k < 0) k = Math.max((width + 16) / 430, k * 0.9);
  // … but the floor boards always reach the bottom of the screen
  const top = Math.max(Math.min(floor - RUG * k, CEILING * k - 1), height - FLOOR * k);
  const left = (width - 390 * k) / 2;
  return { k, top, width, height, sx: (x) => left + x * k, sy: (y) => top + y * k };
}

/** How big things look when their feet are at height `y` on the floor (1 where she usually sits). */
export const scaleAt = (y: number) => {
  'worklet';
  return (y - 210) / 390;
};
