import { useEffect } from 'react';
import { SensorType, type SharedValue, useAnimatedReaction, useAnimatedSensor, useSharedValue } from 'react-native-reanimated';

export type Tilt = { x: number; y: number };

/** Gentle -1..1 tilt of the phone, always re-centred on how you're holding it. */
export function useTilt(active: boolean): SharedValue<Tilt> {
  const out = useSharedValue<Tilt>({ x: 0, y: 0 });
  const base = useSharedValue({ x: 0, y: 0, set: false });
  const on = useSharedValue(active);
  useEffect(() => {
    on.value = active;
  }, [active, on]);
  const { sensor } = useAnimatedSensor(SensorType.GRAVITY, { interval: 33 });
  useAnimatedReaction(
    () => sensor.value,
    (g) => {
      if (!on.value || !g) return;
      const b = base.value;
      if (!b.set) base.value = { x: g.x, y: g.y, set: true };
      else base.value = { x: b.x + (g.x - b.x) * 0.012, y: b.y + (g.y - b.y) * 0.012, set: true };
      const clamp = (v: number) => (v < -1 ? -1 : v > 1 ? 1 : v);
      const tx = clamp((g.x - base.value.x) / 3.2);
      const ty = clamp((g.y - base.value.y) / 3.2);
      const o = out.value;
      if (Math.abs(tx - o.x) + Math.abs(ty - o.y) < 0.004) return;
      out.value = { x: o.x + (tx - o.x) * 0.16, y: o.y + (ty - o.y) * 0.16 };
    },
  );
  return out;
}
