import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, interpolateColor, type SharedValue, useAnimatedReaction, useAnimatedStyle, useFrameCallback, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ART, type ArtName } from '@/art';
import { CatView, type Cue, type Drive, type Look } from '@/components/cat/CatView';
import { FRAME } from '@/components/cat/shader';
import { Felt, Strands } from '@/components/felt/Felt';
import { Particles, useParticles } from '@/components/home/Particles';
import { useHandler, useTimers } from '@/components/play/handler';
import { Dim, type Field, GameScreen, GameTop, perchAt, ReadySign, Results, ScorePatch, Shout, useRound, useShout, useStanding } from '@/components/play/shell';
import { HALF, hop, MOON, newTower, pile, SLOTS, stepTower, THICK, type Tower, type TowerEvent } from '@/components/play/tower';
import { type Light, rgb } from '@/components/room/lighting';
import { Room } from '@/components/room/Room';
import { makeStage } from '@/components/room/stage';
import type { Tilt } from '@/components/room/tilt';
import { buzz } from '@/lib/haptics';
import { tagName, theirName } from '@/lib/people';
import { note, play as sound } from '@/lib/sound';
import { fonts, MEMBER_WOOL, wool } from '@/theme';

export default function TowerScreen() {
  return <GameScreen game="tower">{(field) => <Climb field={field} />}</GameScreen>;
}

/** What the screen needs to draw one frame. */
type View_ = { n: number; pile: number; grow: number; y: number; x: number; w: number; on: number; coming: boolean; q: number; sway: number; cam: number; fx: number; rot: number; t: number };
const SIZE = 206;
const PILLOW = HALF * 2;
const SHADOW = require('@/assets/felt/ui/shadow.webp');

/** She starts on her own rug, climbs out of the sewing box, through the clouds, and up to the moon. */
function Climb({ field }: { field: Field }) {
  const { width, height, insets, cat, active, light, hour, night, catLight } = field;
  const round = useRound('tower');
  const { mine, theirs, partner } = useStanding('tower');
  const { shout, say } = useShout();
  const { after, clear } = useTimers();
  const { list, spawn, drop } = useParticles();
  // the lines to beat stay where they were when the round began
  const [marks, setMarks] = useState({ mine, theirs });
  const [inside, setInside] = useState(true);

  const stage = useMemo(() => makeStage(width, height, height - 26), [width, height]);
  const ground = Math.min(stage.sy(618), height - Math.max(insets.bottom, 24) - 70);
  const eye = height * 0.6;
  const tilt = useSharedValue<Tilt>({ x: 0, y: 0 });

  const [begin] = useState(() => newTower(width));
  const g = useSharedValue<Tower>(begin);
  const slots = useSharedValue({ off: begin.off, wid: begin.wid });
  const view = useSharedValue<View_>({ n: 0, pile: 0, grow: 1, y: 0, x: 0, w: 1, on: 0, coming: false, q: 0, sway: 0, cam: 0, fx: 0, rot: 0, t: 0 });
  const cam = useSharedValue(0);
  const cue = useSharedValue<Cue>({ mood: 'idle', key: 0 });
  const drive = useSharedValue<Drive>({ dir: 0, vel: 0 });
  const look = useSharedValue<Look>({ on: 0, x: 0, y: 0 });
  const leave = useSharedValue(0);

  const start = useHandler(() => {
    if (round.phase === 'play') return;
    clear();
    setMarks({ mine, theirs });
    const t = newTower(width, 100 + Math.random() * 9000);
    t.on = 1;
    g.value = t;
    slots.value = { off: t.off.slice(), wid: t.wid.slice() };
    cam.value = 0;
    leave.value = 0;
    cue.value = { mood: 'idle', key: 0 };
    sound('pop');
    round.start();
  });

  const rival = tagName(partner?.display_name);
  const happen = useHandler((e: TowerEvent, n: number, run: number, x: number) => {
    if (e === 'hop') {
      sound('swish');
      return;
    }
    if (e === 'bump') {
      sound('boop');
      sound('lose');
      buzz('oops');
      after(980, () => {
        round.finish(n);
        cue.value = { mood: n > 0 && n > (marks.mine ?? 0) ? 'hooray' : 'idle', key: n + 1 };
        look.value = { on: 0, x: 0, y: 0 };
        leave.value = 1;
        leave.value = withSpring(2, { stiffness: 120, damping: 13 });
      });
      return;
    }
    const before = round.score;
    round.setScore(n);
    sound('thud');
    buzz('land');
    const crossed = (line: number | null) => line !== null && line > 0 && before <= line && n > line;
    if (e !== 'land') {
      note((run - 1) % 8);
      spawn('star', width / 2 + x, Math.min(ground, eye + 12), e === 'bonus' ? 9 : 4);
    }
    if (crossed(marks.theirs)) {
      sound('chime');
      say(`You passed ${theirName(partner?.display_name)}!`, wool.blueDeep, 1500);
    } else if (crossed(marks.mine)) {
      sound('chime');
      say('New best!', wool.coralDeep, 1500);
    } else if (before < MOON && n >= MOON) {
      sound('win');
      spawn('star', width / 2, eye - 90, 14);
      say('You reached the moon!', wool.butterDeep, 2400);
    } else if (before < 12 && n >= 12) say('Out of the box!', wool.sageDeep, 1400);
    else if (before < 26 && n >= 26) say('Above the clouds!', wool.blueDeep, 1400);
    else if (before < 38 && n >= 38) say('Hello, stars!', wool.blueDeep, 1400);
    else if (e === 'bonus') say('A cushion for free!', wool.orange);
    else if (e === 'perfect') say(run > 1 ? `Perfect ×${run}` : 'Perfect!', wool.coral, 760);
  });

  const frame = useFrameCallback(
    useCallback(
      (info) => {
        'worklet';
        const s = g.value;
        const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16.7) / 1000);
        const was = s.on;
        const e = stepTower(s, dt);
        const top = pile(s);
        const goal = Math.max(0, top - (ground - eye));
        if (s.on !== 2) cam.value += (goal - cam.value) * (1 - Math.exp(-dt * 5));
        const sway = Math.min(6, s.n * 0.22) * Math.sin(s.t * 1.25);
        if (e && e !== 'hop') slots.value = { off: s.off.slice(), wid: s.wid.slice() };
        view.value = { n: s.n, pile: top, grow: s.grow, y: s.y, x: s.x, w: s.w, on: s.on, coming: s.on === 1 && s.wait <= 0, q: s.q, sway, cam: cam.value, fx: s.fx, rot: s.rot, t: s.t };
        if (leave.value < 1) {
          const mood = s.up || s.on === 2 ? 'air' : 'idle';
          if (cue.value.mood !== mood) cue.value = { mood, key: cue.value.key + 1 };
          const vel = s.up ? Math.max(-1, Math.min(1, s.vy / 700)) : 0;
          if (drive.value.vel !== vel) drive.value = { dir: 0, vel };
          if (s.on === 1 && s.wait <= 0) look.value = { on: 1, x: 560 + (s.x * FRAME) / SIZE, y: 1130 + (s.y * FRAME) / SIZE };
          else if (look.value.on) look.value = { on: 0, x: 0, y: 0 };
        }
        if (e && was === 1) scheduleOnRN(happen, e, s.n, s.run, sway);
      },
      [g, cam, slots, view, cue, drive, look, leave, ground, eye, happen],
    ),
    false,
  );
  useEffect(() => {
    frame.setActive(active);
    return () => frame.setActive(false);
  }, [active, frame]);

  const tap = usePanGesture({
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => {
      'worklet';
      const s = g.value;
      if (s.on === 0) scheduleOnRN(start);
      else if (hop(s)) scheduleOnRN(happen, 'hop', s.n, 0, 0);
    },
  });

  // the room rests while she is far above it
  useAnimatedReaction(
    () => cam.value < height + 60,
    (v, before) => {
      if (before !== null && v !== before) scheduleOnRN(setInside, v);
    },
  );
  const world = useAnimatedStyle(() => ({ transform: [{ translateY: cam.value }] }));
  const body = useAnimatedStyle(() => {
    const v = view.value;
    const soft = Math.max(0, 1 - v.y / 22);
    const p = perchAt(leave.value, width / 2 + v.sway + v.fx, ground + v.cam - v.pile - v.y + THICK * 0.6 * v.q * soft, SIZE, width, height);
    return { transform: [{ translateX: p.x }, { translateY: p.y }, { rotate: `${leave.value < 1 ? v.rot : 0}deg` }] };
  });
  const shade = useAnimatedStyle(() => {
    const v = view.value;
    const up = Math.min(1, v.y / 130);
    return { opacity: v.on === 2 ? 0 : 0.62 * (1 - up * 0.7), transform: [{ translateX: width / 2 + v.sway }, { translateY: ground + v.cam - v.pile + THICK * 0.6 * v.q }, { scaleX: 1 - up * 0.35 }] };
  });

  const over = round.phase === 'over';
  const target = marks.theirs !== null && round.score <= marks.theirs ? `${rival}: ${marks.theirs}` : marks.mine !== null && round.score <= marks.mine ? `Your best: ${marks.mine}` : round.score > 0 && marks.mine !== null ? 'New best!' : undefined;
  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={tap}>
        <View collapsable={false} style={StyleSheet.absoluteFill} accessible accessibilityRole="button" accessibilityLabel={round.phase === 'ready' ? 'Start' : 'Hop'}>
          <Heaven cam={cam} width={width} height={height} dark={night > 0.5} light={light} />
          <Animated.View style={[StyleSheet.absoluteFill, world]}>
            <Room stage={stage} light={light} hour={hour} theme={cat.room} tilt={tilt} active={active && inside} />
          </Animated.View>
          <CloudBank cam={cam} width={width} night={night} />
          <Sights cam={cam} view={view} width={width} ground={ground} />
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, world]}>
            {marks.mine && round.phase === 'play' ? <Mark y={ground - marks.mine * THICK} text={`You ${marks.mine}`} color={MEMBER_WOOL[0].deep} side="right" /> : null}
            {marks.theirs && round.phase === 'play' ? <Mark y={ground - marks.theirs * THICK} text={`${rival} ${marks.theirs}`} color={MEMBER_WOOL[1].deep} side="left" /> : null}
          </Animated.View>
          {Array.from({ length: SLOTS }, (_, i) => (
            <Pillow key={i} i={i} view={view} slots={slots} width={width} ground={ground} />
          ))}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -62, top: -11, width: 124, height: 23 }, shade]}>
            <Image source={SHADOW} style={{ width: '100%', height: '100%' }} contentFit="fill" />
          </Animated.View>
          {over ? <Dim /> : null}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -SIZE * 0.4375, top: -SIZE * 0.9297, width: SIZE, height: SIZE, transformOrigin: ['43.75%', '58%', 0] }, body]}>
            <CatView size={SIZE} cue={cue} drive={drive} look={look} scarf={cat.scarf} light={catLight} active={active} night={night} />
          </Animated.View>
        </View>
      </GestureDetector>
      <Particles list={list} drop={drop} k={1} />
      {round.phase !== 'over' ? <GameTop insets={insets}>{round.phase === 'play' ? <ScorePatch art="cush0" value={round.score} note={target} tone={wool.orange} /> : null}</GameTop> : null}
      <Shout shout={over ? null : shout} top={insets.top + 128} />
      {round.phase === 'ready' ? <ReadySign game="tower" field={field} how="A cushion slides in. Tap, and she hops on top. The later you hop, the better!" /> : null}
      {over ? <Results round={round} field={field} onAgain={start} /> : null}
    </View>
  );
}

const Pillow = memo(function Pillow({ i, view, slots, width, ground }: { i: number; view: SharedValue<View_>; slots: SharedValue<{ off: number[]; wid: number[] }>; width: number; ground: number }) {
  const style = useAnimatedStyle(() => {
    const v = view.value;
    const top = v.n + 1;
    const level = top - ((((top - i) % SLOTS) + SLOTS) % SLOTS);
    const moving = level === top;
    if (level < 1 || (moving && !v.coming)) return { opacity: 0, transform: [{ translateX: -999 }, { translateY: 0 }, { scaleX: 1 }, { scaleY: 1 }] };
    const press = v.q * Math.pow(0.5, v.n - level);
    const own = moving ? 0 : press;
    const sy = (level === v.n ? Math.max(0.05, v.grow) : 1) * (1 - 0.3 * own);
    const sx = (moving ? v.w : slots.value.wid[i]) * (1 + 0.1 * own);
    const lean = Math.max(0, Math.min(1, (level - v.n + 9) / 9));
    const x = width / 2 + (moving ? v.x : slots.value.off[i]) + v.sway * lean * lean;
    const low = moving ? v.pile : (level - 1) * THICK;
    const y = ground + v.cam - low - (THICK / 2) * sy + THICK * 0.3 * press;
    return { opacity: 1, transform: [{ translateX: x }, { translateY: y }, { scaleX: sx }, { scaleY: sy }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -PILLOW / 2, top: -PILLOW / 2, width: PILLOW, height: PILLOW }, style]}>
      <Image source={ART[`cush${i % 6}` as ArtName]} style={{ width: PILLOW, height: PILLOW }} contentFit="contain" />
    </Animated.View>
  );
});

/** A thread across the sky, as high as somebody's best tower. */
function Mark({ y, text, color, side }: { y: number; text: string; color: string; side: 'left' | 'right' }) {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: y - 1 }}>
      <View style={{ height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: color, opacity: 0.75 }} />
      <View style={{ position: 'absolute', top: -15, [side]: 6 }}>
        <Felt color={color} radius={12} inset={3} thick={2} fuzzy={false} stitch="rgba(255,255,255,0.7)" style={{ paddingHorizontal: 10, height: 28, justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 12, lineHeight: 16, color: '#FFFFFF' }} numberOfLines={1} maxFontSizeMultiplier={1}>
            {text}
          </Text>
        </Felt>
      </View>
    </View>
  );
}

// ------------------------------------------------------------ the sky above the sewing box

const CLIMB = [0, 500, 950, 1400, 1950, 2700];
const BY_DAY = ['#BFE0EE', '#A3CFEA', '#F6CBA8', '#C08FB0', '#434880', '#232953'];
const BY_NIGHT = ['#4A5488', '#414B82', '#363F74', '#2D3565', '#262D59', '#1D234A'];
const STARS = [
  [0.1, 0.06, 15], [0.34, 0.13, 11], [0.72, 0.05, 17], [0.9, 0.2, 12], [0.55, 0.24, 10], [0.18, 0.33, 14], [0.8, 0.4, 15], [0.42, 0.46, 11], [0.08, 0.56, 12], [0.66, 0.6, 16], [0.28, 0.7, 13], [0.92, 0.74, 11], [0.5, 0.83, 14], [0.14, 0.9, 10], [0.78, 0.93, 13],
] as const;
const CLOUDS = [
  [0.02, 0.1, 128, 1], [0.7, 0.28, 158, 0], [-0.12, 0.5, 170, 0], [0.62, 0.68, 122, 1], [0.16, 0.86, 140, 1],
] as const;

const Heaven = memo(function Heaven({ cam, width, height, dark, light }: { cam: SharedValue<number>; width: number; height: number; dark: boolean; light: Light }) {
  // just above the box it is whatever time it is; from there on the night comes closer with every cushion
  const colors = useMemo(() => {
    if (dark) return BY_NIGHT;
    const golden = light.night > 0.1;
    return [rgb(light.skyLow), rgb(light.skyTop), ...(golden ? ['#C98A9C', '#8C6FA6'] : BY_DAY.slice(2, 4)), ...BY_DAY.slice(4)];
  }, [dark, light]);
  const sky = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(cam.value, CLIMB, colors) }));
  const stars = useAnimatedStyle(() => ({ opacity: interpolate(cam.value, dark ? [0, 900] : [1250, 1900], dark ? [0.6, 1] : [0, 1], 'clamp'), transform: [{ translateY: (cam.value * 0.22) % height }] }));
  const span = height * 1.15;
  const day = useAnimatedStyle(() => ({ opacity: dark ? 0 : interpolate(cam.value, [1100, 1700], [1, 0], 'clamp'), transform: [{ translateY: (cam.value * 0.55) % span }] }));
  const late = useAnimatedStyle(() => ({ opacity: interpolate(cam.value, dark ? [0, 1, 2700, 3600] : [1100, 1700, 2700, 3600], [dark ? 1 : 0, 1, 1, 0.25], 'clamp'), transform: [{ translateY: (cam.value * 0.55) % span }] }));
  const clouds = (tail: '' | '_n') =>
    [0, -1].map((lap) =>
      CLOUDS.map(([x, y, w, art], i) => (
        <Image key={`${lap}${i}`} source={ART[`cloud${art}${tail}` as ArtName]} style={{ position: 'absolute', left: x * width, top: (y + lap) * span - w / 2, width: w, height: w }} contentFit="contain" />
      )),
    );
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sky]}>
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,244,224,0.42)']} style={StyleSheet.absoluteFill} />
      <Strands w={width} h={height} opacity={0.75} shift={30} />
      <Animated.View style={[StyleSheet.absoluteFill, stars]}>
        {[0, -1].map((lap) => STARS.map(([x, y, d], i) => <Image key={`${lap}${i}`} source={ART.star} style={{ position: 'absolute', left: x * width - d / 2, top: (y + lap) * height, width: d, height: d }} contentFit="contain" />))}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, day]}>{clouds('')}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, late]}>{clouds('_n')}</Animated.View>
    </Animated.View>
  );
});

/** Clouds lying on the rim of the sewing box, so nobody sees where the room ends. */
const RIM = [
  [-0.24, 2, 220, 0], [0.18, 6, 210, 0], [0.6, 0, 230, 0], [-0.06, -34, 170, 1], [0.38, -40, 180, 1], [0.78, -32, 170, 1],
] as const;
const CloudBank = memo(function CloudBank({ cam, width, night }: { cam: SharedValue<number>; width: number; night: number }) {
  const style = useAnimatedStyle(() => ({ opacity: interpolate(cam.value, [16, 120], [0, 1], 'clamp'), transform: [{ translateY: cam.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, height: 1 }, style]}>
      {RIM.map(([x, y, w, art], i) => (
        <View key={i} style={{ position: 'absolute', left: x * width, top: y - w / 2, width: w, height: w }}>
          <Image source={ART[`cloud${art}`]} style={{ width: w, height: w }} contentFit="contain" />
          <Image source={ART[`cloud${art}_n`]} style={{ position: 'absolute', width: w, height: w, opacity: night }} contentFit="contain" />
        </View>
      ))}
    </Animated.View>
  );
});

/** Who and what she meets on the way up: art, height in cushions, place across the screen, size. */
const SIGHTS: readonly (readonly [ArtName, number, number, number, number?])[] = [
  ['bird', 17, 0.16, 62], ['balloon', 21, 0.84, 118], ['bird', 27, 0.87, 54, -1], ['t_feather', 30, 0.13, 50], ['balloon', 34, 0.14, 96], ['t_owl', 39, 0.86, 70], ['t_comet', 44, 0.16, 74],
  ['moon', MOON + 2.4, 0.83, 178], ['t_planet', 60, 0.17, 92], ['t_lantern', 67, 0.86, 62], ['t_comet', 74, 0.84, 80, -1], ['t_dream', 82, 0.15, 74], ['t_planet', 91, 0.85, 104, -1], ['rosette', 100, 0.16, 84],
  ['t_boat', 112, 0.85, 76], ['t_comet', 124, 0.17, 80], ['t_whale', 138, 0.83, 92], ['t_planet', 152, 0.16, 100],
];
const Sights = memo(function Sights({ cam, view, width, ground }: { cam: SharedValue<number>; view: SharedValue<View_>; width: number; ground: number }) {
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: cam.value + Math.sin(view.value.t * 1.3) * 5 }, { translateX: Math.sin(view.value.t * 0.7) * 7 }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateY: cam.value - Math.sin(view.value.t * 1.1) * 6 }, { translateX: -Math.sin(view.value.t * 0.6) * 5 }] }));
  const half = (odd: number) =>
    SIGHTS.map(([art, level, x, d, face = 1], i) =>
      i % 2 === odd ? <Image key={i} source={ART[art]} style={{ position: 'absolute', left: x * width - d / 2, top: ground - level * THICK - d / 2 - 40, width: d, height: d, transform: [{ scaleX: face }] }} contentFit="contain" /> : null,
    );
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, a]}>{half(0)}</Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, b]}>{half(1)}</Animated.View>
    </>
  );
});
