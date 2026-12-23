import { useCallback, useMemo, useRef } from 'react';
import { cancelAnimation, Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import type { Drive, Place } from '@/components/cat/CatView';
import { HOP_MS, JUMP_MS } from '@/components/cat/director';
import { scaleAt } from '@/components/room/stage';

export type Spot = { x: number; y: number };

/** Places she likes, in room units (where her feet go). */
export const SPOTS = {
  rug: { x: 171, y: 600 },
  bowl: { x: 128, y: 616 },
  window: { x: 116, y: 552 },
  basket: { x: 112, y: 574 },
  lamp: { x: 252, y: 566 },
  /** right up to the glass of your phone */
  close: { x: 186, y: 752 },
} as const satisfies Record<string, Spot>;

const STEP = 42;

/** Where she is in the room, and how she gets somewhere else: in little hops, like a toy moved by hand. */
export function useStroll() {
  const px = useSharedValue<number>(SPOTS.rug.x);
  const py = useSharedValue<number>(SPOTS.rug.y);
  const drive = useSharedValue<Drive>({ dir: 0, vel: 0 });
  const place = useDerivedValue<Place>(() => ({ x: px.value, y: py.value, s: scaleAt(py.value) }));
  const at = useRef<Spot>(SPOTS.rug);

  /** Start hopping there. Returns how long it takes (0 = already there). */
  const hop = useCallback(
    (to: Spot) => {
      const dx = to.x - at.current.x;
      const dist = Math.hypot(dx, (to.y - at.current.y) * 0.9);
      if (dist < 5) return 0;
      const ms = Math.max(1, Math.round(dist / STEP)) * HOP_MS;
      drive.value = { dir: Math.abs(dx) > 12 ? Math.sign(dx) : 0, vel: 0 };
      px.value = withTiming(to.x, { duration: ms, easing: Easing.linear });
      py.value = withTiming(to.y, { duration: ms, easing: Easing.linear });
      at.current = to;
      return ms;
    },
    [px, py, drive],
  );
  /** One big jump. */
  const leap = useCallback(
    (to: Spot) => {
      px.value = withTiming(to.x, { duration: JUMP_MS, easing: Easing.linear });
      py.value = withTiming(to.y, { duration: JUMP_MS, easing: Easing.linear });
      at.current = to;
      return JUMP_MS;
    },
    [px, py],
  );
  /** Stay right here, wherever that is. */
  const stay = useCallback(() => {
    cancelAnimation(px);
    cancelAnimation(py);
    drive.value = { dir: 0, vel: 0 };
    at.current = { x: px.value, y: py.value };
  }, [px, py, drive]);
  const arrive = useCallback(() => {
    drive.value = { dir: 0, vel: 0 };
  }, [drive]);

  return useMemo(() => ({ px, py, drive, place, at, hop, leap, stay, arrive }), [px, py, drive, place, hop, leap, stay, arrive]);
}
export type Stroll = ReturnType<typeof useStroll>;
