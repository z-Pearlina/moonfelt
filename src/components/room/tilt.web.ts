import { useEffect } from 'react';
import { type SharedValue, useSharedValue, withTiming } from 'react-native-reanimated';

export type Tilt = { x: number; y: number };

/** On the web the mouse tilts the little room. */
export function useTilt(active: boolean): SharedValue<Tilt> {
  const out = useSharedValue<Tilt>({ x: 0, y: 0 });
  useEffect(() => {
    if (!active) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      out.value = withTiming({ x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 }, { duration: 380 });
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, [active, out]);
  return out;
}
