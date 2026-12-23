import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useFrameCallback, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ART, type ArtName } from '@/art';
import { CatView, type Cue, type Drive, type Look } from '@/components/cat/CatView';
import { FRAME } from '@/components/cat/shader';
import { Felt, Strands } from '@/components/felt/Felt';
import { Particles, useParticles } from '@/components/home/Particles';
import { useHandler, useTimers } from '@/components/play/handler';
import { type DropKind, FULL_HEARTS, newRain, POOL, type Rain, type RainEvent, stepRain } from '@/components/play/rain';
import { Dim, type Field, GameScreen, GameTop, Hearts, perchAt, popUp, ReadySign, Results, ScorePatch, Shout, useRound, useShout, useStanding } from '@/components/play/shell';
import { type Light, rgb, skyBody } from '@/components/room/lighting';
import { buzz } from '@/lib/haptics';
import { tagName, theirName } from '@/lib/people';
import { note, play as sound } from '@/lib/sound';
import { mixHex, wool } from '@/theme';

export default function SnacksScreen() {
  return <GameScreen game="snacks">{(field) => <Garden field={field} />}</GameScreen>;
}

const SIZE = 218;
/** her open mouth, above her paws */
const MOUTH = 92;
const SHADOW = require('@/assets/felt/ui/shadow.webp');
const LOOKS: Record<DropKind, { art: ArtName; size: number }> = { 0: { art: 'treat', size: 54 }, 1: { art: 'coin', size: 40 }, 2: { art: 'burr', size: 44 }, 3: { art: 'heart', size: 42 }, 4: { art: 'star', size: 46 } };

type Fall = { on: boolean; x: number; y: number; r: number };

/** It rains fish in the garden behind the house. */
function Garden({ field }: { field: Field }) {
  const { width, height, insets, cat, active, light, hour, night, catLight } = field;
  const round = useRound('snacks');
  const { mine, theirs, partner } = useStanding('snacks');
  const { shout, say } = useShout();
  const { after, clear } = useTimers();
  const { list, spawn, drop } = useParticles();
  const [marks, setMarks] = useState({ mine, theirs });
  const [hearts, setHearts] = useState(FULL_HEARTS);

  const floor = height - Math.max(insets.bottom, 22) - 78;
  const mouth = floor - MOUTH;
  const [begin] = useState(() => newRain(width, mouth));
  const g = useSharedValue<Rain>(begin);
  const falls = useSharedValue<Fall[]>(POOL.map(() => ({ on: false, x: 0, y: -100, r: 0 })));
  const at = useSharedValue({ x: 0, pull: 0, safe: 0 });
  const cue = useSharedValue<Cue>({ mood: 'idle', key: 0 });
  const drive = useSharedValue<Drive>({ dir: 0, vel: 0 });
  const look = useSharedValue<Look>({ on: 0, x: 0, y: 0 });
  const leave = useSharedValue(0);

  const start = useHandler(() => {
    if (round.phase === 'play') return;
    clear();
    setMarks({ mine, theirs });
    setHearts(FULL_HEARTS);
    const r = newRain(width, mouth, 100 + Math.random() * 9000);
    r.on = 1;
    g.value = r;
    cancelAnimation(leave);
    leave.value = 0;
    sound('pop');
    round.start();
  });

  const rival = tagName(partner?.display_name);
  const happen = useHandler((events: RainEvent[], score: number, left: number, run: number) => {
    const before = round.score;
    if (score !== before) round.setScore(score);
    if (left !== hearts) setHearts(left);
    let quiet = false;
    for (const e of events) {
      const x = width / 2 + e.x;
      if (e.what === 'fish' || e.what === 'coin') {
        if (!quiet) {
          sound(e.what === 'coin' ? 'coin' : 'nom');
          note((run - 1) % 8);
          quiet = true;
        }
        spawn(e.what === 'coin' ? 'star' : 'crumb', x, mouth + 8, e.what === 'coin' ? 4 : 3);
      } else if (e.what === 'combo') {
        sound('chime');
        say(`${run} in a row! +5`, wool.orange);
        spawn('star', width / 2 + e.x, mouth - 30, 7);
      } else if (e.what === 'feast') {
        sound('tune');
        say('It’s raining fish!', wool.blueDeep, 1700);
      } else if (e.what === 'heart') {
        sound('chime');
        spawn('heart', x, mouth, 3);
      } else if (e.what === 'star') {
        sound('chime');
        say('Snack magnet!', wool.butterDeep, 1500);
      } else if (e.what === 'burr') {
        sound('boop');
        buzz('oops');
        spawn('fluff', x, mouth, 6);
        if (left > 0) say(left === 1 ? 'Ouch! Last heart' : 'Ouch! Prickly', wool.coralDeep);
        else {
          sound('lose');
          after(1150, () => {
            round.finish(score);
            popUp(leave);
            after(320, () => {
              look.value = { on: 0, x: 0, y: 0 };
              cue.value = { mood: score > (marks.mine ?? 0) ? 'hooray' : 'idle', key: score + 1000 };
            });
          });
        }
      }
    }
    if (marks.theirs !== null && before <= marks.theirs && score > marks.theirs) {
      sound('win');
      say(`You passed ${theirName(partner?.display_name)}!`, wool.blueDeep, 1600);
    } else if (marks.mine !== null && before <= marks.mine && score > marks.mine) say('New best!', wool.coralDeep, 1500);
  });

  const frame = useFrameCallback(
    useCallback(
      (info) => {
        'worklet';
        const s = g.value;
        const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16.7) / 1000);
        const events = stepRain(s, dt, height);
        at.value = { x: s.x, pull: s.pull, safe: s.safe };
        if (s.on > 0 || falls.value.some((f) => f.on)) falls.value = s.drops.map((d) => ({ on: d.on, x: d.x + Math.sin(s.t * 2.2 + d.sway) * 5, y: d.y, r: d.r }));
        if (leave.value === 0) {
          const mood = s.on === 0 ? 'idle' : s.on === 2 || s.safe > 0.75 ? 'dizzy' : 'catch';
          if (cue.value.mood !== mood) cue.value = { mood, key: cue.value.key + 1 };
          const run = Math.max(-1, Math.min(1, s.vx / 430));
          drive.value = { dir: Math.abs(run) < 0.05 ? 0 : run, vel: s.near < 150 ? 1 : 0 };
          if (s.on === 1 && s.ly > 0) look.value = { on: 1, x: 560 + ((s.lx - s.x) * FRAME) / SIZE, y: 1190 + ((s.ly - floor) * FRAME) / SIZE };
          else if (look.value.on) look.value = { on: 0, x: 0, y: 0 };
        }
        if (events.length) scheduleOnRN(happen, events, s.score, s.hearts, s.run);
      },
      [g, falls, at, cue, drive, look, leave, height, floor, happen],
    ),
    false,
  );
  useEffect(() => {
    frame.setActive(active);
    return () => frame.setActive(false);
  }, [active, frame]);

  const drag = usePanGesture({
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: () => {
      'worklet';
      if (g.value.on === 0) scheduleOnRN(start);
    },
    onUpdate: (e) => {
      'worklet';
      const s = g.value;
      // a small move of the thumb is enough to cross the garden
      if (s.on === 1) s.to = Math.max(-s.half, Math.min(s.half, s.to + e.changeX * 1.35));
    },
  });

  const body = useAnimatedStyle(() => {
    const p = perchAt(leave.value, width / 2 + at.value.x, floor, SIZE, width, height);
    // blinks for a moment after a burr
    const hurt = leave.value === 0 && at.value.safe > 0 && Math.sin(at.value.safe * 34) > 0.2;
    return { opacity: hurt ? 0.55 : 1, transform: [{ translateX: p.x }, { translateY: p.y }] };
  });
  const shade = useAnimatedStyle(() => ({ opacity: leave.value > 0 ? 0 : 0.5, transform: [{ translateX: width / 2 + at.value.x }] }));

  const over = round.phase === 'over';
  const target = marks.theirs !== null && round.score <= marks.theirs ? `${rival}: ${marks.theirs}` : marks.mine !== null && round.score <= marks.mine ? `Your best: ${marks.mine}` : round.score > 0 && marks.mine !== null ? 'New best!' : undefined;
  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={drag}>
        <View collapsable={false} style={StyleSheet.absoluteFill} accessible accessibilityRole="button" accessibilityLabel={round.phase === 'ready' ? 'Start' : 'Drag to move her'}>
          <Backyard width={width} height={height} floor={floor} light={light} hour={hour} night={night} active={active} />
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -76, top: floor - 13, width: 152, height: 28 }, shade]}>
            <Image source={SHADOW} style={{ width: '100%', height: '100%' }} contentFit="fill" />
          </Animated.View>
          {over ? <Dim /> : null}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -SIZE * 0.4375, top: -SIZE * 0.9297, width: SIZE, height: SIZE }, body]}>
            <CatView size={SIZE} cue={cue} drive={drive} look={look} scarf={cat.scarf} light={catLight} active={active} night={night} />
            <Magnet at={at} />
          </Animated.View>
          {POOL.map((k, i) => (
            <Snack key={i} i={i} k={k} falls={falls} width={width} />
          ))}
        </View>
      </GestureDetector>
      <Particles list={list} drop={drop} k={1} />
      {over ? null : (
        <GameTop insets={insets} right={round.phase === 'play' ? <Hearts n={hearts} of={FULL_HEARTS} /> : null}>
          {round.phase === 'play' ? <ScorePatch art="treat" value={round.score} note={target} tone={wool.coral} /> : null}
        </GameTop>
      )}
      <Shout shout={over ? null : shout} top={insets.top + 128} />
      {round.phase === 'ready' ? <ReadySign game="snacks" field={field} how="Drag your finger and she runs along. Catch every snack, keep away from the prickly burrs!" hint="Touch and drag" /> : null}
      {over ? <Results round={round} field={field} onAgain={start} /> : null}
    </View>
  );
}

const Snack = memo(function Snack({ i, k, falls, width }: { i: number; k: DropKind; falls: SharedValue<Fall[]>; width: number }) {
  const { art, size } = LOOKS[k];
  const style = useAnimatedStyle(() => {
    const f = falls.value[i];
    return { opacity: f.on ? 1 : 0, transform: [{ translateX: width / 2 + f.x - size / 2 }, { translateY: f.on ? f.y - size / 2 : -200 }, { rotate: `${f.r}deg` }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size }, style]}>
      <Image source={ART[art]} style={{ width: size, height: size }} contentFit="contain" />
    </Animated.View>
  );
});

/** Three little stars circle her while snacks fly to her by themselves. */
function Magnet({ at }: { at: SharedValue<{ x: number; pull: number; safe: number }> }) {
  const style = useAnimatedStyle(() => {
    const p = at.value.pull;
    return { opacity: Math.min(1, p * 1.5), transform: [{ rotate: `${p * -170}deg` }, { scale: 0.85 + Math.min(1, p) * 0.15 }] };
  });
  const d = 176;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: SIZE * 0.4375 - d / 2, top: SIZE * 0.5 - d / 2, width: d, height: d }, style]}>
      {[0, 1, 2].map((i) => (
        <Image key={i} source={ART.star} style={{ position: 'absolute', width: 26, height: 26, left: d / 2 - 13 + Math.cos(i * 2.094) * d * 0.47, top: d / 2 - 13 + Math.sin(i * 2.094) * d * 0.47 }} contentFit="contain" />
      ))}
    </Animated.View>
  );
}

// ------------------------------------------------------------ the garden

const Backyard = memo(function Backyard({ width, height, floor, light, hour, night, active }: { width: number; height: number; floor: number; light: Light; hour: number; night: number; active: boolean }) {
  const body = useMemo(() => skyBody(hour), [hour]);
  const hillW = Math.max(width * 1.3, 500);
  const meadow = mixHex('#A6C08F', '#3F5563', night * 0.82);
  const front = mixHex('#8FB07B', '#34495A', night * 0.82);
  const at = (art: ArtName, x: number, y: number, size: number, turn = 0) => (
    <Image source={ART[art]} style={{ position: 'absolute', left: x - size / 2, top: y - size, width: size, height: size, opacity: 1 - night * 0.3, transform: [{ rotate: `${turn}deg` }] }} contentFit="contain" />
  );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: rgb(light.skyLow) }]}>
      <LinearGradient colors={[rgb(light.skyTop), rgb(light.skyLow)]} locations={[0.02, 0.62]} style={StyleSheet.absoluteFill} />
      <Strands w={width} h={height} opacity={0.8} shift={60} />
      {night > 0.4 ? [[0.12, 0.3, 15], [0.38, 0.38, 11], [0.63, 0.31, 13], [0.88, 0.42, 14], [0.24, 0.49, 11]].map(([x, y, d], i) => <Image key={i} source={ART.star} style={{ position: 'absolute', left: x * width, top: y * height, width: d, height: d, opacity: Math.min(1, night * 1.2) }} contentFit="contain" />) : null}
      <Image source={ART[body.kind]} style={{ position: 'absolute', width: 104, height: 104, left: (0.14 + body.x * 0.72) * width - 52, top: height * (0.27 + body.y * 0.15) }} contentFit="contain" />
      <Drifting width={width} active={active} night={night} />
      <Image source={ART.hills} style={{ position: 'absolute', width: hillW, height: hillW * 0.5, left: (width - hillW) / 2, top: floor - 74 - hillW * 0.42 }} contentFit="fill" />
      <Image source={ART.hills_n} style={{ position: 'absolute', width: hillW, height: hillW * 0.5, left: (width - hillW) / 2, top: floor - 74 - hillW * 0.42, opacity: Math.min(1, night * 1.1) }} contentFit="fill" />
      <View style={{ position: 'absolute', left: 0, right: 0, top: floor - 60, bottom: 0, backgroundColor: meadow }} />
      <Felt color={meadow} radius={width * 0.7} inset={11} thick={0} stitch={mixHex(meadow, '#FFFFFF', 0.38)} outer={{ position: 'absolute', left: -width * 0.36, top: floor - 96, width: width * 1.9, height: height * 0.9 }} />
      <Felt color={front} radius={width * 0.7} inset={11} thick={0} stitch={mixHex(front, '#FFFFFF', 0.34)} outer={{ position: 'absolute', left: -width * 0.2, top: floor - 30, width: width * 1.6, height: height * 0.9 }} />
      {at('t_mushroom', width * 0.09, floor - 26, 46, -6)}
      {at('t_clover', width * 0.9, floor - 38, 34, 10)}
      {at('t_ladybird', width * 0.8, floor + 66, 27, -18)}
      {at('t_clover', width * 0.15, floor + 68, 30, -14)}
      {at('t_acorn', width * 0.93, floor + 40, 26, 16)}
    </View>
  );
});

/** The clouds the food falls out of. */
function Drifting({ width, active, night }: { width: number; active: boolean; night: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (active) t.value = withRepeat(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(t);
  }, [active, t]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: (t.value - 0.5) * 18 }] }));
  const b = useAnimatedStyle(() => ({ transform: [{ translateX: (0.5 - t.value) * 24 }] }));
  const cloud = (i: number, art: 0 | 1, x: number, y: number, w: number) => (
    <View key={i} style={{ position: 'absolute', left: x * width - w / 2, top: y - w / 2, width: w, height: w }}>
      <Image source={ART[`cloud${art}`]} style={{ width: w, height: w }} contentFit="contain" />
      <Image source={ART[`cloud${art}_n`]} style={{ position: 'absolute', width: w, height: w, opacity: night }} contentFit="contain" />
    </View>
  );
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, b]}>
        {cloud(0, 1, 0.3, 74, 178)}
        {cloud(1, 1, 0.8, 66, 190)}
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, a]}>
        {cloud(2, 0, 0.02, 22, 236)}
        {cloud(3, 0, 0.55, 14, 252)}
        {cloud(4, 0, 1.03, 26, 220)}
      </Animated.View>
    </>
  );
}
