import { Image } from 'expo-image';
import React, { useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { ART, type ArtName } from '@/art';
import { CatView, type Cue } from '@/components/cat/CatView';
import { Particles, useParticles } from '@/components/home/Particles';
import { shuffleFor } from '@/components/play/cups';
import { useHandler } from '@/components/play/handler';
import { useScript } from '@/components/play/script';
import { Dim, type Field, GameScreen, GameTop, Hearts, perchAt, popUp, ReadySign, Results, ScorePatch, Shout, useRound, useShout, useStanding } from '@/components/play/shell';
import { Room } from '@/components/room/Room';
import { makeStage } from '@/components/room/stage';
import type { Tilt } from '@/components/room/tilt';
import { buzz } from '@/lib/haptics';
import { tagName, theirName } from '@/lib/people';
import { note, play as sound } from '@/lib/sound';
import { wool } from '@/theme';

export default function PeekScreen() {
  return <GameScreen game="peek">{(field) => <Table field={field} />}</GameScreen>;
}

const SIZE = 200;
const LIVES = 2;
const SHADOW = require('@/assets/felt/ui/shadow.webp');
const CHEERS = ['Found me!', 'How did you know?', 'Eagle eyes!', 'Again! Faster!', 'You peeked!', 'Wow!'];

/** Where the hats stand, for three or four of them. */
const layout = (width: number, hats: number) => {
  const w = Math.min(width, 520);
  const gap = hats === 3 ? w * 0.305 : w * 0.236;
  return { gap, size: gap * 1.17, x: (place: number) => width / 2 + (place - (hats - 1) / 2) * gap };
};

/** She hides under a woolly hat, the hats change places, and you find her. */
function Table({ field }: { field: Field }) {
  const { width, height, insets, cat, active, light, hour, night, catLight } = field;
  const round = useRound('peek');
  const { mine, theirs, partner } = useStanding('peek');
  const { shout, say } = useShout(1300);
  const { list, spawn, drop } = useParticles();
  const script = useScript();
  const [hats, setHats] = useState(3);
  const [front, setFront] = useState(-1);
  const [turn, setTurn] = useState<'watch' | 'guess' | 'show'>('watch');
  const [lives, setLives] = useState(LIVES);

  const stage = useMemo(() => makeStage(width, height, height - 26), [width, height]);
  const ground = Math.min(stage.sy(634), height - Math.max(insets.bottom, 24) - 74);
  const tilt = useSharedValue<Tilt>({ x: 0, y: 0 });
  const place = layout(width, hats);

  // hat -> place, the hat she is in, and the round being played
  const at = useRef([0, 1, 2, 3]);
  const home = useRef(1);
  const now = useRef({ round: 1, seed: 1, lives: LIVES });
  const handles = useRef<(HatHandle | null)[]>([]);
  const hat = (i: number) => handles.current[i];

  const x = useSharedValue(width / 2);
  const s = useSharedValue(1);
  const seen = useSharedValue(1);
  const leave = useSharedValue(0);
  const cue = useSharedValue<Cue>({ mood: 'idle', key: 0 });
  const act = (mood: Cue['mood']) => {
    cue.value = { mood, key: cue.value.key + 1 };
  };

  const popOut = (which: number, count: number) => {
    x.value = layout(width, count).x(at.current[which]);
    seen.value = 1;
    s.value = withSpring(1, { stiffness: 210, damping: 11 });
    hat(which)?.lift(true);
  };

  const deal = useHandler((n: number) =>
    script.run(async (wait) => {
      const plan = shuffleFor(n, now.current.seed);
      const spots = layout(width, plan.hats);
      setTurn('watch');
      if (plan.hats !== hats) {
        // a fourth hat joins the game
        setHats(plan.hats);
        await wait(60);
        at.current = at.current.map((p, i) => (i < 3 ? p : 3));
        for (let i = 0; i < 3; i++) hat(i)?.slide(spots.x(at.current[i]), 380, 0);
        x.value = withTiming(spots.x(at.current[home.current]), { duration: 380 });
        say('One more hat!', wool.blueDeep);
        await wait(700);
      }
      // down goes the hat
      act('crouch');
      await wait(140);
      s.value = withTiming(0.46, { duration: 230, easing: Easing.in(Easing.quad) });
      hat(home.current)?.lift(false);
      await wait(270);
      sound('thud');
      buzz('land');
      seen.value = 0;
      hat(home.current)?.wiggle();
      await wait(n < 3 ? 620 : 420);
      for (const [a, b] of plan.swaps) {
        const one = at.current.indexOf(a);
        const two = at.current.indexOf(b);
        const over = Math.random() < 0.5;
        setFront(over ? one : two);
        sound('swish');
        hat(one)?.slide(spots.x(b), plan.ms, over ? 1 : -1);
        hat(two)?.slide(spots.x(a), plan.ms, over ? -1 : 1);
        at.current[one] = b;
        at.current[two] = a;
        await wait(plan.ms + 45);
      }
      setFront(-1);
      setTurn('guess');
      say('Where is she?', wool.orange, 1600);
    }),
  );

  const start = useHandler(() => {
    if (round.phase === 'play') return;
    now.current = { round: 1, seed: Math.floor(Math.random() * 1e9), lives: LIVES };
    setLives(LIVES);
    cancelAnimation(leave);
    leave.value = 0;
    at.current = [0, 1, 2, 3];
    home.current = 1;
    if (hats !== 3) setHats(3);
    const spots = layout(width, 3);
    for (let i = 0; i < 3; i++) hat(i)?.set(spots.x(i), i === 1);
    x.value = width / 2;
    s.value = 1;
    seen.value = 1;
    act('idle');
    sound('pop');
    round.start();
    void deal(1);
  });

  const guess = useHandler((which: number) => {
    if (round.phase !== 'play' || turn !== 'guess') return;
    setTurn('show');
    const n = now.current.round;
    const mid = layout(width, hats).x(at.current[home.current]);
    void script.run(async (wait) => {
      if (which === home.current) {
        popOut(which, hats);
        act('hooray');
        note(Math.min(7, n - 1));
        sound('chime');
        buzz('win');
        spawn('star', mid, ground - 110, 9);
        round.setScore(n);
        const passed = theirs !== null && n > theirs && n - 1 <= theirs;
        say(passed ? `You passed ${theirName(partner?.display_name)}!` : CHEERS[(n - 1) % CHEERS.length], passed ? wool.blueDeep : wool.sageDeep);
        now.current.round = n + 1;
        await wait(n < 4 ? 1500 : 1250);
        void deal(n + 1);
        return;
      }
      hat(which)?.lift(true);
      sound('boop');
      buzz('oops');
      spawn('fluff', layout(width, hats).x(at.current[which]), ground - 30, 5);
      await wait(620);
      hat(home.current)?.wiggle();
      sound('mew');
      await wait(480);
      popOut(home.current, hats);
      act('giggle');
      now.current.lives -= 1;
      now.current.seed += 101;
      setLives(now.current.lives);
      say(now.current.lives > 0 ? 'Here I am! Once more?' : 'Here I am!', wool.coral, 1500);
      await wait(1450);
      hat(which)?.lift(false);
      if (now.current.lives > 0) {
        await wait(260);
        void deal(n);
        return;
      }
      sound('lose');
      round.finish(n - 1);
      popUp(leave);
      await wait(330);
      act(n - 1 > (mine ?? 0) ? 'hooray' : 'idle');
    });
  });

  const rival = tagName(partner?.display_name);
  const body = useAnimatedStyle(() => {
    const p = perchAt(leave.value, x.value, ground, SIZE, width, height);
    return { opacity: seen.value, transform: [{ translateX: p.x }, { translateY: p.y }, { scale: s.value }] };
  });
  const shade = useAnimatedStyle(() => ({ opacity: leave.value > 0 ? 0 : seen.value * 0.6, transform: [{ translateX: x.value }, { scale: s.value }] }));

  const over = round.phase === 'over';
  const target = theirs !== null && round.score <= theirs ? `${rival}: ${theirs}` : mine !== null && round.score <= mine ? `Your best: ${mine}` : undefined;
  return (
    <View style={{ flex: 1 }}>
      <Room stage={stage} light={light} hour={hour} theme={cat.room} tilt={tilt} active={active} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -66, top: ground - 13, width: 142, height: 27 }, shade]}>
        <Image source={SHADOW} style={{ width: '100%', height: '100%' }} contentFit="fill" />
      </Animated.View>
      {over ? <Dim /> : null}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -SIZE * 0.4375, top: -SIZE * 0.9297, width: SIZE, height: SIZE, transformOrigin: ['43.75%', '92.97%', 0] }, body]}>
        <CatView size={SIZE} cue={cue} scarf={cat.scarf} light={catLight} active={active} night={night} />
      </Animated.View>
      {over
        ? null
        : Array.from({ length: hats }, (_, i) => (
            <Hat
              key={i}
              ref={(h) => {
                handles.current[i] = h;
              }}
              i={i}
              size={place.size}
              startX={i === 3 ? place.x(3) : layout(width, 3).x(i)}
              startUp={i === 1 && round.phase === 'ready'}
              falls={i === 3}
              y={ground + 4}
              z={front === i ? 12 : 10}
              night={night}
              ready={turn === 'guess' && round.phase === 'play'}
              onPress={() => guess(i)}
            />
          ))}
      {round.phase === 'ready' ? <Pressable style={StyleSheet.absoluteFill} onPress={start} accessibilityRole="button" accessibilityLabel="Start" /> : null}
      <Particles list={list} drop={drop} k={1} />
      {over ? null : (
        <GameTop insets={insets} right={round.phase === 'play' ? <Hearts n={lives} of={LIVES} /> : null}>
          {round.phase === 'play' ? <ScorePatch art="cozy1" value={round.score} note={target} tone={wool.sage} /> : null}
        </GameTop>
      )}
      <Shout shout={over ? null : shout} top={insets.top + 134} />
      {round.phase === 'ready' ? <ReadySign game="peek" field={field} how="She hides under a hat and the hats change places. Don’t blink, then tap the right one!" /> : null}
      {over ? <Results round={round} field={field} onAgain={start} /> : null}
    </View>
  );
}

type HatHandle = {
  set: (x: number, up: boolean) => void;
  /** `depth` 1 = passes in front, -1 = passes behind */
  slide: (x: number, ms: number, depth: number) => void;
  lift: (up: boolean) => void;
  wiggle: () => void;
};

function Hat({ ref, i, size, startX, startUp, falls, y, z, night, ready, onPress }: { ref: React.Ref<HatHandle>; i: number; size: number; startX: number; startUp: boolean; falls: boolean; y: number; z: number; night: number; ready: boolean; onPress: () => void }) {
  const x = useSharedValue(startX);
  const deep = useSharedValue(0);
  const up = useSharedValue(startUp ? 1 : 0);
  const turn = useSharedValue(0);
  const hop = useSharedValue(0);
  useImperativeHandle(
    ref,
    () => ({
      set: (to, raised) => {
        x.value = to;
        deep.value = 0;
        turn.value = 0;
        up.value = raised ? 1 : 0;
      },
      slide: (to, ms, depth) => {
        x.value = withTiming(to, { duration: ms, easing: Easing.inOut(Easing.quad) });
        if (depth) deep.value = withSequence(withTiming(depth, { duration: ms / 2, easing: Easing.out(Easing.sin) }), withTiming(0, { duration: ms / 2, easing: Easing.in(Easing.sin) }));
      },
      lift: (raise) => {
        up.value = raise ? withSpring(1, { stiffness: 190, damping: 13 }) : withTiming(0, { duration: 250, easing: Easing.in(Easing.quad) });
      },
      wiggle: () => {
        turn.value = withSequence(withTiming(1, { duration: 80 }), withRepeat(withSequence(withTiming(-1, { duration: 95 }), withTiming(1, { duration: 95 })), 2), withTiming(0, { duration: 110 }));
        hop.value = withSequence(withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 130, easing: Easing.in(Easing.quad) }));
      },
    }),
    [x, deep, up, turn, hop],
  );
  // waiting for a tap, the hats breathe a little
  const breath = useSharedValue(0);
  React.useEffect(() => {
    if (!ready) return;
    breath.value = withDelay(i * 130, withRepeat(withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => {
      cancelAnimation(breath);
      breath.value = withTiming(0, { duration: 120 });
    };
  }, [ready, i, breath]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y + deep.value * 17 - up.value * SIZE * 0.86 - hop.value * 9 },
      { rotate: `${turn.value * 6 + up.value * 9}deg` },
      { scaleX: (1 + deep.value * 0.09) * (1 + breath.value * 0.025) },
      { scaleY: (1 + deep.value * 0.09) * (1 - breath.value * 0.03) },
    ],
  }));
  const shade = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - Math.min(1, up.value) * 0.75), transform: [{ translateX: x.value }, { translateY: y + deep.value * 17 }, { scale: 1 + deep.value * 0.09 - up.value * 0.2 }] }));
  const art = `cozy${i % 3}` as ArtName;
  return (
    <Animated.View pointerEvents="box-none" entering={falls ? FadeIn.duration(260) : undefined} style={[StyleSheet.absoluteFill, { zIndex: z }]}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -size * 0.46, top: -size * 0.1, width: size * 0.95, height: size * 0.19 }, shade]}>
        <Image source={SHADOW} style={{ width: '100%', height: '100%' }} contentFit="fill" />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: -size * 0.449, top: -size * 0.968, width: size, height: size, transformOrigin: ['44.9%', '96.8%', 0] }, style]}>
        <Pressable onPress={onPress} disabled={!ready} accessibilityRole="button" accessibilityLabel={`Hat ${i + 1}`} hitSlop={{ top: 20, bottom: 24 }}>
          <Image source={ART[art]} style={{ width: size, height: size, opacity: 1 - night * 0.16 }} contentFit="contain" />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}
