import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, LinearTransition, type SharedValue, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useIsFocused } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';

import { ART, type ArtName } from '@/art';
import { AddQuestSheet } from '@/components/AddQuestSheet';
import { CatView } from '@/components/cat/CatView';
import type { CatMood } from '@/components/cat/director';
import { FeltButton, Segmented, Squish } from '@/components/felt/controls';
import { Felt, Linen, Seam } from '@/components/felt/Felt';
import { ask } from '@/components/felt/overlays';
import { Body, Small, Strong } from '@/components/felt/text';
import { PageHead } from '@/components/PageHead';
import { english } from '@/lib/bidi';
import { friendlyError } from '@/lib/errors';
import { buzz } from '@/lib/haptics';
import { type QuestView, useQuestViews, useStreak, useToday } from '@/lib/hooks';
import { happened } from '@/lib/moments';
import { tagName, theirName } from '@/lib/people';
import { play } from '@/lib/sound';
import { memberName, useStore } from '@/lib/store';
import { addDays } from '@/lib/time';
import { fonts, MEMBER_WOOL, useSkin, wool } from '@/theme';

const PRESETS = ['Drink 8 glasses of water', 'Read 20 pages', 'Study for one hour', '30 minute walk', 'Call family', 'Tidy my room'];
const BUTTONS: ArtName[] = ['btn_orange', 'btn_blue'];
const FLAGS: ArtName[] = ['flag_c', 'flag_o', 'flag_s', 'flag_b', 'flag_c', 'flag_o', 'flag_s'];

export default function QuestsScreen() {
  const insets = useSafeAreaInsets();
  const foot = Math.max(insets.bottom, 10);
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const skin = useSkin();
  const { cat, members, userId, completions, completeQuest, undoQuest, deleteQuest, toast } = useStore(
    useShallow((s) => ({
      cat: s.cat,
      members: s.members,
      userId: s.userId,
      completions: s.completions,
      completeQuest: s.completeQuest,
      undoQuest: s.undoQuest,
      deleteQuest: s.deleteQuest,
      toast: s.toast,
    })),
  );
  const views = useQuestViews();
  const today = useToday();
  const { streak, keptToday } = useStreak();
  const [filter, setFilter] = useState<'all' | 'me' | 'partner'>('all');
  const [sheet, setSheet] = useState<{ open: boolean; preset?: string; n: number }>({ open: false, n: 0 });
  const [cheer, setCheer] = useState<{ mood: CatMood; key: number } | null>(null);
  const cheerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const partner = members.find((m) => m.user_id !== userId);
  useEffect(() => () => { if (cheerTimer.current) clearTimeout(cheerTimer.current); }, []);

  const shown = useMemo(() => {
    const list = views.filter((q) => (filter === 'all' ? true : filter === 'me' ? q.mine : !q.mine));
    return [...list.filter((q) => !q.doneToday), ...list.filter((q) => q.doneToday)];
  }, [views, filter]);

  const done = views.filter((q) => q.doneToday).length;
  const whoDid = new Set(completions.filter((c) => c.day === today).map((c) => c.user_id));
  const streakLine = keptToday
    ? members.length > 1
      ? 'You both did a quest today. The thread holds!'
      : 'You did a quest today. The thread holds!'
    : !whoDid.has(userId ?? '')
      ? members.length > 1
        ? 'One quest each today keeps the thread unbroken'
        : 'One quest today keeps the thread unbroken'
      : `Waiting for ${theirName(partner?.display_name)} to do one too`;

  const celebrate = () => {
    if (cheerTimer.current) clearTimeout(cheerTimer.current);
    setCheer((c) => ({ mood: 'yum', key: (c?.key ?? 0) + 1 }));
    cheerTimer.current = setTimeout(() => setCheer(null), 2000);
  };

  const toggle = async (q: QuestView) => {
    if (!q.mine) {
      toast(`Only ${memberName({ members, userId }, q.owner_id)} can sew this one on`);
      return;
    }
    try {
      if (q.doneToday) {
        await undoQuest(q);
        return;
      }
      buzz('win');
      play('sew');
      celebrate();
      const res = await completeQuest(q);
      happened('quest');
      if (res) {
        play(res.bonus > 0 ? 'chime' : 'coin');
        if (res.reward > 0) toast(`+${res.reward} fish for ${cat?.name ?? 'your cat'}`, 'fish');
        else toast('Done! (Fish limit reached for today)', 'info');
        if (res.bonus > 0) setTimeout(() => toast(`${res.streak}-day streak! +${res.bonus} bonus fish`, 'fish'), 900);
      }
    } catch (e) {
      toast(friendlyError(e), 'bad');
    }
  };

  const remove = async (q: QuestView) => {
    const ok = await ask({ title: 'Unpick this quest?', body: `“${q.title}” will be removed for both of you.`, ok: 'Remove it', cancel: 'Keep it', danger: true });
    if (ok) deleteQuest(q.id).catch((e) => toast(friendlyError(e), 'bad'));
  };

  const catS = 230;
  const header = (
    <View>
      <PageHead title="Quests" />
      <View style={{ height: 112 }}>
        <View style={{ paddingTop: 14, maxWidth: width - 214 }}>
          <Small>Every one you finish buys {cat?.name ?? 'your cat'} fish</Small>
        </View>
        {/* she peeks over the card and cheers you on */}
        {cat && cat.status !== 'away' ? (
          <View pointerEvents="none" style={{ position: 'absolute', right: 26, bottom: -3, width: 150, height: 150, borderBottomRightRadius: 80, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: -26, top: 6 }}>
              <CatView size={catS} mood={cheer?.mood ?? (cat.asleep ? 'droop' : 'idle')} moodKey={cheer?.key ?? 0} scarf={cat.scarf} active={focused} light={skin.night ? { amb: [0.8, 0.76, 0.84], lamp: [0.1, 0.06, 0.02], glow: 0.7 } : undefined} />
            </View>
          </View>
        ) : null}
      </View>
      <Felt radius={26} inset={8} style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, gap: 10 }}>
        <Week completions={completions.map((c) => c.day)} today={today} width={width - 72} />
        <View style={styles.between}>
          <Strong style={{ fontFamily: fonts.display, fontSize: 17, lineHeight: 23 }}>
            {views.length ? `${done} of ${views.length} sewn on` : 'Nothing to sew yet'}
          </Strong>
          <View style={styles.row}>
            <Image source={streak > 0 ? ART.spool_o : ART.spool_s} style={{ width: 24, height: 24, opacity: streak ? 1 : 0.6 }} contentFit="contain" />
            <Strong style={{ fontSize: 15 }}>
              {streak} day{streak === 1 ? '' : 's'}
            </Strong>
          </View>
        </View>
        <Progress value={views.length ? done / views.length : 0} width={width - 72} />
        <Small>{streakLine}</Small>
      </Felt>
      {members.length > 1 ? (
        <View style={{ marginTop: 16 }}>
          <Segmented
            options={[
              { value: 'all', label: 'All' },
              { value: 'me', label: 'Mine' },
              { value: 'partner', label: `${tagName(partner?.display_name)}’s` },
            ]}
            value={filter}
            onChange={(v) => setFilter(v as 'all' | 'me' | 'partner')}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <Linen>
      <FlatList
        data={shown}
        keyExtractor={(q) => q.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: foot + 104, gap: 12 }}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={{ marginBottom: 6 }}
        ListEmptyComponent={
          <Animated.View entering={FadeIn} style={{ gap: 14, paddingTop: 6 }}>
            <Body>{views.length ? 'Nothing here.' : 'Add the little habits you both want to keep. Tap one to start:'}</Body>
            {!views.length ? (
              <View style={styles.presets}>
                {PRESETS.map((p, i) => (
                  <Squish key={p} onPress={() => setSheet((s) => ({ open: true, preset: p, n: s.n + 1 }))} accessibilityLabel={p}>
                    <Felt radius={18} inset={5} thick={2} stitch={[wool.orange, wool.blue, wool.sage][i % 3]} style={{ paddingHorizontal: 17, paddingVertical: 12 }}>
                      <Strong style={{ fontSize: 15 }}>{p}</Strong>
                    </Felt>
                  </Squish>
                ))}
              </View>
            ) : null}
          </Animated.View>
        }
        renderItem={({ item: q }) => (
          <QuestPatch q={q} index={Math.max(0, members.findIndex((m) => m.user_id === q.owner_id)) % 2} owner={memberName({ members, userId }, q.owner_id, 'You')} onPress={() => void toggle(q)} onLongPress={() => void remove(q)} />
        )}
      />
      <LinearGradient pointerEvents="none" colors={[`${skin.linen}00`, skin.linen]} locations={[0, 0.62]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: foot + 112 }} />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: foot + 18, alignItems: 'center' }}>
        <FeltButton label="New quest" icon={<Image source={ART.needle} style={{ width: 34, height: 34, transform: [{ rotate: '-38deg' }] }} contentFit="contain" />} onPress={() => setSheet((s) => ({ open: true, n: s.n + 1 }))} />
      </View>
      <AddQuestSheet key={sheet.n} visible={sheet.open} preset={sheet.preset} onClose={() => setSheet((s) => ({ ...s, open: false }))} />
    </Linen>
  );
}

/** Seven little flags: one gets hung for every day someone did a quest. */
function Week({ completions, today, width }: { completions: string[]; today: string; width: number }) {
  const s = useSkin();
  const days = useMemo(() => new Set(completions), [completions]);
  const step = width / 7;
  const size = Math.min(56, step * 1.16);
  const sag = 9;
  const y = (i: number) => sag * 4 * ((i + 0.5) / 7) * (1 - (i + 0.5) / 7);
  return (
    <View style={{ height: size * 0.98, width }} accessible accessibilityLabel="Last seven days">
      <Svg width={width} height={30} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Path d={`M-8 1Q${width / 2} ${sag * 2 + 1} ${width + 8} 1`} stroke={s.ink3} strokeWidth={1.8} fill="none" />
      </Svg>
      {Array.from({ length: 7 }, (_, i) => {
        const day = addDays(today, i - 6);
        const on = days.has(day);
        const isToday = i === 6;
        const letter = ['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(`${day}T12:00:00Z`).getUTCDay()];
        return (
          <View key={day} style={{ position: 'absolute', left: step * i + (step - size) / 2, top: y(i) - size * 0.14, width: size, height: size, alignItems: 'center' }}>
            <Flag art={on ? FLAGS[i] : 'flag_w'} size={size} faded={!on} pulse={isToday && !on} />
            <Text style={[styles.flagText, { color: on ? '#FFFFFF' : isToday ? wool.coralDeep : '#9B7B66', top: size * 0.26 }]} maxFontSizeMultiplier={1}>
              {letter}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function Flag({ art, size, faded, pulse }: { art: ArtName; size: number; faded: boolean; pulse: boolean }) {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = pulse ? withRepeat(withSequence(withTiming(6, { duration: 700, easing: Easing.inOut(Easing.sin) }), withTiming(-6, { duration: 700, easing: Easing.inOut(Easing.sin) })), -1, true) : withTiming(0);
  }, [pulse, r]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Animated.View style={[{ width: size, height: size, opacity: faded ? 0.62 : 1, transformOrigin: ['50%', '16%', 0] }, st]}>
      <Image source={ART[art]} style={{ width: size, height: size }} contentFit="contain" />
    </Animated.View>
  );
}

/** Progress is a line of stitches with the needle still in it. */
function Progress({ value, width }: { value: number; width: number }) {
  const s = useSkin();
  const p = useSharedValue(value);
  useEffect(() => {
    p.value = withTiming(value, { duration: 800, easing: Easing.inOut(Easing.cubic) });
  }, [value, p]);
  const W = width - 62;
  const clip = useAnimatedStyle(() => ({ width: 4 + p.value * W }));
  const tip = useAnimatedStyle(() => ({ transform: [{ translateX: p.value * W + 1 }] }));
  return (
    <View style={{ height: 24, width, justifyContent: 'center' }} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <View style={{ position: 'absolute', left: 0, top: 5 }}>
        <Svg width={width} height={14}>
          <Path d={`M4 7H${width - 6}`} stroke={s.hole} strokeWidth={2.4} strokeDasharray={[9, 6]} strokeLinecap="round" />
        </Svg>
      </View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 5, height: 14, overflow: 'hidden' }, clip]}>
        <View style={{ width, height: 14 }}>
          <Seam d={`M4 7H${W + 4}`} w={width} h={14} color={s.thread} width={3.6} dash={[9, 6]} />
        </View>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: -23 }, tip]}>
        <Image source={ART.needle} style={{ width: 70, height: 70 }} contentFit="contain" />
      </Animated.View>
    </View>
  );
}

type Row = { x: number; mid: number; width: number };

/** The rows of a title as a browser laid them out (phones report them by themselves). */
function rowsInBrowser(node: HTMLElement): Row[] {
  const range = document.createRange();
  range.selectNodeContents(node);
  const box = node.getBoundingClientRect();
  const scale = box.width / (node.offsetWidth || 1) || 1;
  const rows: Row[] = [];
  for (const r of range.getClientRects()) {
    const row = { x: (r.left - box.left) / scale, mid: (r.top + r.height / 2 - box.top) / scale, width: r.width / scale };
    // one row may come in pieces
    const same = rows.find((o) => Math.abs(o.mid - row.mid) < 4);
    if (same) {
      const end = Math.max(same.x + same.width, row.x + row.width);
      same.x = Math.min(same.x, row.x);
      same.width = end - same.x;
    } else rows.push(row);
  }
  return rows;
}

/** A finished quest is crossed out with a thread that follows the title from row to row. */
function QuestTitle({ text, done, sewn, color }: { text: string; done: boolean; sewn: SharedValue<number>; color: string }) {
  const s = useSkin();
  const [rows, setRows] = useState<Row[]>([]);
  const total = rows.reduce((n, r) => n + r.width + 4, 0);
  return (
    <View style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
      <Strong
        numberOfLines={2}
        style={{ color: done ? s.ink2 : s.ink }}
        onTextLayout={(e) => setRows(e.nativeEvent.lines.slice(0, 2).map((l) => ({ x: l.x, mid: l.y + l.height / 2, width: l.width })))}
        onLayout={Platform.OS === 'web' ? (e) => setRows(rowsInBrowser((e.nativeEvent as unknown as { target: HTMLElement }).target).slice(0, 2)) : undefined}
      >
        {text}
      </Strong>
      {rows.map((row, i) => (
        <CrossedRow key={i} row={row} from={rows.slice(0, i).reduce((n, r) => n + r.width + 4, 0)} total={total} sewn={sewn} color={color} />
      ))}
    </View>
  );
}

function CrossedRow({ row, from, total, sewn, color }: { row: Row; from: number; total: number; sewn: SharedValue<number>; color: string }) {
  const w = row.width + 4;
  const thread = useAnimatedStyle(() => ({ width: Math.max(0, Math.min(w, sewn.value * total - from)) }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: row.x, top: row.mid - 6.5, height: 14, overflow: 'hidden' }, thread]}>
      <View style={{ width: w, height: 14 }}>
        <Seam d={`M2 7H${w - 2}`} w={w} h={14} color={color} width={2.4} dash={[8, 5]} />
      </View>
    </Animated.View>
  );
}

function QuestPatch({ q, index, owner, onPress, onLongPress }: { q: QuestView; index: number; owner: string; onPress: () => void; onLongPress: () => void }) {
  const s = useSkin();
  const on = q.doneToday;
  const sewn = useSharedValue(on ? 1 : 0);
  const drop = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    drop.value = on ? withSpring(1, { stiffness: 190, damping: 11, mass: 0.8 }) : withTiming(0, { duration: 160 });
    sewn.value = on ? withDelay(180, withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) })) : withTiming(0, { duration: 200 });
  }, [on, drop, sewn]);
  const button = useAnimatedStyle(() => ({ opacity: Math.min(1, drop.value * 2), transform: [{ translateY: (1 - drop.value) * -26 }, { scale: 1.5 - drop.value * 0.5 }, { rotate: `${(1 - drop.value) * -150}deg` }] }));
  const color = MEMBER_WOOL[index];
  return (
    <Animated.View layout={LinearTransition.springify().damping(18).stiffness(180)}>
      <Squish
        depth={0.97}
        sound={false}
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={`${q.title}, for ${owner}, ${q.reward} fish`}
        accessibilityHint="Long press to remove"
      >
        <Felt color={on ? s.feltAlt : s.felt} radius={22} inset={6} thick={on ? 1.5 : 3} stitch={on ? null : color.base} style={styles.quest}>
          <View style={styles.socket}>
            <Svg width={46} height={46} style={StyleSheet.absoluteFill}>
              <Circle cx={23} cy={23} r={17} fill={s.night ? 'rgba(20,12,36,0.30)' : 'rgba(120,78,52,0.10)'} stroke={q.mine ? color.base : s.ink3} strokeWidth={2} strokeDasharray={[5, 4.2]} strokeLinecap="round" />
              {[-1, 1].flatMap((a) => [-1, 1].map((b) => <Circle key={`${a}${b}`} cx={23 + a * 4.6} cy={23 + b * 4.6} r={1.9} fill={s.hole} />))}
            </Svg>
            <Animated.View style={button}>
              <Image source={ART[BUTTONS[index]]} style={{ width: 50, height: 50 }} contentFit="contain" />
            </Animated.View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <QuestTitle text={q.title} done={on} sewn={sewn} color={color.base} />
            <Small numberOfLines={1} style={{ color: s.night ? s.ink2 : color.deep }}>
              {english(`${owner} · ${q.repeat === 'daily' ? 'every day' : 'once'}`)}
            </Small>
          </View>
          <View style={[styles.row, { opacity: on ? 0.55 : 1 }]}>
            <Text style={{ fontFamily: fonts.display, fontSize: 16, lineHeight: 21, color: s.ink }} maxFontSizeMultiplier={1.15}>
              +{q.reward}
            </Text>
            <Image source={ART.coin} style={{ width: 26, height: 26 }} contentFit="contain" />
          </View>
        </Felt>
      </Squish>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  flagText: { position: 'absolute', fontFamily: fonts.display, fontSize: 13, lineHeight: 17 },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 13, paddingRight: 16, paddingVertical: 13, minHeight: 72 },
  socket: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
});
