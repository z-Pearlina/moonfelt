import { Image } from 'expo-image';
import React, { memo, useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { ART } from '@/art';
import { ShaderView } from '@/components/gl/ShaderView';
import type { ShaderLayer, UniformSet } from '@/components/gl/types';
import type { RoomTheme } from '@/lib/types';
import type { Weather } from '@/lib/weather';

import bulbs from './bulbs.json';
import type { Light } from './lighting';
import { ROOM } from './shader';
import { Sky } from './Sky';
import type { Stage } from './stage';
import type { Tilt } from './tilt';

export const ROOM_TEXTURES = [
  require('@/assets/felt/room/base.webp'),
  require('@/assets/felt/room/light1.webp'),
  require('@/assets/felt/room/light2.webp'),
] as const;

/** How each wallpaper changes the peach wall and the sage quilting (linear-light multipliers). */
const PAPER: Record<RoomTheme, { wall: number[]; panel: number[] }> = {
  peach: { wall: [1, 1, 1], panel: [1, 1, 1] },
  mint: { wall: [0.62, 1.04, 1.12], panel: [1.62, 0.86, 0.86] },
  lavender: { wall: [0.78, 0.86, 1.62], panel: [0.98, 0.72, 1.62] },
  sky: { wall: [0.6, 0.98, 1.72], panel: [1.7, 1.12, 0.92] },
};

type Props = {
  stage: Stage;
  light: Light;
  hour: number;
  theme: RoomTheme;
  tilt: SharedValue<Tilt>;
  active?: boolean;
  onLamp?: () => void;
  onBulbs?: () => void;
  onWindow?: () => void;
  weather?: Weather;
};

/** The sewing-box room, relit for this very minute, with the sky behind its hoop window. */
export const Room = memo(function Room({ stage, light, hour, theme, tilt, active = true, onLamp, onBulbs, onWindow, weather }: Props) {
  const { k } = stage;
  const w = 430 * k;
  const h = 930 * k;
  const target = useMemo<UniformSet>(
    () => ({ uAmb: light.amb, uSun: light.sun, uGold: light.gold, uLamp: light.lamp, uBulb: light.bulbs, uWall: PAPER[theme].wall, uPanel: PAPER[theme].panel }),
    [light, theme],
  );
  const from = useSharedValue(target);
  const to = useSharedValue(target);
  const p = useSharedValue(1);
  useEffect(() => {
    // start from whatever is on screen right now, so quick changes never jump
    const now: UniformSet = {};
    for (const key of Object.keys(target)) now[key] = to.value[key].map((v, i) => from.value[key][i] + (v - from.value[key][i]) * p.value);
    from.value = now;
    to.value = target;
    p.value = 0;
    p.value = withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) });
  }, [target, from, to, p]);
  const uniforms = useDerivedValue<UniformSet>(() => {
    const out: UniformSet = {};
    const a = from.value;
    const b = to.value;
    for (const key in b) out[key] = b[key].map((v, i) => a[key][i] + (v - a[key][i]) * p.value);
    return out;
  });
  const on = useSharedValue(1);
  const layers = useMemo<ShaderLayer[]>(() => [{ images: ROOM_TEXTURES, uniforms, on }], [uniforms, on]);

  const move = useAnimatedStyle(() => ({ transform: [{ translateX: tilt.value.x * -7 * k }, { translateY: tilt.value.y * 3 * k }] }));
  const glow = Math.min(1, (light.bulbs[0] ?? 0) * 1.1);
  const lampGlow = Math.min(1, (light.lamp[0] ?? 0) * 0.9);

  return (
    <Animated.View style={[{ position: 'absolute', left: stage.sx(-20), top: stage.top - 56 * k, width: w, height: h }, move]}>
      <View style={{ position: 'absolute', left: (138 - 81) * k, top: (278 - 81) * k }}>
        <Sky size={162 * k} light={light} hour={hour} tilt={tilt} active={active} weather={weather} />
      </View>
      <ShaderView def={ROOM} layers={layers} width={w} height={h} />
      {glow > 0.02 ? <Bulbs k={k} level={glow} active={active} /> : null}
      {lampGlow > 0.02 ? <Image source={GLOW} style={{ position: 'absolute', width: 250 * k, height: 250 * k, left: (371 - 125) * k, top: (460 - 125) * k, opacity: lampGlow * 0.55 }} contentFit="fill" /> : null}
      <Clock k={k} hour={hour} night={light.night} />
      {onWindow ? <Pressable accessibilityRole="button" accessibilityLabel="Window" onPress={onWindow} style={{ position: 'absolute', left: 58 * k, top: 198 * k, width: 160 * k, height: 160 * k, borderRadius: 80 * k }} /> : null}
      {onLamp ? <Pressable accessibilityRole="button" accessibilityLabel="Lamp" onPress={onLamp} style={{ position: 'absolute', left: 332 * k, top: 420 * k, width: 78 * k, height: 88 * k }} /> : null}
      {onBulbs ? <Pressable accessibilityRole="button" accessibilityLabel="String lights" onPress={onBulbs} style={{ position: 'absolute', left: 214 * k, top: 146 * k, width: 126 * k, height: 48 * k }} /> : null}
    </Animated.View>
  );
});

const GLOW = require('@/assets/felt/ui/glow.webp');

// where the felt bulbs hang in the 430 x 930 room
const BULBS = bulbs as unknown as readonly (readonly [number, number])[];

function Bulbs({ k, level, active }: { k: number; level: number; active: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (active) t.value = withRepeat(withTiming(1, { duration: 5200, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [active, t]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {BULBS.map(([x, y], i) => (
        <Halo key={i} x={x * k} y={y * k} size={74 * k} phase={(i * 0.37) % 1} t={t} level={level} />
      ))}
    </View>
  );
}

function Halo({ x, y, size, phase, t, level }: { x: number; y: number; size: number; phase: number; t: SharedValue<number>; level: number }) {
  const style = useAnimatedStyle(() => ({ opacity: level * (0.62 + 0.2 * Math.sin((t.value + phase) * 6.283)) }));
  return (
    <Animated.View style={[{ position: 'absolute', left: x - size / 2, top: y - size / 2 }, style]}>
      <Image source={GLOW} style={{ width: size, height: size }} contentFit="fill" />
    </Animated.View>
  );
}

/** Real time on the wall, told by two sewing pins. */
function Clock({ k, hour, night }: { k: number; hour: number; night: number }) {
  const m = (hour % 1) * 360;
  const h = (hour % 12) * 30;
  const pin = (art: 'pin_h' | 'pin_m', size: number, angle: number, lit = false) => (
    <Image
      source={ART[art]}
      contentFit="contain"
      tintColor={lit ? '#F3D3A4' : undefined}
      style={{
        position: 'absolute',
        width: size * k,
        height: size * k,
        left: (278 - size / 2) * k,
        top: (256 - size * 0.78) * k,
        opacity: lit ? night * 0.9 : 1,
        transformOrigin: ['50%', '78%', 0],
        transform: [{ rotate: `${angle}deg` }],
      }}
    />
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible accessibilityLabel="Wall clock">
      {pin('pin_h', 45, h)}
      {pin('pin_m', 46, m)}
      {/* lamplight catches the pins after dark */}
      {night > 0.05 ? pin('pin_h', 45, h, true) : null}
      {night > 0.05 ? pin('pin_m', 46, m, true) : null}
    </View>
  );
}
