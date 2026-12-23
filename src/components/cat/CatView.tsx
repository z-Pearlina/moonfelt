import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { makeMutable, type SharedValue, useAnimatedStyle, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ART } from '@/art';
import { ShaderView } from '@/components/gl/ShaderView';
import type { ShaderDef, ShaderLayer, UniformSet } from '@/components/gl/types';
import { SCARVES } from '@/lib/game';
import type { Scarf } from '@/lib/types';

import { type CatEnv, type CatMood, type CatState, fadeOf, headPoint, initialCat, LAYERS, settleLight, stepCat, uniformsFor } from './director';
import { CAT_BODY, CAT_UNIFORMS, FRAME } from './shader';
import { POSE_TEXTURES } from './textures';

const CAT: ShaderDef = { id: 'cat', space: [FRAME, FRAME], uniforms: CAT_UNIFORMS, body: CAT_BODY };

export type Touch = { down: number; fx: number; fy: number; vx: number; vy: number };
/** Something worth looking at: in room coordinates when `place` is given, otherwise in her own frame. */
export type Look = { on: number; x: number; y: number };
/** Where her feet are in the room, and how big that makes her. */
export type Place = { x: number; y: number; s: number };
/** Direction of travel (-1, 0, 1) and vertical speed (1 up .. -1 down). */
export type Drive = { dir: number; vel: number };
/** What she does; a new key starts the same move again. */
export type Cue = { mood: CatMood; key: number };
/** Where a finger landed. */
export type Zone = 'nose' | 'head' | 'belly' | 'paw' | 'tail';

type Props = {
  /** side of the square stage in points (the cat fills about 80% of it) */
  size: number;
  mood?: CatMood;
  moodKey?: number;
  /** for games: directs her from the UI thread, without a re-render (replaces `mood`) */
  cue?: SharedValue<Cue>;
  scarf: Scarf;
  light?: { amb: number[]; lamp: number[]; glow: number };
  sick?: boolean;
  bandage?: boolean;
  /** a soft shadow under her: on plain cloth, or the longer one on her rug */
  ground?: boolean | 'rug';
  /** stop all motion when the screen isn't visible */
  active?: boolean;
  look?: SharedValue<Look>;
  place?: SharedValue<Place>;
  drive?: SharedValue<Drive>;
  onStrokeStart?: (zone: Zone) => void;
  /** `tap` = a short touch that didn't move */
  onStrokeEnd?: (ms: number, zone: Zone, tap: boolean) => void;
  night?: number;
};

const SHADOW = require('@/assets/felt/ui/shadow.webp');
const NEUTRAL = { amb: [1, 1, 1], lamp: [0, 0, 0], glow: 0 };
const NOWHERE: Look = { on: 0, x: 0, y: 0 };
const STILL: Drive = { dir: 0, vel: 0 };
/** One room unit is this many frame units, at the spot where she usually sits. */
const ROOM_UNIT = FRAME / 336;

const tint = (scarf: Scarf): number[] => {
  const s = SCARVES.find((x) => x.id === scarf);
  if (!s || s.id === 'mint') return [1, 1, 1, 0]; // sage is how she was knitted
  return [...[1, 3, 5].map((i) => parseInt(s.color.slice(i, i + 2), 16) / 255), 1];
};

function zoneAt(fx: number, fy: number): Zone | null {
  'worklet';
  if (Math.hypot(fx - 573, fy - 590) < 58) return 'nose';
  if (((fx - 552) / 360) ** 2 + ((fy - 530) / 345) ** 2 < 1 && fy < 790) return 'head';
  if (((fx - 1000) / 215) ** 2 + ((fy - 890) / 225) ** 2 < 1 && fx > 820) return 'tail';
  if (fy > 1070 && fy < 1240 && fx > 330 && fx < 800) return 'paw';
  if (((fx - 565) / 290) ** 2 + ((fy - 960) / 290) ** 2 < 1) return 'belly';
  return null;
}

/** The kitten. Draws her with the wool shader and lets fingers stroke her. */
export function CatView({ size, mood = 'idle', moodKey = 0, cue: directed, scarf, light = NEUTRAL, sick, bandage, ground, active = true, look, place, drive, onStrokeStart, onStrokeEnd, night = 0 }: Props) {
  const state = useSharedValue<CatState>(useMemo(() => initialCat(mood), []) as CatState); // eslint-disable-line react-hooks/exhaustive-deps
  const own = useSharedValue<Cue>({ mood, key: moodKey });
  const cue = directed ?? own;
  const touch = useSharedValue<Touch>({ down: 0, fx: 552, fy: 480, vx: 0, vy: 0 });
  const nowhere = useSharedValue<Look>(NOWHERE);
  const still = useSharedValue<Drive>(STILL);
  const looking = look ?? nowhere;
  const driving = drive ?? still;
  const env = useSharedValue<CatEnv>({ tint: tint(scarf), amb: light.amb, lamp: light.lamp, glow: light.glow, sick: sick ? 1 : 0 });
  const body = useSharedValue({ y: 0, rot: 0, flip: 1 });
  const wait = useSharedValue(0);
  const head = useSharedValue({ x: 560, y: 380, a: 0 });
  const seated = useSharedValue(1);

  const [layers] = useState<ShaderLayer[]>(() => LAYERS.map((p) => ({ images: POSE_TEXTURES[p], uniforms: makeMutable<UniformSet>({}), on: makeMutable(0) })));

  useEffect(() => {
    own.value = { mood, key: moodKey };
  }, [mood, moodKey, own]);

  const [a0, a1, a2] = light.amb;
  const [l0, l1, l2] = light.lamp;
  const { glow } = light;
  useEffect(() => {
    env.value = { tint: tint(scarf), amb: [a0, a1, a2], lamp: [l0, l1, l2], glow, sick: sick ? 1 : 0 };
  }, [scarf, a0, a1, a2, l0, l1, l2, glow, sick, env]);

  const frame = useFrameCallback((info) => {
    'worklet';
    const t = touch.value;
    const c = cue.value;
    // calm moments run at 30 fps to be kind to the battery
    const calm = t.down === 0 && (c.mood === 'idle' || c.mood === 'sleep' || c.mood === 'sad' || c.mood === 'sick' || c.mood === 'droop' || c.mood === 'loaf');
    wait.value += info.timeSincePreviousFrame ?? 16.7;
    const s = state.value;
    if (calm && s.swap >= 1 && wait.value < 30) return;
    const l = looking.value;
    let lx = l.x;
    let ly = l.y;
    if (place) {
      const p = place.value;
      lx = 560 + ((l.x - p.x) * ROOM_UNIT) / p.s;
      ly = 1190 + ((l.y - p.y) * ROOM_UNIT) / p.s;
    }
    if (s.flip < 0) lx = 1120 - lx;
    const d = driving.value;
    const input = { mood: c.mood, key: c.key, down: t.down, fx: t.fx, fy: t.fy, vx: t.vx, vy: t.vy, look: l.on, lx, ly, dir: d.dir, vel: d.vel };
    const e = env.value;
    stepCat(s, input, wait.value);
    settleLight(s, e, wait.value);
    wait.value = 0;
    // the finger's speed fades if it rests in one place
    if (t.down) {
      t.vx *= 0.86;
      t.vy *= 0.86;
    }
    for (let i = 0; i < LAYERS.length; i++) {
      const f = fadeOf(LAYERS[i], s);
      const layer = layers[i];
      if (f > 0.004) {
        layer.uniforms.value = uniformsFor(LAYERS[i], s, input, e, f);
        layer.on.value = 1;
      } else if (layer.on.value !== 0) layer.on.value = 0;
    }
    body.value = { y: s.y, rot: s.rot, flip: s.flip };
    seated.value = s.pose === 1 ? 1 : 0;
    head.value = s.pose === 6 ? headPoint(6, s, 545, 372) : headPoint(1, s, 636, 446);
  }, false);

  useEffect(() => {
    frame.setActive(active);
    return () => frame.setActive(false);
  }, [active, frame]);

  // ------------------------------------------------------------ touch
  const started = useRef(0);
  const zone = useRef<Zone>('head');
  const begin = (z: Zone) => {
    started.current = Date.now();
    zone.current = z;
    onStrokeStart?.(z);
  };
  const end = (unmoved: boolean) => {
    const ms = Date.now() - started.current;
    onStrokeEnd?.(ms, zone.current, unmoved && ms < 260);
  };
  const k = FRAME / size;
  const moved = useSharedValue(0);
  const pan = usePanGesture({
    enabled: !!onStrokeStart,
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: (e) => {
      'worklet';
      const fx = state.value.flip < 0 ? 1120 - e.x * k : e.x * k;
      const fy = e.y * k;
      const z = zoneAt(fx, fy);
      if (!z) return;
      moved.value = 0;
      touch.value = { down: 1, fx, fy, vx: 0, vy: 0 };
      scheduleOnRN(begin, z);
    },
    onUpdate: (e) => {
      'worklet';
      if (touch.value.down === 0) return;
      const m = state.value.flip < 0 ? -1 : 1;
      moved.value += Math.abs(e.changeX) + Math.abs(e.changeY);
      touch.value = { down: 1, fx: m < 0 ? 1120 - e.x * k : e.x * k, fy: e.y * k, vx: m * e.velocityX * k, vy: e.velocityY * k };
    },
    onFinalize: () => {
      'worklet';
      if (touch.value.down === 0) return;
      const t = touch.value;
      touch.value = { down: 0, fx: t.fx, fy: t.fy, vx: 0, vy: 0 };
      scheduleOnRN(end, moved.value < 10);
    },
  });

  const px = size / FRAME;
  const whole = useAnimatedStyle(() => {
    const b = body.value;
    // never thinner than a sheet of felt
    const flip = Math.abs(b.flip) < 0.04 ? 0.04 : b.flip;
    return { transform: [{ translateY: b.y * px }, { rotate: `${b.rot}deg` }, { scaleX: flip }] };
  });
  const ice = 270 * px;
  const iceStyle = useAnimatedStyle(() => ({ transform: [{ translateX: head.value.x * px - ice / 2 }, { translateY: head.value.y * px - ice * 0.72 }, { rotate: `${head.value.a - 0.05}rad` }] }));
  const bandSize = 150 * px;
  const bandStyle = useAnimatedStyle(() => ({ opacity: seated.value, transform: [{ translateX: head.value.x * px - bandSize / 2 }, { translateY: head.value.y * px - bandSize / 2 }, { rotate: `${head.value.a + 0.5}rad` }] }));
  const rug = ground === 'rug';
  const deep = rug ? 0.78 : 0.42;
  const shade = useAnimatedStyle(() => {
    const up = Math.min(1, Math.max(0, -body.value.y / 420));
    return { opacity: deep * (1 - up * 0.6), transform: [{ scaleX: 1 - up * 0.3 }] };
  });

  const cat = (
    <Animated.View style={[{ width: size, height: size, transformOrigin: ['43.75%', '59.4%', 0] }, whole]}>
      <ShaderView def={CAT} layers={layers} width={size} height={size} />
      {sick ? (
        <Animated.View pointerEvents="none" style={[styles.pin, iceStyle]}>
          <Image source={ART.ice} style={{ width: ice, height: ice }} contentFit="contain" />
          <Image source={ART.ice_n} style={{ position: 'absolute', width: ice, height: ice, opacity: night }} contentFit="contain" />
        </Animated.View>
      ) : null}
      {bandage && !sick ? (
        <Animated.View pointerEvents="none" style={[styles.pin, bandStyle]}>
          <Image source={ART.band} style={{ width: bandSize, height: bandSize, opacity: 1 - night * 0.35 }} contentFit="contain" />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
  const shown = ground ? (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[{ position: 'absolute', width: size * (rug ? 0.78 : 0.74), height: size * (rug ? 0.149 : 0.135), left: size * (rug ? 0.0857 : 0.115), top: size * (rug ? 0.846 : 0.862) }, shade]}>
        <Image source={SHADOW} style={{ width: '100%', height: '100%' }} contentFit="fill" />
      </Animated.View>
      {cat}
    </View>
  ) : (
    cat
  );
  if (!onStrokeStart) return shown;
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={{ width: size, height: size }}>
        {shown}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ pin: { position: 'absolute', left: 0, top: 0 } });
