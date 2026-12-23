import { Image } from 'expo-image';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ART, type ArtName } from '@/art';

export type ParticleKind = 'heart' | 'star' | 'crumb' | 'zed' | 'tear' | 'coin' | 'note' | 'fluff';
type Kind = ParticleKind;
type P = { id: number; kind: Kind; x: number; y: number; r: number; q: number };

const LIFE: Record<Kind, number> = { heart: 1500, star: 1100, crumb: 900, zed: 2600, tear: 1000, coin: 900, note: 1900, fluff: 900 };
const SIZE: Record<Kind, number> = { heart: 34, star: 30, crumb: 16, zed: 30, tear: 15, coin: 28, note: 34, fluff: 13 };
const MAX = 22;

/** Little felt things that fly out of happy (or hungry, or sleepy) moments. */
export function useParticles() {
  const [list, setList] = useState<P[]>([]);
  const id = useRef(0);
  const spawn = useCallback((kind: Kind, x: number, y: number, n = 1) => {
    setList((l) => [
      ...l.slice(-(MAX - n)),
      ...Array.from({ length: n }, () => ({ id: ++id.current, kind, x, y, r: Math.random(), q: Math.random() })),
    ]);
  }, []);
  const drop = useCallback((dead: number) => setList((l) => l.filter((p) => p.id !== dead)), []);
  return { list, spawn, drop };
}

export function Particles({ list, drop, k }: { list: P[]; drop: (id: number) => void; k: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {list.map((p) => (
        <One key={p.id} p={p} drop={drop} k={k} />
      ))}
    </View>
  );
}

function One({ p, drop, k }: { p: P; drop: (id: number) => void; k: number }) {
  const t = useSharedValue(0);
  const { id, kind, r, q } = p;
  useEffect(() => {
    t.value = withTiming(1, { duration: LIFE[kind] * (0.85 + r * 0.3), easing: kind === 'tear' || kind === 'crumb' ? Easing.linear : Easing.out(Easing.quad) }, (done) => {
      if (done) scheduleOnRN(drop, id);
    });
  }, [id, kind, r, drop, t]);
  const side = (r - 0.5) * 2;
  const style = useAnimatedStyle(() => {
    const v = t.value;
    let x = 0;
    let y = 0;
    let s = 1;
    let o = 1;
    let a = side * 24;
    if (kind === 'heart') {
      x = side * 46 * v + Math.sin(v * 7 + r * 6) * 9;
      y = -(70 + q * 70) * v;
      s = v < 0.25 ? v * 4 : 1 - (v - 0.25) * 0.25;
      o = v > 0.7 ? 1 - (v - 0.7) / 0.3 : 1;
      a = side * 18 + Math.sin(v * 6) * 10;
    } else if (kind === 'star' || kind === 'coin') {
      const ang = (r * 1.3 - 1.15) * Math.PI;
      x = Math.cos(ang) * (60 + q * 60) * v;
      y = Math.sin(ang) * (50 + q * 50) * v + 90 * v * v;
      s = v < 0.2 ? v * 5 : 1 - (v - 0.2) * 0.5;
      o = v > 0.75 ? 1 - (v - 0.75) / 0.25 : 1;
      a = side * 160 * v;
    } else if (kind === 'note') {
      x = 20 + 44 * v + Math.sin(v * 8 + r * 6) * 12;
      y = -(96 + q * 40) * v;
      s = v < 0.2 ? v * 5 : 1;
      o = v > 0.7 ? 1 - (v - 0.7) / 0.3 : 1;
      a = Math.sin(v * 9 + r * 6) * 16;
    } else if (kind === 'fluff') {
      x = side * 90 * (1 - (1 - v) * (1 - v)) - 30 * v;
      y = 18 * v + side * 14 * v + 26 * v * v;
      s = 0.6 + v * 0.8;
      o = 1 - v;
    } else if (kind === 'crumb') {
      x = side * 40 * v;
      y = -26 * v + 120 * v * v;
      a = side * 260 * v;
      o = v > 0.8 ? 1 - (v - 0.8) / 0.2 : 1;
    } else if (kind === 'zed') {
      x = 34 * v + Math.sin(v * 9) * 7;
      y = -86 * v;
      s = 0.45 + v * 0.7;
      o = v < 0.15 ? v / 0.15 : v > 0.7 ? 1 - (v - 0.7) / 0.3 : 1;
      a = Math.sin(v * 8) * 12;
    } else {
      y = 64 * v * v;
      s = v < 0.2 ? 0.4 + v * 3 : 1;
      o = v > 0.85 ? 1 - (v - 0.85) / 0.15 : 0.92;
      a = 0;
    }
    return { opacity: o, transform: [{ translateX: x * k }, { translateY: y * k }, { rotate: `${a}deg` }, { scale: s }] };
  });
  const art: ArtName = kind === 'crumb' ? (['crumb0', 'crumb1', 'crumb2'] as const)[Math.floor(q * 2.99)] : kind === 'zed' ? 'zed' : kind === 'tear' ? 'tear' : kind === 'coin' ? 'coin' : kind === 'note' ? (r < 0.5 ? 'mnote0' : 'mnote1') : kind === 'fluff' ? 'crumb2' : kind;
  const size = SIZE[kind] * k * (0.8 + q * 0.4);
  return (
    <Animated.View style={[{ position: 'absolute', left: p.x - size / 2, top: p.y - size / 2 }, style]}>
      <Image source={ART[art]} style={{ width: size, height: size }} contentFit="contain" />
    </Animated.View>
  );
}
