import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeOut, FadeOutUp, SlideInDown, type SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { type EdgeInsets, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { ART, type ArtName } from '@/art';
import { FeltButton, Squish, TextLink } from '@/components/felt/controls';
import { Felt, Linen } from '@/components/felt/Felt';
import { Body, Heading, Small, Title } from '@/components/felt/text';
import { goHome, HomeButton } from '@/components/PageHead';
import type { Light } from '@/components/room/lighting';
import { english } from '@/lib/bidi';
import { useDaylight } from '@/lib/daylight';
import { friendlyError } from '@/lib/errors';
import { GAME_FISH, STITCH_FISH } from '@/lib/game';
import { clockText, gameOf, rivalry, scoreText, shownScore } from '@/lib/games';
import { buzz } from '@/lib/haptics';
import { useLiveCat, useToday } from '@/lib/hooks';
import { happened } from '@/lib/moments';
import { tagName } from '@/lib/people';
import { play as sound } from '@/lib/sound';
import { useStore } from '@/lib/store';
import type { Cat, GameId, GameResult } from '@/lib/types';
import { fonts, MEMBER_WOOL, useSkin, wool } from '@/theme';

/** Everything the little games share: the frame, the sign before a round and the card after it. */

// ------------------------------------------------------------ one round

export type Phase = 'ready' | 'play' | 'over';
type Save = { state: 'saving' | 'saved' | 'failed'; result: GameResult | null };

export function useRound(game: GameId, first: Phase = 'ready') {
  const [phase, setPhase] = useState<Phase>(first);
  const [score, setScore] = useState(0);
  const [save, setSave] = useState<Save | null>(null);
  const finishGame = useStore((s) => s.finishGame);

  const store = useCallback(
    (points: number) => {
      setSave({ state: 'saving', result: null });
      finishGame(game, points).then(
        (result) => {
          setSave({ state: 'saved', result });
          if (result.record) {
            sound('win');
            buzz('win');
          } else if (result.fish) sound('coin');
        },
        (e) => {
          setSave({ state: 'failed', result: null });
          useStore.getState().toast(friendlyError(e), 'bad');
        },
      );
    },
    [finishGame, game],
  );
  const start = useCallback(() => {
    setScore(0);
    setSave(null);
    setPhase('play');
  }, []);
  /** The round is over. Nothing is saved for an empty score. */
  const finish = useCallback(
    (points: number) => {
      setScore(points);
      setPhase('over');
      happened(game);
      if (points > 0) store(points);
      else setSave(null);
    },
    [game, store],
  );
  const retry = useCallback(() => store(score), [store, score]);
  return { game, phase, score, setScore, save, start, finish, retry };
}
export type Round = ReturnType<typeof useRound>;

// ------------------------------------------------------------ the frame

export type Field = { width: number; height: number; insets: EdgeInsets; cat: Cat; asleep: boolean; active: boolean; light: Light; hour: number; night: number; catLight: { amb: number[]; lamp: number[]; glow: number } };

/** Measures the screen, and makes sure she is well enough to play. */
export function GameScreen({ game, children }: { game: GameId; children: (field: Field) => React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(true);
  const cat = useStore((s) => s.cat);
  const live = useLiveCat(20_000);
  const { light, hour } = useDaylight();
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => setActive(false);
    }, []),
  );
  const catLight = useMemo(() => ({ amb: light.catAmb, lamp: light.catLamp, glow: light.night > 0.55 ? (light.night - 0.55) * 2.2 : 0 }), [light]);
  const unwell = !cat || !live || live.status !== 'ok';
  return (
    <View style={styles.fill} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} testID={`game-${game}`}>
      {unwell ? <NotNow game={game} away={live?.status === 'away'} name={cat?.name ?? 'She'} /> : height ? children({ width, height, insets, cat, asleep: live.asleep, active, light, hour, night: Math.min(1, light.night * 1.1), catLight }) : null}
    </View>
  );
}

function NotNow({ game, away, name }: { game: GameId; away: boolean; name: string }) {
  return (
    <Linen>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Felt radius={28} inset={8} style={{ padding: 26, gap: 12, alignItems: 'center' }}>
          <Image source={away ? ART.paw : ART.med} style={{ width: 78, height: 78 }} contentFit="contain" />
          <Heading style={{ textAlign: 'center' }}>{away ? `${english(name)} is out exploring` : `${english(name)} isn’t feeling well`}</Heading>
          <Body style={{ textAlign: 'center' }}>{away ? `Bring her home first, then come back for ${gameOf(game).name}.` : `Some medicine first, then ${gameOf(game).name}.`}</Body>
          <FeltButton label="Back to her room" onPress={goHome} style={{ alignSelf: 'stretch', marginTop: 4 }} />
        </Felt>
      </View>
    </Linen>
  );
}

/** Top row while playing: the way out, the score, and whatever belongs on the right. */
export function GameTop({ insets, children, right }: { insets: EdgeInsets; children?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View pointerEvents="box-none" style={[styles.top, { top: insets.top + 6 }]}>
      <View style={{ width: 92, alignItems: 'flex-start' }}>
        <HomeButton />
      </View>
      <View pointerEvents="none" style={{ flex: 1, alignItems: 'center' }}>
        {children}
      </View>
      <View pointerEvents="box-none" style={{ width: 92, alignItems: 'flex-end' }}>
        {right}
      </View>
    </View>
  );
}

/** The score on a felt patch. It bounces every time it changes. */
export function ScorePatch({ art, value, note, tone }: { art: ArtName; value: number | string; note?: string; tone?: string }) {
  const s = useSkin();
  const bump = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    bump.value = withSequence(withTiming(1.13, { duration: 70 }), withSpring(1, { stiffness: 260, damping: 11 }));
  }, [value, bump]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  return (
    <Animated.View style={[{ alignItems: 'center' }, pop]} accessible accessibilityLabel={`Score ${value}`}>
      <Felt radius={22} inset={4.5} thick={2.5} stitch={tone} style={styles.score}>
        <Image source={ART[art]} style={{ width: 34, height: 34 }} contentFit="contain" />
        <Text style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 36, color: s.ink, minWidth: 26, textAlign: 'center' }} maxFontSizeMultiplier={1}>
          {value}
        </Text>
      </Felt>
      {note ? (
        <View style={styles.scoreNote}>
          <Text style={styles.scoreNoteText} numberOfLines={1} maxFontSizeMultiplier={1}>
            {note}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

export function Hearts({ n, of }: { n: number; of: number }) {
  return (
    <Felt radius={18} inset={4} thick={2.5} style={styles.hearts} accessible accessibilityLabel={`${n} of ${of} hearts left`}>
      {Array.from({ length: of }, (_, i) => (
        <Animated.View key={`${i}-${i < n}`} entering={i < n ? ZoomIn.springify().damping(9) : FadeIn}>
          <Image source={ART.heart} style={{ width: 21, height: 21, opacity: i < n ? 1 : 0.22 }} contentFit="contain" />
        </Animated.View>
      ))}
    </Felt>
  );
}

// ------------------------------------------------------------ you and your partner

function useStanding(game: GameId) {
  const today = useToday();
  const { scores, members, userId } = useStore(useShallow((s) => ({ scores: s.scores, members: s.members, userId: s.userId })));
  const of = (id?: string) => shownScore(game, scores.find((x) => x.game === game && x.user_id === id), today);
  const partner = members.find((m) => m.user_id !== userId);
  return { mine: of(userId ?? undefined), theirs: partner ? of(partner.user_id) : null, partner, fresh: scores.find((x) => x.game === game && x.user_id === userId)?.day !== today };
}
export { useStanding };

export function Standing({ game }: { game: GameId }) {
  const s = useSkin();
  const { mine, theirs, partner } = useStanding(game);
  const chip = (who: string, score: number | null, color: string, best: boolean) => (
    <View style={[styles.chip, { backgroundColor: s.night ? 'rgba(20,12,36,0.30)' : 'rgba(226,150,90,0.15)' }]}>
      {best ? <Image source={ART.rosette} style={{ position: 'absolute', right: -8, top: -13, width: 32, height: 32 }} contentFit="contain" /> : null}
      <Text style={{ fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color }} numberOfLines={1} maxFontSizeMultiplier={1.1}>
        {who}
      </Text>
      <Text style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 27, color: s.ink }} maxFontSizeMultiplier={1.05}>
        {score === null ? '–' : game === 'stitch' ? clockText(score) : score}
      </Text>
    </View>
  );
  const lead = mine !== null && theirs !== null && mine !== theirs ? ((game === 'stitch' ? mine < theirs : mine > theirs) ? 'me' : 'them') : null;
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignSelf: 'stretch' }}>
      {chip(game === 'stitch' ? 'You, today' : 'Your best', mine, s.night ? '#FFC9A0' : MEMBER_WOOL[0].deep, lead === 'me')}
      {partner ? chip(tagName(partner.display_name), theirs, s.night ? '#BFDDF0' : MEMBER_WOOL[1].deep, lead === 'them') : null}
    </View>
  );
}

// ------------------------------------------------------------ before and after

/** A felt sign on two threads: what the game is, and who is winning. */
export function ReadySign({ game, how, field, hint = 'Tap to start' }: { game: GameId; how: string; field: Field; hint?: string }) {
  const s = useSkin();
  const { mine, theirs, partner, fresh } = useStanding(game);
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 760, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(t);
  }, [t]);
  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: 1 + t.value * 0.07 }, { rotate: `${(t.value - 0.5) * 1.6}deg` }] }));
  const line = partner ? rivalry(game, mine, theirs, partner.display_name) : '';
  const fish = game === 'stitch' ? STITCH_FISH : GAME_FISH;
  return (
    <>
      <Animated.View pointerEvents="none" entering={FadeIn.duration(260)} exiting={FadeOutUp.duration(200)} style={[styles.sign, { top: field.insets.top + 66 }]}>
        <View style={[styles.rope, { left: '24%' }]} />
        <View style={[styles.rope, { right: '24%' }]} />
        <Felt radius={28} inset={8} thick={3.5} style={{ paddingHorizontal: 24, paddingVertical: 20, gap: 10, alignItems: 'center' }}>
          <Title style={{ fontSize: 27, lineHeight: 34, textAlign: 'center' }}>{gameOf(game).name}</Title>
          <Body style={{ textAlign: 'center', color: s.ink2 }}>{how}</Body>
          <Standing game={game} />
          {line ? <Small style={{ textAlign: 'center' }}>{line}</Small> : null}
          {fresh ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Image source={ART.coin} style={{ width: 20, height: 20 }} contentFit="contain" />
              <Small style={{ color: s.night ? '#FFD9A0' : wool.butterDeep }}>+{fish} fish for today’s first round</Small>
            </View>
          ) : null}
          {field.asleep ? <Small style={{ textAlign: 'center' }}>Shh, she’s asleep. This is her dream.</Small> : null}
        </Felt>
      </Animated.View>
      <Animated.View pointerEvents="none" entering={FadeIn.delay(350)} exiting={FadeOut.duration(120)} style={[styles.hint, { bottom: Math.max(field.insets.bottom + 20, 40) }]}>
        <Animated.View style={pulse}>
          <Felt color={wool.orange} radius={24} inset={5} thick={3} stitch="#FFE3C4" style={{ paddingHorizontal: 26, paddingVertical: 12 }}>
            <Text style={{ fontFamily: fonts.display, fontSize: 19, lineHeight: 26, color: '#FFFFFF', textShadowColor: 'rgba(80,30,8,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 }} maxFontSizeMultiplier={1.1}>
              {hint}
            </Text>
          </Felt>
        </Animated.View>
      </Animated.View>
    </>
  );
}

const PRAISE: Record<GameId, readonly string[]> = {
  tower: ['Good hop!', 'What a view!', 'So high up!'],
  snacks: ['Yummy!', 'Round belly!', 'What a feast!'],
  peek: ['Good eyes!', 'Found me!', 'You never blink!'],
  stitch: ['All sewn up!', 'So neat!', 'Beautiful!'],
};

/** Where the card with the result starts, from the top. The kitten looks over its edge. */
export function cardTop(height: number) {
  'worklet';
  return Math.round(Math.max(196, height * 0.335));
}

/** The card after a round. `extra` replaces the second line of buttons. */
export function Results({ round, field, onAgain, again = 'Play again', headline }: { round: Round; field: Field; onAgain: () => void; again?: string; headline?: string }) {
  const s = useSkin();
  const { game, score, save } = round;
  const { mine, theirs, partner } = useStanding(game);
  // whoever was tapping like mad shouldn't press a button by accident
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setArmed(true), 650);
    return () => clearTimeout(id);
  }, []);
  const res = save?.result;
  const record = !!res?.record;
  const title = headline ?? (record ? 'New best!' : score > 0 ? PRAISE[game][score % PRAISE[game].length] : 'Oops!');
  const line = partner ? rivalry(game, mine, theirs, partner.display_name) : '';
  return (
    <Animated.View entering={SlideInDown.duration(380).easing(Easing.out(Easing.back(1.1)))} style={[styles.results, { top: cardTop(field.height), maxHeight: field.height - cardTop(field.height) - field.insets.bottom - 10 }]}>
      <Felt radius={30} inset={8} thick={4} style={{ padding: 22, paddingTop: 20, gap: 10, alignItems: 'center' }}>
        {record ? (
          <Animated.View entering={ZoomIn.delay(200).springify().damping(9)} style={{ position: 'absolute', right: 8, top: -30 }}>
            <Image source={ART.rosette} style={{ width: 82, height: 82 }} contentFit="contain" />
          </Animated.View>
        ) : null}
        <Heading style={{ fontSize: 19, lineHeight: 25, textAlign: 'center', color: record ? (s.night ? '#FFC9A8' : wool.coralDeep) : s.ink2 }}>{title}</Heading>
        <Text style={{ fontFamily: fonts.display, fontSize: 38, lineHeight: 48, color: s.ink, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.05}>
          {scoreText(game, score)}
        </Text>
        <Standing game={game} />
        {line ? <Small style={{ textAlign: 'center' }}>{line}</Small> : null}
        <View style={{ minHeight: 30, justifyContent: 'center' }}>
          {save?.state === 'saving' ? (
            <ActivityIndicator color={s.ink3} />
          ) : save?.state === 'failed' ? (
            <TextLink label="Not saved yet. Try again" onPress={round.retry} />
          ) : res?.fish ? (
            <Animated.View entering={ZoomIn.springify().damping(10)} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Image source={ART.coin} style={{ width: 27, height: 27 }} contentFit="contain" />
              <Text style={{ fontFamily: fonts.display, fontSize: 17, lineHeight: 23, color: s.night ? '#FFD9A0' : wool.butterDeep }}>+{res.fish} fish</Text>
            </Animated.View>
          ) : (
            <Small style={{ textAlign: 'center' }}>{score > 0 ? 'Today’s fish are already in the jar. This one was for fun!' : 'It gets easier. Promise!'}</Small>
          )}
        </View>
        <View style={{ alignSelf: 'stretch', marginTop: 2 }} pointerEvents={armed ? 'auto' : 'none'}>
          <FeltButton label={again} onPress={onAgain} />
          <TextLink label="Back to her room" onPress={goHome} />
        </View>
      </Felt>
    </Animated.View>
  );
}

/** Dims the game behind the card. */
export function Dim() {
  return <Animated.View pointerEvents="none" entering={FadeIn.duration(260)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(42,22,14,0.42)' }]} />;
}

/**
 * Where she goes when a round ends: `leave` 0 = playing, 0..1 = ducks out of the picture,
 * 1..2 = pops up behind the card. Returns null while she still belongs to the game.
 */
export function perchAt(leave: number, x: number, y: number, size: number, width: number, height: number): { x: number; y: number } {
  'worklet';
  if (leave < 1) return { x, y: y + leave * leave * (height - y + size) };
  const p = leave - 1;
  return { x: width / 2, y: cardTop(height) + size * (0.31 + (1 - p) * 0.72) };
}

export function popUp(leave: SharedValue<number>) {
  leave.value = withSequence(withTiming(1, { duration: 200, easing: Easing.in(Easing.quad) }), withTiming(1.001, { duration: 160 }), withSpring(2, { stiffness: 150, damping: 13 }));
}

// ------------------------------------------------------------ shouts

export type ShoutText = { id: number; text: string; tone: string };

/** Short cheers in the middle of a game. */
export function useShout(ms = 1050) {
  const [shout, setShout] = useState<ShoutText | null>(null);
  const n = useRef(0);
  const off = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback(
    (text: string, tone: string = wool.coral, hold = ms) => {
      n.current += 1;
      setShout({ id: n.current, text, tone });
      if (off.current) clearTimeout(off.current);
      off.current = setTimeout(() => setShout(null), hold);
    },
    [ms],
  );
  useEffect(
    () => () => {
      if (off.current) clearTimeout(off.current);
    },
    [],
  );
  return { shout, say };
}

export function Shout({ shout, top }: { shout: ShoutText | null; top: number }) {
  if (!shout) return null;
  return (
    <View pointerEvents="none" style={[styles.shout, { top }]}>
      <Animated.View key={shout.id} entering={ZoomIn.springify().damping(11).stiffness(260)} exiting={FadeOut.duration(160)}>
        <Felt color={shout.tone} radius={20} inset={4.5} thick={2.5} stitch="rgba(255,255,255,0.75)" style={{ paddingHorizontal: 18, paddingVertical: 8 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 25, color: '#FFFFFF', textShadowColor: 'rgba(80,30,8,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 }} maxFontSizeMultiplier={1.05}>
            {shout.text}
          </Text>
        </Felt>
      </Animated.View>
    </View>
  );
}

/** A small round button in a corner of a game (hint, start over). */
export function CornerButton({ art, label, onPress }: { art: ArtName; label: string; onPress: () => void }) {
  const s = useSkin();
  return (
    <Squish onPress={onPress} accessibilityLabel={label} hitSlop={6}>
      <Felt radius={20} inset={4} thick={2.5} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingLeft: 10, paddingRight: 15, height: 46 }}>
        <Image source={ART[art]} style={{ width: 28, height: 28 }} contentFit="contain" />
        <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 19, color: s.ink }} maxFontSizeMultiplier={1.1}>
          {label}
        </Text>
      </Felt>
    </Squish>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'flex-start', zIndex: 20 },
  score: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 52, paddingLeft: 12, paddingRight: 16 },
  scoreNote: { marginTop: 5, borderRadius: 11, paddingHorizontal: 10, height: 22, justifyContent: 'center', backgroundColor: 'rgba(66,36,20,0.62)', maxWidth: 190 },
  scoreNoteText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: '#FFF3E2' },
  hearts: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 42, paddingHorizontal: 11, marginTop: 4 },
  chip: { flex: 1, borderRadius: 18, paddingVertical: 7, paddingHorizontal: 12, alignItems: 'center' },
  sign: { position: 'absolute', left: 26, right: 26, zIndex: 12, maxWidth: 420, alignSelf: 'center' },
  rope: { position: 'absolute', top: -220, height: 226, width: 2.5, borderRadius: 2, backgroundColor: '#F3D3AE', boxShadow: '1px 0px 1px rgba(60,28,12,0.3)' },
  hint: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 12 },
  results: { position: 'absolute', left: 16, right: 16, zIndex: 40, maxWidth: 420, alignSelf: 'center' },
  shout: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 15 },
});
