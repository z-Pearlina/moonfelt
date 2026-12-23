import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useShallow } from 'zustand/react/shallow';

import { ART, SCARF_ART } from '@/art';
import { FeltButton, Segmented, Squish, TextLink } from '@/components/felt/controls';
import { Felt, Linen, Seam, Strands } from '@/components/felt/Felt';
import { Dialog } from '@/components/felt/overlays';
import { roundRectPath } from '@/components/felt/shapes';
import { Body, Heading, Small, Strong } from '@/components/felt/text';
import { PageHead } from '@/components/PageHead';
import { diaryPages } from '@/lib/diary';
import { SCARVES } from '@/lib/game';
import { useStreak, useToday } from '@/lib/hooks';
import { play } from '@/lib/sound';
import { patchFor, type QuiltPatch } from '@/lib/quilt';
import { memberName, useStore } from '@/lib/store';
import { countIn, SETS, setOf, TREASURES } from '@/lib/treasures';
import type { Treasure } from '@/lib/types';
import { fonts, mixHex, useSkin, wool } from '@/theme';

type Tab = 'finds' | 'quilt' | 'diary';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nice = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

/** Everything worth keeping: what she found, the quilt you are sewing together, and her diary. */
export default function AlbumScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('finds');
  const [open, setOpen] = useState<Treasure | null>(null);
  const { cat, home, members, userId, treasures, quilt, activity } = useStore(
    useShallow((s) => ({ cat: s.cat, home: s.home, members: s.members, userId: s.userId, treasures: s.treasures, quilt: s.quilt, activity: s.activity })),
  );
  const today = useToday();
  const W = width - 32;
  if (!cat || !home) return <Linen />;
  const info = open ? TREASURES[open.treasure - 1] : null;
  return (
    <Linen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 10) + 28, gap: 16 }}>
        <PageHead title="Album" sub={`${treasures.length} of ${TREASURES.length} treasures · ${quilt.length} ${quilt.length === 1 ? 'square' : 'squares'}`} />
        <Segmented
          options={[
            { value: 'finds', label: 'Treasures' },
            { value: 'quilt', label: 'Our quilt' },
            { value: 'diary', label: 'Her diary' },
          ]}
          value={tab}
          onChange={(v) => setTab(v as Tab)}
        />
        <Animated.View key={tab} entering={FadeIn.duration(220)} style={{ gap: 16 }}>
          {tab === 'finds' ? <Finds treasures={treasures} width={W} onOpen={setOpen} /> : tab === 'quilt' ? <Quilt days={quilt} treasures={treasures} tz={home.timezone} width={W} today={today} /> : <Diary pages={diaryPages(activity, members, userId, home.timezone, today, cat.created_at)} name={cat.name} />}
        </Animated.View>
      </ScrollView>
      <Dialog visible={!!open} onClose={() => setOpen(null)}>
        {info && open ? (
          <Felt radius={30} inset={8} style={{ padding: 24, gap: 8, alignItems: 'center' }}>
            <Animated.View entering={ZoomIn.springify().damping(10)}>
              <Image source={ART[info.art]} style={{ width: 170, height: 170 }} contentFit="contain" />
            </Animated.View>
            <Heading style={{ fontSize: 22, lineHeight: 28, textAlign: 'center' }}>{info.name}</Heading>
            <Body style={{ fontFamily: fonts.hand, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>“{info.line}”</Body>
            <Small style={{ textAlign: 'center' }}>For {memberName({ members, userId }, open.found_by, 'you')}</Small>
            <FeltButton label="Put it back" onPress={() => setOpen(null)} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </Felt>
        ) : null}
      </Dialog>
    </Linen>
  );
}

function Finds({ treasures, width, onOpen }: { treasures: readonly Treasure[]; width: number; onOpen: (t: Treasure) => void }) {
  const s = useSkin();
  const cell = (width - 28 - 5 * 4) / 6;
  return (
    <>
      <Small style={{ textAlign: 'center', marginBottom: -4 }}>She finds one small thing a day for each of you</Small>
      {SETS.map((set, n) => {
        const have = countIn(treasures, n);
        const full = have === 6;
        const scarf = SCARVES.find((x) => x.id === set.scarf);
        return (
          <Felt key={set.name} radius={24} inset={6.5} stitch={set.color} style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 14, gap: 10 }}>
            <View style={styles.between}>
              <Strong style={{ flex: 1 }}>{set.name}</Strong>
              <View style={[styles.prize, { backgroundColor: full ? wool.sageDeep : s.night ? 'rgba(20,12,36,0.3)' : 'rgba(120,78,52,0.12)' }]} accessible accessibilityLabel={full ? `${scarf?.name} scarf unlocked` : `${have} of 6. A ${scarf?.name} scarf when the set is complete`}>
                <Image source={SCARF_ART[set.scarf]} style={{ width: 34, height: 25, opacity: full ? 1 : 0.55 }} contentFit="contain" />
                <Small style={{ color: full ? '#FFFFFF' : s.ink2, fontSize: 12.5 }}>{full ? 'Yours!' : `${have} of 6`}</Small>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {TREASURES.filter((t) => setOf(t.id) === n).map((t) => {
                const got = treasures.find((x) => x.treasure === t.id);
                return (
                  <Squish
                    key={t.id}
                    disabled={!got}
                    sound={false}
                    onPress={() => {
                      if (!got) return;
                      play('chime');
                      onOpen(got);
                    }}
                    accessibilityLabel={got ? t.name : 'Not found yet'}
                    style={{ opacity: 1 }}
                  >
                    <View style={[styles.slot, { width: cell, height: cell, borderRadius: cell * 0.28, backgroundColor: got ? (s.night ? 'rgba(255,240,220,0.10)' : 'rgba(255,255,255,0.7)') : s.night ? 'rgba(20,12,36,0.24)' : 'rgba(120,78,52,0.08)' }]}>
                      <Image source={ART[t.art]} tintColor={got ? undefined : s.night ? '#8D7B9B' : '#C9AC8E'} style={{ width: cell * 0.86, height: cell * 0.86, opacity: got ? 1 : 0.42 }} contentFit="contain" />
                    </View>
                  </Squish>
                );
              })}
            </View>
          </Felt>
        );
      })}
    </>
  );
}

const COLS = 6;

function Quilt({ days, treasures, tz, width, today }: { days: readonly string[]; treasures: readonly Treasure[]; tz: string; width: number; today: string }) {
  const s = useSkin();
  const { streak } = useStreak();
  const [all, setAll] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const pad = 13;
  const size = (width - pad * 2) / COLS;
  const shown = all ? days : days.slice(-59);
  const patches = useMemo(() => shown.map((d) => patchFor(d, treasures, tz)), [shown, treasures, tz]);
  const done = days[days.length - 1] === today;
  const slots = Math.max(COLS * 5, Math.ceil((patches.length + (done ? 0 : 1)) / COLS) * COLS);
  return (
    <>
      <Felt radius={26} inset={5.5} thick={5} color={s.night ? '#5A4A68' : '#F3D3B5'} stitch={s.night ? '#F5AE7C' : '#FFF6E8'} style={{ padding: pad, flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: slots }, (_, i) => {
          const p = patches[i];
          if (p) return <Patch key={p.day} p={p} size={size} on={pick === p.day} fresh={p.day === today} onPress={() => setPick((x) => (x === p.day ? null : p.day))} />;
          const next = i === patches.length && !done;
          return (
            <View key={i} style={{ width: size, height: size, padding: 1.5 }}>
              <View style={{ flex: 1, borderRadius: 7, backgroundColor: s.night ? 'rgba(20,12,36,0.16)' : 'rgba(140,90,50,0.09)', alignItems: 'center', justifyContent: 'center', borderWidth: next ? 2 : 0, borderStyle: 'dashed', borderColor: wool.coral }}>
                {next ? <Image source={ART.needle} style={{ width: size * 0.8, height: size * 0.8, transform: [{ rotate: '-30deg' }] }} contentFit="contain" /> : null}
              </View>
            </View>
          );
        })}
      </Felt>
      <Strong style={{ textAlign: 'center' }}>{pick ? nice(pick) : done ? 'Today’s square is sewn on' : 'Today’s square is waiting'}</Strong>
      <Small style={{ textAlign: 'center', marginTop: -10 }}>
        One square for every day you both finish a quest. Miss a day and nothing comes undone{streak > 1 ? `. ${streak} days in a row now!` : '.'}
      </Small>
      {days.length > 59 ? <TextLink label={all ? 'Show the last weeks' : `Show all ${days.length} squares`} onPress={() => setAll((v) => !v)} /> : null}
    </>
  );
}

function Patch({ p, size, on, fresh, onPress }: { p: QuiltPatch; size: number; on: boolean; fresh: boolean; onPress: () => void }) {
  const s = useSkin();
  const w = size - 1;
  const cloth = s.night ? mixHex(p.cloth, '#3A2F47', 0.34) : p.cloth;
  return (
    <Animated.View entering={fresh ? ZoomIn.delay(250).springify().damping(9) : undefined} style={{ width: size, height: size, padding: 0.5, zIndex: on ? 2 : 0 }}>
      <Squish onPress={onPress} accessibilityLabel={nice(p.day)} depth={0.96}>
        <View style={{ width: w, height: w, borderRadius: 5, backgroundColor: cloth, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', transform: [{ scale: on ? 1.12 : 1 }], boxShadow: on ? '0px 4px 10px rgba(60,28,12,0.35)' : 'inset 0px -1.5px 2px rgba(90,40,15,0.18)' }}>
          <Strands w={w} h={w} shift={Math.round(p.turn * 9 + 90)} opacity={0.9} />
          <Seam d={roundRectPath(3.6, 3.6, w - 7.2, w - 7.2, 3)} w={w} h={w} color={p.thread} width={1.3} dash={[4.4, 3.4]} />
          <Image source={ART[p.art]} style={{ width: w * 0.68, height: w * 0.68, transform: [{ rotate: `${p.turn}deg` }] }} contentFit="contain" />
        </View>
      </Squish>
    </Animated.View>
  );
}

function Diary({ pages, name }: { pages: { day: string; text: string }[]; name: string }) {
  const s = useSkin();
  if (!pages.length)
    return (
      <Felt radius={24} inset={7} style={{ padding: 22, gap: 8, alignItems: 'center' }}>
        <Image source={ART.moonp} style={{ width: 70, height: 70 }} contentFit="contain" />
        <Heading style={{ textAlign: 'center' }}>The first page is still empty</Heading>
        <Body style={{ textAlign: 'center' }}>{name} writes a few lines every night, about what really happened. Come back tomorrow.</Body>
      </Felt>
    );
  return (
    <>
      {pages.map((p, i) => (
        <Felt key={p.day} color={s.night ? '#5F4F6D' : '#FFFBF3'} radius={18} inset={6} stitch={i % 2 ? wool.blue : wool.coral} outer={{ transform: [{ rotate: `${i % 2 ? 0.5 : -0.6}deg` }] }} style={{ paddingHorizontal: 22, paddingTop: 16, paddingBottom: 18, gap: 6 }}>
          <Strong style={{ fontSize: 14, color: s.ink2 }}>{nice(p.day)}</Strong>
          <Body style={{ fontFamily: fonts.hand, fontSize: 15, lineHeight: 24 }}>{p.text}</Body>
          <Svg width={34} height={16} style={{ alignSelf: 'flex-end', marginTop: -4 }}>
            {/* signed with a paw */}
            <Path d="M17 14c-4 0-6-2-6-4s2-3 6-3 6 1 6 3-2 4-6 4ZM9 7a2 2 0 1 0 .1 0M14 4a2 2 0 1 0 .1 0M20 4a2 2 0 1 0 .1 0M25 7a2 2 0 1 0 .1 0" fill={wool.orange} opacity={0.8} />
          </Svg>
        </Felt>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prize: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingLeft: 7, paddingRight: 11, height: 32 },
  slot: { alignItems: 'center', justifyContent: 'center' },
});
