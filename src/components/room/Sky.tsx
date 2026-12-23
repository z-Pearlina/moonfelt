import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

import { ART } from '@/art';
import { Strands } from '@/components/felt/Felt';

import type { Weather } from '@/lib/weather';

import { type Light, rgb, skyBody } from './lighting';
import type { Tilt } from './tilt';

const STARS = [
  [0.2, 0.2, 17, 0], [0.42, 0.33, 12, 900], [0.62, 0.15, 15, 500], [0.82, 0.32, 13, 1400], [0.3, 0.48, 10, 1900], [0.72, 0.46, 10, 300],
] as const;

/** The view from the hoop window: a felt theatre where sun, moon, stars and clouds hang on threads. */
export const Sky = memo(function Sky({ size, light, hour, tilt, active, weather = 'clear' }: { size: number; light: Light; hour: number; tilt: SharedValue<Tilt>; active: boolean; weather?: Weather }) {
  const k = size / 160;
  const body = skyBody(hour);
  // the clouds start away from the sun or moon, and drift below a high sun and above a low one, so it is always in sight
  const [starts] = useState(() => {
    const at = (centre: number, w: number) => (centre * 160 + w / 2) / (160 + w * 1.6);
    return body.x < 0.5 ? [at(0.84, 85), at(-0.12, 106)] : [at(0.16, 85), at(1.12, 106)];
  });
  const far = useAnimatedStyle(() => ({ transform: [{ translateX: tilt.value.x * -5 * k }, { translateY: tilt.value.y * 3 * k }] }));
  const near = useAnimatedStyle(() => ({ transform: [{ translateX: tilt.value.x * -9 * k }, { translateY: tilt.value.y * 4 * k }] }));
  const bs = (body.kind === 'sun' ? 66 : 58) * k;
  const bx = body.x * size;
  const by = (30 + body.y * 58) * k;
  // wet days are a little greyer
  const dull = weather === 'rain' ? 0.4 : weather === 'cloudy' || weather === 'snow' ? 0.22 : 0;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: rgb(light.skyLow) }}>
      <LinearGradient colors={[rgb(light.skyTop), rgb(light.skyLow)]} locations={[0.05, 0.85]} style={StyleSheet.absoluteFill} />
      <Strands w={size} h={size} opacity={0.9} shift={40} />
      <Animated.View style={[StyleSheet.absoluteFill, far]}>
        {light.night > 0.15
          ? STARS.map(([x, y, s, d]) => <Star key={x} x={x * size} y={y * size} size={s * k} delay={d} level={Math.min(1, (light.night - 0.15) * 1.5)} active={active} />)
          : null}
        <View style={{ position: 'absolute', left: bx - 0.5, top: -20 * k, width: 1, height: by + 20 * k, backgroundColor: 'rgba(255,250,235,0.55)' }} />
        <Image source={body.kind === 'sun' ? ART.sun : ART.moon} style={{ position: 'absolute', width: bs, height: bs, left: bx - bs / 2, top: by - bs * 0.32 }} contentFit="contain" />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, near]}>
        <Cloud art="cloud1" y={(78 - body.y * 44) * k} w={85 * k} span={size} from={starts[0]} ms={64_000} night={light.night} active={active} />
        <Cloud art="cloud0" y={(88 - body.y * 38) * k} w={106 * k} span={size} from={starts[1]} ms={88_000} night={light.night} active={active} />
        {dull ? <Cloud art="cloud1" y={(100 - body.y * 78) * k} w={112 * k} span={size} from={0.42} ms={120_000} night={light.night} active={active} /> : null}
        <Image source={ART.hills} style={{ position: 'absolute', width: 190 * k, height: 95 * k, left: -15 * k, bottom: -12 * k }} contentFit="fill" />
        <Image source={ART.hills_n} style={{ position: 'absolute', width: 190 * k, height: 95 * k, left: -15 * k, bottom: -12 * k, opacity: Math.min(1, light.night * 1.15) }} contentFit="fill" />
      </Animated.View>
      {dull ? <View style={[StyleSheet.absoluteFill, { backgroundColor: light.night > 0.5 ? '#1B2140' : '#8C99AD', opacity: dull * 0.5 }]} /> : null}
      {weather === 'rain' || weather === 'snow' || weather === 'breeze' ? <Falling kind={weather} size={size} k={k} active={active} /> : null}
      {/* the hoop throws a soft shadow on the view */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, boxShadow: `inset 0px ${7 * k}px ${12 * k}px rgba(52,28,18,0.36), inset 0px 0px ${5 * k}px rgba(52,28,18,0.30)` }]} />
    </View>
  );
});

function Star({ x, y, size, delay, level, active }: { x: number; y: number; size: number; delay: number; level: number; active: boolean }) {
  const v = useSharedValue(0.55);
  useEffect(() => {
    if (active) v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1500 + delay * 0.4, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(v);
  }, [active, delay, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value * level, transform: [{ scale: 0.86 + v.value * 0.16 }] }));
  return (
    <>
      <View style={{ position: 'absolute', left: x - 0.5, top: -4, width: 0.8, height: y, backgroundColor: 'rgba(255,250,235,0.30)', opacity: level }} />
      <Animated.View style={[{ position: 'absolute', left: x - size / 2, top: y - size / 2 }, style]}>
        <Image source={ART.star} style={{ width: size, height: size }} contentFit="contain" />
      </Animated.View>
    </>
  );
}

function Cloud({ art, y, w, span, from, ms, night, active }: { art: 'cloud0' | 'cloud1'; y: number; w: number; span: number; from: number; ms: number; night: number; active: boolean }) {
  const p = useSharedValue(from);
  useEffect(() => {
    if (!active) return;
    p.value = withTiming(1, { duration: ms * (1 - from), easing: Easing.linear }, (done) => {
      if (!done) return;
      p.value = 0;
      p.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
    });
    return () => cancelAnimation(p);
  }, [active, from, ms, p]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -w + p.value * (span + w * 1.6) }, { translateY: Math.sin(p.value * 40) * 1.2 }] }));
  const h = w;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: y - h / 2 }, style]}>
      <View style={{ position: 'absolute', left: w * 0.36, top: -y, width: 1, height: y + h * 0.36, backgroundColor: 'rgba(255,255,255,0.45)' }} />
      <View style={{ position: 'absolute', left: w * 0.66, top: -y, width: 1, height: y + h * 0.4, backgroundColor: 'rgba(255,255,255,0.45)' }} />
      <Image source={ART[art]} style={{ width: w, height: h, opacity: 1 - night * 0.2 }} contentFit="contain" />
      <Image source={ART[`${art}_n`]} style={{ position: 'absolute', width: w, height: h, opacity: night }} contentFit="contain" />
    </Animated.View>
  );
}

const FALL = Array.from({ length: 14 }, (_, i) => ({ x: (i * 0.618) % 1, d: (i * 0.377) % 1, s: 0.7 + ((i * 0.29) % 1) * 0.6 }));

/** Rain made of thread, snow made of tiny pompoms, and leaves when it's windy. */
function Falling({ kind, size, k, active }: { kind: 'rain' | 'snow' | 'breeze'; size: number; k: number; active: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (active) t.value = withRepeat(withTiming(1, { duration: kind === 'rain' ? 1500 : 9000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [active, kind, t]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {(kind === 'breeze' ? FALL.slice(0, 4) : FALL).map((f, i) => (
        <Drop key={i} f={f} kind={kind} size={size} k={k} t={t} />
      ))}
    </View>
  );
}

function Drop({ f, kind, size, k, t }: { f: (typeof FALL)[number]; kind: 'rain' | 'snow' | 'breeze'; size: number; k: number; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const p = (t.value * (kind === 'rain' ? 1 : f.s > 1 ? 2 : 1) + f.d) % 1;
    if (kind === 'rain') return { transform: [{ translateX: f.x * size * 1.1 - p * 14 * k }, { translateY: (p * 1.2 - 0.1) * size }, { rotate: '6deg' }] };
    if (kind === 'snow') return { transform: [{ translateX: f.x * size + Math.sin(p * 11 + f.d * 6) * 9 * k }, { translateY: (p * 1.15 - 0.08) * size }] };
    return { transform: [{ translateX: (p * 1.5 - 0.25) * size }, { translateY: (0.25 + f.x * 0.5) * size + Math.sin(p * 14 + f.d * 6) * 13 * k }, { rotate: `${p * 900}deg` }] };
  });
  const base = { position: 'absolute', left: 0, top: 0 } as const;
  if (kind === 'rain') return <Animated.View style={[base, { width: 1.6 * k, height: 11 * k * f.s, borderRadius: 1, backgroundColor: 'rgba(205,228,244,0.85)' }, style]} />;
  if (kind === 'snow') return <Animated.View style={[base, { width: 5.4 * k * f.s, height: 5.4 * k * f.s, borderRadius: 4 * k, backgroundColor: '#FFFFFF', boxShadow: 'inset 0px -1px 1px rgba(120,140,180,0.35)' }, style]} />;
  return (
    <Animated.View style={[base, style]}>
      <Image source={ART.t_leaf} style={{ width: 17 * k * f.s, height: 17 * k * f.s }} contentFit="contain" />
    </Animated.View>
  );
}
