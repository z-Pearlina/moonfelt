import { Image } from 'expo-image';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useFrameCallback, useSharedValue, withTiming } from 'react-native-reanimated';

import { ART } from '@/art';
import type { Look } from '@/components/cat/CatView';
import type { Stage } from '@/components/room/stage';

const GLOW = require('@/assets/felt/ui/glow.webp');

/** A butterfly by day, a firefly by night. It comes in through the window and she can't look away. */
export function useVisitor(look: SharedValue<Look>) {
  const x = useSharedValue(118);
  const y = useSharedValue(222);
  const shown = useSharedValue(0);
  const flap = useSharedValue(1);
  const enter = useCallback(() => {
    cancelAnimation(x);
    cancelAnimation(y);
    x.value = 118;
    y.value = 226;
    flap.value = 1;
    shown.value = withTiming(1, { duration: 300 });
  }, [x, y, shown, flap]);
  const flyTo = useCallback(
    (tx: number, ty: number, ms: number) => {
      flap.value = 1;
      x.value = withTiming(tx, { duration: ms, easing: Easing.inOut(Easing.sin) });
      y.value = withTiming(ty, { duration: ms, easing: Easing.inOut(Easing.quad) });
    },
    [x, y, flap],
  );
  /** folds its wings and sits still */
  const rest = useCallback(() => {
    flap.value = 0;
  }, [flap]);
  const leave = useCallback(() => {
    shown.value = withTiming(0, { duration: 350 }, () => {
      look.value = { on: 0, x: 0, y: 0 };
    });
  }, [shown, look]);
  return useMemo(() => ({ x, y, shown, flap, look, enter, flyTo, rest, leave }), [x, y, shown, flap, look, enter, flyTo, rest, leave]);
}

export function Visitor({ v, stage, night, active }: { v: ReturnType<typeof useVisitor>; stage: Stage; night: number; active: boolean }) {
  const { k } = stage;
  const left = stage.sx(0);
  const t = useSharedValue(0);
  useFrameCallback((info) => {
    'worklet';
    if (v.shown.value <= 0) return;
    t.value += Math.min(50, info.timeSincePreviousFrame ?? 16) / 1000;
    v.look.value = { on: 2, x: v.x.value, y: v.y.value };
  }, active);
  const at = useAnimatedStyle(() => {
    const f = v.flap.value;
    return {
      opacity: v.shown.value,
      transform: [
        { translateX: left + (v.x.value + Math.sin(t.value * 3.1) * 9 * f) * k },
        { translateY: stage.top + (v.y.value + Math.sin(t.value * 7.3) * 7 * f) * k },
        { rotate: `${Math.sin(t.value * 2.3) * 12 * f}deg` },
      ],
    };
  });
  const right = useAnimatedStyle(() => ({ transform: [{ scaleX: v.flap.value ? 0.28 + 0.72 * Math.abs(Math.sin(t.value * 13)) : 0.42 + 0.12 * Math.sin(t.value * 2.4) }] }));
  const other = useAnimatedStyle(() => ({ transform: [{ scaleX: -(v.flap.value ? 0.28 + 0.72 * Math.abs(Math.sin(t.value * 13)) : 0.42 + 0.12 * Math.sin(t.value * 2.4)) }] }));
  const s = 44 * k;
  return (
    <Animated.View pointerEvents="none" style={[styles.at, at]}>
      {night > 0.5 ? (
        <>
          <Image source={GLOW} style={{ position: 'absolute', width: s * 2.4, height: s * 2.4, left: -s * 1.2, top: -s * 1.2 }} contentFit="fill" />
          <Image source={GLOW} style={{ position: 'absolute', width: s * 0.9, height: s * 0.9, left: -s * 0.45, top: -s * 0.45 }} contentFit="fill" />
          <Image source={ART.star} style={{ position: 'absolute', width: s * 0.44, height: s * 0.44, left: -s * 0.22, top: -s * 0.22 }} contentFit="contain" />
        </>
      ) : (
        <View style={{ position: 'absolute', left: -s / 2, top: -s / 2, width: s, height: s }}>
          {[right, other].map((wing, i) => (
            <Animated.View key={i} style={[StyleSheet.absoluteFill, wing]}>
              <Image source={ART.wing} style={{ width: s, height: s }} contentFit="contain" />
            </Animated.View>
          ))}
          <Image source={ART.bbody} style={{ position: 'absolute', width: s, height: s }} contentFit="contain" />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ at: { position: 'absolute', left: 0, top: 0 } });
