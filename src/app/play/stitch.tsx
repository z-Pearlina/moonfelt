import { Image } from 'expo-image';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, FadeIn, type SharedValue, SlideInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { ART } from '@/art';
import { CatView, type Cue, type Look } from '@/components/cat/CatView';
import { FRAME } from '@/components/cat/shader';
import { FeltButton, TextLink } from '@/components/felt/controls';
import { Felt, Linen } from '@/components/felt/Felt';
import { Heading, Small } from '@/components/felt/text';
import { Particles, useParticles } from '@/components/home/Particles';
import { goHome } from '@/components/PageHead';
import { useHandler, useTimers } from '@/components/play/handler';
import { cardTop, CornerButton, Dim, type Field, GameScreen, GameTop, Results, ScorePatch, Shout, useRound, useShout, useStanding } from '@/components/play/shell';
import { clockText } from '@/lib/games';
import { buzz } from '@/lib/haptics';
import { useToday } from '@/lib/hooks';
import { happened } from '@/lib/moments';
import { tagName } from '@/lib/people';
import { setPrefs, usePrefs } from '@/lib/prefs';
import { dailyPuzzle, extraPuzzle, isSolved, moveTo, type Puzzle } from '@/lib/puzzle';
import { hash, pick } from '@/lib/seed';
import { note, play as sound } from '@/lib/sound';
import { fonts, mixHex, useSkin, wool } from '@/theme';

export default function StitchScreen() {
  return <GameScreen game="stitch">{(field) => <Hoop field={field} />}</GameScreen>;
}

const SIZE = 204;
/** seconds added when she helps */
const HELP = 10;
const THREADS = [wool.coral, wool.blue, wool.sage, wool.orange, wool.lavender, wool.butter, wool.pink];
const DIGITS = [wool.coralDeep, wool.blueDeep, wool.orangeDeep, wool.sageDeep, '#7A5FA3', wool.butterDeep];

/** The same pattern for both partners, every day a new one. She watches over the edge. */
function Hoop({ field }: { field: Field }) {
  const { width, height, insets, cat, active, night, catLight } = field;
  const s = useSkin();
  const today = useToday();
  const round = useRound('stitch', 'play');
  const { mine, theirs, partner } = useStanding('stitch');
  const solved = usePrefs((p) => p.puzzles);
  const { shout, say } = useShout(1400);
  const { after, clear } = useTimers();
  const { list, spawn, drop } = useParticles();

  // today's pattern first; whoever has sewn it gets as many others as they like
  const [day] = useState(today);
  const [extra, setExtra] = useState<number | null>(() => (mine === null ? null : solved));
  const puzzle = useMemo(() => (extra === null ? dailyPuzzle(day) : extraPuzzle(extra)), [extra, day]);
  const thread = pick(THREADS, hash(extra === null ? `thread:${day}` : `thread:${extra}`));
  const [trail, setTrail] = useState<readonly number[]>([]);
  const [done, setDone] = useState(false);
  const [card, setCard] = useState(false);
  const [above, setAbove] = useState(false);

  // ------------------------------------------------------------ measures
  const top = insets.top + 6 + 52 + SIZE * 0.58;
  const pad = 15;
  const room = height - top - Math.max(insets.bottom, 12) - 98;
  const cell = Math.floor(Math.min((Math.min(width, 520) - 24 - pad * 2) / puzzle.w, (room - pad * 2) / puzzle.h, 78));
  const w = cell * puzzle.w;
  const h = cell * puzzle.h;
  const boardTop = top + Math.max(0, Math.min(58, (room - h - pad * 2) * 0.5));
  const left = (width - w) / 2;

  // ------------------------------------------------------------ the clock only runs while you look at it
  const spent = useRef(0);
  const [shown, setShown] = useState(0);
  const running = active && trail.length > 0 && !done;
  useEffect(() => {
    if (!running) return;
    let last = Date.now();
    const id = setInterval(() => {
      const t = Date.now();
      spent.current += Math.min(1000, t - last);
      last = t;
      setShown(Math.floor(spent.current / 1000));
    }, 200);
    return () => clearInterval(id);
  }, [running]);

  // ------------------------------------------------------------ her
  const look = useSharedValue<Look>({ on: 0, x: 0, y: 0 });
  const cue = useSharedValue<Cue>({ mood: 'idle', key: 0 });
  const duck = useSharedValue(0);
  const act = (mood: Cue['mood']) => {
    cue.value = { mood, key: cue.value.key + 1 };
  };
  const rest = cardTop(height) + SIZE * 0.31;
  const seat = boardTop + SIZE * 0.31;
  const body = useAnimatedStyle(() => {
    const p = duck.value;
    const y = p < 1 ? seat + p * SIZE * 0.74 : rest + (2 - p) * SIZE * 0.72;
    return { transform: [{ translateX: width / 2 }, { translateY: y }] };
  });

  // ------------------------------------------------------------ sewing
  const wave = useSharedValue(0);
  const win = () => {
    setDone(true);
    look.value = { on: 0, x: 0, y: 0 };
    act('hooray');
    buzz('win');
    for (let i = 0; i < 8; i++) after(i * 75, () => note(i));
    wave.value = 0;
    wave.value = withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) });
    for (let i = 0; i < 5; i++) after(120 + i * 130, () => spawn('star', left + w * (0.15 + 0.175 * i), boardTop + pad + h * (0.3 + 0.35 * ((i * 0.618) % 1)), 4));
    say(extra === null ? 'All sewn up!' : 'So neat!', wool.sageDeep);
    after(1750, () => {
      if (extra === null) round.finish(Math.max(1, Math.round(spent.current / 1000)));
      else {
        setPrefs({ puzzles: extra + 1 });
        happened('stitch');
        setCard(true);
      }
      duck.value = withSequence(withTiming(1, { duration: 200, easing: Easing.in(Easing.quad) }), withTiming(1.001, { duration: 200 }), withSpring(2, { stiffness: 150, damping: 13 }));
      after(300, () => setAbove(true));
    });
  };

  const sew = (next: readonly number[]) => {
    if (done || next === trail) return;
    setTrail(next);
    if (next.length > trail.length) {
      const cellNow = next[next.length - 1];
      const stop = puzzle.stops.indexOf(cellNow);
      if (stop > 0) {
        note(Math.min(7, stop));
        buzz();
        spawn('star', left + ((cellNow % puzzle.w) + 0.5) * cell, boardTop + pad + (Math.floor(cellNow / puzzle.w) + 0.5) * cell, 3);
      } else sound('tick');
    } else sound('swish');
    if (isSolved(puzzle, next)) win();
  };
  const touch = useHandler((at: number) => sew(moveTo(puzzle, trail, at)));

  const again = () => {
    sound('swish');
    setTrail([]);
  };
  /** She shows the next three holes. */
  const help = () => {
    if (done) return;
    let keep = 0;
    while (keep < trail.length && trail[keep] === puzzle.solution[keep]) keep += 1;
    const next = puzzle.solution.slice(0, Math.min(puzzle.solution.length, keep + 3));
    if (extra === null) {
      spent.current += HELP * 1000;
      setShown(Math.floor(spent.current / 1000));
    }
    act('meow');
    after(760, () => act('idle'));
    sound('mew');
    say(extra === null ? `Like this! +${HELP} seconds` : 'Like this!', wool.orange);
    sew(next);
  };

  const next = () => {
    clear();
    setExtra(extra === null ? solved : extra + 1);
    setTrail([]);
    setDone(false);
    setCard(false);
    setAbove(false);
    spent.current = 0;
    setShown(0);
    cancelAnimation(wave);
    wave.value = 0;
    cancelAnimation(duck);
    duck.value = 0;
    act('idle');
    round.start();
  };

  // ------------------------------------------------------------ the finger
  const last = useSharedValue(-1);
  const { w: cols, h: rows } = puzzle;
  const drag = usePanGesture({
    minDistance: 0,
    shouldCancelWhenOutside: false,
    onBegin: (e) => {
      'worklet';
      last.value = -1;
      const c = cellAt(e.x, e.y, cell, cols, rows, 0.5);
      if (c >= 0) {
        last.value = c;
        scheduleOnRN(touch, c);
      }
    },
    onUpdate: (e) => {
      'worklet';
      look.value = { on: 1, x: 560 + ((left + e.x - width / 2) * FRAME) / SIZE, y: 1190 + ((boardTop + pad + e.y - seat) * FRAME) / SIZE };
      const c = cellAt(e.x, e.y, cell, cols, rows, 0.43);
      if (c < 0 || c === last.value) return;
      last.value = c;
      scheduleOnRN(touch, c);
    },
    onFinalize: () => {
      'worklet';
      look.value = { on: 0, x: 0, y: 0 };
    },
  });

  const over = round.phase === 'over' || card;
  const rival = tagName(partner?.display_name);
  const line = extra === null ? (theirs !== null ? `${rival}: ${clockText(theirs)}` : undefined) : mine !== null ? `Today’s: ${clockText(mine)}` : undefined;
  return (
    <Linen>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -SIZE * 0.4375, top: -SIZE * 0.9297, width: SIZE, height: SIZE, zIndex: above ? 30 : 1 }, body]}>
        <CatView size={SIZE} cue={cue} look={look} scarf={cat.scarf} light={catLight} active={active} night={night} />
      </Animated.View>

      <View style={{ position: 'absolute', left: left - pad, top: boardTop, zIndex: 2 }}>
        <Felt radius={26} inset={6} thick={4} stitch={mixHex(thread, '#FFFFFF', 0.1)} color={s.night ? s.felt : '#FFF8EC'} style={{ padding: pad }}>
          <GestureDetector gesture={drag}>
            <View collapsable={false} style={{ width: w, height: h }} accessible accessibilityLabel={`Pattern with ${puzzle.w * puzzle.h} holes and ${puzzle.stops.length} beads. ${trail.length} sewn.`}>
              <Board puzzle={puzzle} trail={trail} cell={cell} thread={thread} wave={wave} />
            </View>
          </GestureDetector>
        </Felt>
      </View>

      <View style={[styles.foot, { top: boardTop + h + pad * 2 + 14 }]} pointerEvents="box-none">
        {trail.length < 2 && !done ? (
          <Animated.View entering={FadeIn.delay(200)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 8 }}>
            <Small style={{ flex: 1 }}>Start at bead 1. Pull the thread through every hole and take the beads in order.</Small>
            <CornerButton art="paw" label="Help me" onPress={help} />
          </Animated.View>
        ) : (
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 14 }}>
            <CornerButton art="spool_o" label="Start over" onPress={again} />
            <CornerButton art="paw" label="Help me" onPress={help} />
          </View>
        )}
      </View>

      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 5 }]}>
        <Particles list={list} drop={drop} k={1} />
      </View>
      {over ? null : (
        <GameTop insets={insets}>
          <ScorePatch art="hoop" value={extra === null ? clockText(shown) : `No. ${extra + 1}`} note={line} tone={thread} />
        </GameTop>
      )}
      <Shout shout={over ? null : shout} top={boardTop + pad + h / 2 - 22} />
      {over ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 20 }]}>
          <Dim />
        </View>
      ) : null}
      {round.phase === 'over' ? <Results round={round} field={field} onAgain={next} again="Another pattern" headline="All sewn up!" /> : null}
      {card && extra !== null ? (
        <Animated.View entering={SlideInDown.duration(380).easing(Easing.out(Easing.back(1.1)))} style={[styles.card, { top: cardTop(height) }]}>
          <Felt radius={30} inset={8} thick={4} style={{ padding: 24, gap: 10, alignItems: 'center' }}>
            <Heading style={{ color: s.ink2 }}>So neat!</Heading>
            <Text style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 42, color: s.ink }} maxFontSizeMultiplier={1.05}>
              Pattern No. {extra + 1}
            </Text>
            <Small style={{ textAlign: 'center' }}>Sewn just for fun. Tomorrow there is a new one to race for.</Small>
            <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
              <FeltButton label="Next pattern" onPress={next} />
              <TextLink label="Back to her room" onPress={goHome} />
            </View>
          </Felt>
        </Animated.View>
      ) : null}
    </Linen>
  );
}

/** The hole under a finger, or -1 between two holes (`slack` 0.5 = the whole square counts). */
function cellAt(x: number, y: number, cell: number, cols: number, rows: number, slack: number) {
  'worklet';
  const cx = Math.floor(x / cell);
  const cy = Math.floor(y / cell);
  if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return -1;
  if (Math.abs(x / cell - cx - 0.5) > slack || Math.abs(y / cell - cy - 0.5) > slack) return -1;
  return cy * cols + cx;
}

const Board = memo(function Board({ puzzle, trail, cell, thread, wave }: { puzzle: Puzzle; trail: readonly number[]; cell: number; thread: string; wave: SharedValue<number> }) {
  const { w, h, stops } = puzzle;
  const place = (c: number) => [((c % w) + 0.5) * cell, (Math.floor(c / w) + 0.5) * cell] as const;
  const d = trail.map((c, i) => `${i ? 'L' : 'M'}${place(c).join(' ')}`).join('') + (trail.length === 1 ? 'h0.01' : '');
  const thick = Math.max(11, cell * 0.235);
  const deep = mixHex(thread, '#5A2412', 0.34);
  const reached = stops.filter((c) => trail.includes(c)).length;
  const end = trail.length ? place(trail[trail.length - 1]) : null;
  const before = trail.length > 1 ? place(trail[trail.length - 2]) : null;
  const angle = end && before ? Math.atan2(end[1] - before[1], end[0] - before[0]) : -0.7;
  const needle = cell * 1.05;
  const finished = trail.length === w * h;
  return (
    <>
      {Array.from({ length: w * h }, (_, c) => (
        <Hole key={c} c={c} at={trail.indexOf(c)} of={w * h} cols={w} cell={cell} thread={thread} wave={wave} />
      ))}
      <Svg pointerEvents="none" width={w * cell} height={h * cell} style={StyleSheet.absoluteFill}>
        {d ? (
          <>
            <Path d={d} transform="translate(0 2.6)" stroke="#3A1E0E" strokeOpacity={0.2} strokeWidth={thick + 1.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={d} stroke={deep} strokeWidth={thick + 1.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={d} stroke={thread} strokeWidth={thick - 1.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d={d} stroke={mixHex(thread, '#FFFFFF', 0.5)} strokeOpacity={0.6} strokeWidth={thick - 4.5} strokeDasharray={[1.5, 3.9]} strokeLinejoin="round" fill="none" />
          </>
        ) : null}
      </Svg>
      {stops.map((c, i) => (
        <Bead key={c} n={i + 1} x={place(c)[0]} y={place(c)[1]} size={cell * 0.7} on={i < reached} next={i === reached} />
      ))}
      {end && !finished ? (
        <Image
          pointerEvents="none"
          source={ART.needle}
          style={{ position: 'absolute', width: needle, height: needle, left: end[0] - needle / 2 + Math.cos(angle) * needle * 0.5, top: end[1] - needle / 2 + Math.sin(angle) * needle * 0.5, transform: [{ rotate: `${angle}rad` }] }}
          contentFit="contain"
        />
      ) : null}
    </>
  );
});

const Hole = memo(function Hole({ c, at, of, cols, cell, thread, wave }: { c: number; at: number; of: number; cols: number; cell: number; thread: string; wave: SharedValue<number> }) {
  // a wave runs along the thread when the pattern is finished
  const style = useAnimatedStyle(() => {
    const p = at < 0 || wave.value === 0 ? 0 : Math.max(0, 1 - Math.abs(wave.value * 1.25 - at / of - 0.12) * 7);
    return { opacity: at < 0 ? 0 : 0.17 + p * 0.55, transform: [{ scale: 0.92 + p * 0.12 }] };
  });
  const size = Math.max(7, cell * 0.15);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: (c % cols) * cell, top: Math.floor(c / cols) * cell, width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ position: 'absolute', width: cell, height: cell, borderRadius: cell * 0.26, backgroundColor: thread }, style]} />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(112,72,46,0.42)', boxShadow: 'inset 0px 1.5px 2px rgba(60,28,10,0.55)' }} />
    </View>
  );
});

function Bead({ n, x, y, size, on, next }: { n: number; x: number; y: number; size: number; on: boolean; next: boolean }) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!next) {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 140 });
      return;
    }
    pulse.value = withRepeat(withTiming(1, { duration: 620, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(pulse);
  }, [next, pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.13 }] }));
  return (
    <Animated.View pointerEvents="none" entering={ZoomIn.delay(50 * n).springify()} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size }}>
      <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
        <View style={{ position: 'absolute', width: size * 0.86, height: size * 0.86, borderRadius: size * 0.24, boxShadow: '0px 2px 4px rgba(84,42,18,0.42)' }} />
        <Image source={ART.bead} style={{ position: 'absolute', width: size * 1.5, height: size * 1.5 }} contentFit="contain" />
        {on ? <View style={{ position: 'absolute', width: size * 0.9, height: size * 0.9, borderRadius: size * 0.25, backgroundColor: 'rgba(255,206,110,0.38)' }} /> : null}
        <Text style={{ fontFamily: fonts.display, fontSize: size * 0.56, lineHeight: size * 0.76, color: DIGITS[(n - 1) % DIGITS.length] }} maxFontSizeMultiplier={1}>
          {n}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  foot: { position: 'absolute', left: 12, right: 12, minHeight: 46, justifyContent: 'center', zIndex: 3 },
  card: { position: 'absolute', left: 16, right: 16, zIndex: 40, maxWidth: 420, alignSelf: 'center' },
});
