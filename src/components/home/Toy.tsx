import { Image } from 'expo-image';
import React, { useCallback, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ART } from '@/art';
import type { Look } from '@/components/cat/CatView';
import type { Stage } from '@/components/room/stage';

export const SHADOW = require('@/assets/felt/ui/shadow.webp');

const SIZE = 50;
export const GROUND = 652;
const LEFT = 34;
const RIGHT = 356;

type Ball = { x: number; y: number; vx: number; vy: number; rot: number; held: number; moving: number };

/** Her ball of yarn, in room units. */
export function useToy(look: SharedValue<Look>) {
  const ball = useSharedValue<Ball>({ x: 322, y: 0, vx: 0, vy: 0, rot: 0, held: 0, moving: 0 });
  /** throw it across the rug in front of her; returns roughly where it will stop */
  const fling = useCallback(() => {
    const b = ball.value;
    const dir = b.x > 195 ? -1 : 1;
    ball.value = { ...b, vx: dir * 300, vy: -430, held: 0, moving: 1 };
  }, [ball]);
  const kick = useCallback(
    (dir = 0) => {
      const b = ball.value;
      const d = dir || (b.x > 195 ? 1 : -1);
      ball.value = { ...b, vx: d * 260, vy: -260, held: 0, moving: 1 };
    },
    [ball],
  );
  return { ball, look, fling, kick };
}

/** A ball of yarn to throw. The kitten follows it, wiggles, and pounces. */
export function Toy({ stage, toy, night, active, onThrow }: { stage: Stage; toy: ReturnType<typeof useToy>; night: number; active: boolean; onThrow: () => void }) {
  const { k } = stage;
  const left = stage.sx(0);
  const { ball, look } = toy;

  const frame = useFrameCallback((info) => {
    'worklet';
    const b = ball.value;
    if (!b.moving && !b.held) {
      if (look.value.on === 1) look.value = { on: 0, x: 0, y: 0 };
      return;
    }
    const dt = Math.min(0.034, (info.timeSincePreviousFrame ?? 16) / 1000);
    let { x, y, vx, vy, rot } = b;
    let moving = 1;
    if (!b.held) {
      vy += 1500 * dt;
      x += vx * dt;
      y += vy * dt;
      if (y > 0) {
        y = 0;
        if (vy > 120) vy *= -0.5;
        else vy = 0;
        vx *= 1 - 1.1 * dt;
      }
      if (x < LEFT) {
        x = LEFT;
        vx = Math.abs(vx) * 0.62;
      }
      if (x > RIGHT) {
        x = RIGHT;
        vx = -Math.abs(vx) * 0.62;
      }
      if (Math.abs(vx) < 7 && vy === 0 && y === 0) {
        vx = 0;
        moving = 0;
      }
    }
    rot += (vx * dt * 180) / (Math.PI * (SIZE / 2.3));
    ball.value = { x, y, vx, vy, rot, held: b.held, moving };
    // 1 = the yarn has her attention; other visitors use 2 and are never interrupted
    if (look.value.on < 2) look.value = { on: 1, x, y: GROUND - 24 + y };
  }, false);
  useEffect(() => {
    frame.setActive(active);
    return () => frame.setActive(false);
  }, [active, frame]);

  const pan = usePanGesture({
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => {
      'worklet';
      ball.value = { ...ball.value, held: 1, vx: 0, vy: 0, moving: 1 };
    },
    onUpdate: (e) => {
      'worklet';
      const b = ball.value;
      const x = Math.max(LEFT, Math.min(RIGHT, b.x + e.changeX / k));
      const y = Math.max(-300, Math.min(6, b.y + e.changeY / k));
      ball.value = { ...b, x, y, vx: e.velocityX / k, vy: e.velocityY / k, rot: b.rot + (e.changeX / k) * 2.4 };
    },
    onFinalize: () => {
      'worklet';
      const b = ball.value;
      if (!b.held) return;
      const c = (v: number, m: number) => Math.max(-m, Math.min(m, v));
      const speed = Math.abs(b.vx) + Math.abs(b.vy);
      ball.value = { ...b, held: 0, vx: speed < 40 ? 90 : c(b.vx, 620), vy: speed < 40 ? -220 : c(b.vy, 720), moving: 1 };
      if (speed > 260 || speed < 40) scheduleOnRN(onThrow);
    },
  });

  const px = SIZE * k;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: left + ball.value.x * k - px / 2 }, { translateY: stage.top + (GROUND + ball.value.y) * k - px }] }));
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${ball.value.rot}deg` }] }));
  const shade = useAnimatedStyle(() => {
    const lift = Math.min(1, -ball.value.y / 160);
    return { opacity: (0.55 - lift * 0.4) * (1 + night * 0.3), transform: [{ translateX: left + ball.value.x * k - px * 0.62 }, { translateY: stage.top + (GROUND - 9) * k }, { scale: 1 - lift * 0.35 }] };
  });
  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.abs, shade]}>
        <Image source={SHADOW} style={{ width: px * 1.24, height: px * 0.36 }} contentFit="fill" />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View accessible accessibilityRole="button" accessibilityLabel="Ball of yarn. Throw it to play" hitSlop={10} style={[styles.abs, { width: px, height: px }, style]}>
          <Animated.View style={spin}>
            <Image source={ART.ball} style={{ width: px, height: px }} contentFit="contain" />
            <Image source={ART.ball_n} style={{ position: 'absolute', width: px, height: px, opacity: night }} contentFit="contain" />
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </>
  );
}

/** Food bowl by the rug: it really empties as she gets hungry. */
export function Bowl({ stage, food, night }: { stage: Stage; food: number; night: number }) {
  const { k } = stage;
  const n = food < 25 ? 0 : food < 62 ? 1 : 2;
  const w = 88 * k;
  const x = stage.sx(58);
  const y = stage.sy(648);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible accessibilityLabel={['Food bowl, empty', 'Food bowl, half full', 'Food bowl, full'][n]}>
      <Image source={SHADOW} style={{ position: 'absolute', width: w * 0.98, height: w * 0.26, left: x - w * 0.49, top: y - w * 0.17, opacity: 0.6 + night * 0.15 }} contentFit="fill" />
      {/* all three are always there, so refilling never flickers */}
      {([0, 1, 2] as const).map((i) => (
        <React.Fragment key={i}>
          <Image source={ART[`bowl${i}`]} style={{ position: 'absolute', width: w, height: w, left: x - w / 2, top: y - w * 0.735, opacity: i === n ? 1 : 0 }} contentFit="contain" />
          <Image source={ART[`bowl${i}_n`]} style={{ position: 'absolute', width: w, height: w, left: x - w / 2, top: y - w * 0.735, opacity: i === n ? night : 0 }} contentFit="contain" />
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ abs: { position: 'absolute', left: 0, top: 0 } });
