import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useShallow } from 'zustand/react/shallow';

import { ART, type ArtName } from '@/art';
import { CatView } from '@/components/cat/CatView';
import { FeltButton, Squish } from '@/components/felt/controls';
import { Felt, Linen } from '@/components/felt/Felt';
import { CloseButton } from '@/components/felt/overlays';
import { Body, Heading, Small, Strong, Title } from '@/components/felt/text';
import { english } from '@/lib/bidi';
import { friendlyError } from '@/lib/errors';
import { hintText, SPOTS } from '@/lib/game';
import { buzz } from '@/lib/haptics';
import { useToday } from '@/lib/hooks';
import { tagName, TheirName, theirName } from '@/lib/people';
import { play } from '@/lib/sound';
import { memberName, useStore } from '@/lib/store';
import { fonts, MEMBER_WOOL, useSkin, wool } from '@/theme';

const PATCH: Record<number, ArtName> = { 1: 'q_roof', 2: 'q_garden', 3: 'q_bakery', 4: 'q_park', 5: 'q_library', 6: 'q_car' };
const ORDER = [1, 5, 2, 3, 4, 6];

/** The neighbourhood is a patchwork quilt. Lift a patch to see if she's hiding under it. */
export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const skin = useSkin();
  const { cat, members, userId, activity, search, toast } = useStore(
    useShallow((s) => ({ cat: s.cat, members: s.members, userId: s.userId, activity: s.activity, search: s.search, toast: s.toast })),
  );
  const today = useToday();
  const [busy, setBusy] = useState<number | null>(null);
  const [last, setLast] = useState<{ spot: number; text: string; tone: 'miss' | 'spotted' } | null>(null);
  const [found, setFound] = useState(false);

  const me = members.find((m) => m.user_id === userId);
  const tokens = me ? (me.tokens_day === today ? me.search_tokens : me.search_tokens + 2) : 0;
  const awaySince = cat?.away_since ? Date.parse(cat.away_since) : 0;
  const searched = useMemo(() => {
    const map = new Map<number, { who: string | null; spotted: boolean }>();
    for (const a of activity) {
      if (Date.parse(a.created_at) < awaySince) continue;
      if (a.kind !== 'searched' && a.kind !== 'spotted') continue;
      const spot = Number(a.detail?.spot);
      if (!map.has(spot)) map.set(spot, { who: a.user_id, spotted: a.kind === 'spotted' });
    }
    return map;
  }, [activity, awaySince]);

  if (!cat) return null;
  const nightLight = skin.night ? { amb: [0.85, 0.8, 0.87], lamp: [0.1, 0.06, 0.02], glow: 0.7 } : undefined;

  if (found || cat.status !== 'away') {
    return (
      <Linen>
        <View style={[styles.found, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}>
          <Animated.View entering={ZoomIn.springify().damping(12)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            <View style={{ height: 280 }}>
              <CatView ground size={310} mood={found ? 'yum' : 'idle'} moodKey={found ? 1 : 0} scarf={cat.scarf} bandage={found} active={focused} light={nightLight} />
            </View>
            <Title style={{ textAlign: 'center' }}>{found ? `You found ${cat.name}!` : english(`${cat.name} is home`)}</Title>
            <Body style={{ textAlign: 'center', color: skin.ink2 }}>{found ? 'She missed you both. Lots of cuddles and a good meal, please.' : 'Everyone is safe and cozy.'}</Body>
          </Animated.View>
          <FeltButton label="Carry her home" onPress={() => router.back()} style={{ alignSelf: 'stretch' }} />
        </View>
      </Linen>
    );
  }

  const lift = async (spot: number) => {
    if (busy) return;
    if (tokens <= 0) {
      toast('No searches left today. Finish a quest to get another.', 'bad');
      return;
    }
    setBusy(spot);
    play('yarn');
    try {
      const res = await search(spot);
      const name = SPOTS.find((s) => s.id === spot)?.name.toLowerCase() ?? 'there';
      if (res.result === 'found') {
        play('chime');
        buzz('win');
        setFound(true);
      } else if (res.result === 'spotted') {
        play('boop');
        buzz('oops');
        setLast({ spot, tone: 'spotted', text: `You saw her at the ${name}! But she’s shy and slipped away. She’ll only come out when ${theirName(members.find((m) => m.user_id !== userId)?.display_name)} helps look too.` });
      } else {
        setLast({ spot, tone: 'miss', text: `Not at the ${name}. ${hintText(res.hint, cat.name)}` });
      }
    } catch (e) {
      toast(friendlyError(e), 'bad');
    } finally {
      setBusy(null);
    }
  };

  const W = Math.min(width - 32, 440);
  const cell = (W - 28) / 2;
  return (
    <Linen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: insets.bottom + 28, gap: 16, alignItems: 'center' }}>
        <View style={[styles.head, { width: W }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Title>Find {cat.name}</Title>
            <Small>Lift a patch. She only comes home if you both look.</Small>
          </View>
          <CloseButton onPress={() => router.back()} />
        </View>

        <View style={[styles.row, { width: W }]}>
          <Felt radius={20} inset={4.5} thick={2} style={styles.tokens}>
            {Array.from({ length: Math.min(5, Math.max(2, tokens)) }, (_, i) => (
              <Image key={i} source={ART.paw} style={{ width: 26, height: 26, opacity: i < tokens ? 1 : 0.22 }} contentFit="contain" />
            ))}
            <Strong style={{ fontSize: 14 }}>{tokens === 0 ? 'none left today' : `${tokens} left`}</Strong>
          </Felt>
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            {members.map((m, i) => (
              <View key={m.user_id} style={{ alignItems: 'center' }} accessible accessibilityLabel={`${m.user_id === userId ? 'You' : TheirName(m.display_name)} ${m.searches > 0 ? 'helped' : 'not yet'}`}>
                <Image source={ART[i === 0 ? 'btn_orange' : 'btn_blue']} style={{ width: 34, height: 34, opacity: m.searches > 0 ? 1 : 0.3 }} contentFit="contain" />
                <Small style={{ fontSize: 11, lineHeight: 14 }} numberOfLines={1}>
                  {m.user_id === userId ? 'You' : tagName(m.display_name)}
                </Small>
              </View>
            ))}
          </View>
        </View>

        <Felt radius={24} inset={5} color={skin.night ? '#54455F' : '#F7DFC5'} style={{ width: W, padding: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          {ORDER.map((id) => {
            const spot = SPOTS.find((x) => x.id === id);
            const info = searched.get(id);
            const idx = info ? members.findIndex((m) => m.user_id === info.who) : -1;
            return <Patch key={id} art={PATCH[id]} size={cell} name={spot?.name ?? ''} info={info} who={idx} busy={busy === id} disabled={busy !== null} onPress={() => void lift(id)} />;
          })}
        </Felt>

        <Animated.View key={last ? `${last.spot}${last.text}` : 'how'} entering={last ? FadeInDown.springify().damping(15) : FadeIn} style={{ width: W }}>
          <Felt radius={24} inset={7} stitch={last?.tone === 'spotted' ? wool.butter : undefined} style={{ paddingHorizontal: 20, paddingVertical: 16, gap: 4 }}>
            <Heading>{last ? (last.tone === 'spotted' ? 'So close!' : 'A clue') : 'How it works'}</Heading>
            <Body style={{ fontSize: 15, lineHeight: 21 }}>
              {last
                ? last.text
                : `You each get 2 searches a day, plus 1 for every quest you finish. Every wrong patch gives a clue.${searched.size ? ` Looked so far: ${[...new Set([...searched.values()].map((v) => memberName({ members, userId }, v.who)))].join(' and ')}.` : ''}`}
            </Body>
          </Felt>
        </Animated.View>
      </ScrollView>
    </Linen>
  );
}

function Patch({ art, size, name, info, who, busy, disabled, onPress }: { art: ArtName; size: number; name: string; info?: { spotted: boolean }; who: number; busy: boolean; disabled: boolean; onPress: () => void }) {
  const s = useSkin();
  const up = useSharedValue(0);
  React.useEffect(() => {
    up.value = busy ? withRepeat(withSequence(withTiming(1, { duration: 260 }), withTiming(0.55, { duration: 220 })), -1, true) : withTiming(0, { duration: 260 });
  }, [busy, up]);
  const style = useAnimatedStyle(() => ({ transform: [{ perspective: 600 }, { rotateX: `${up.value * -38}deg` }, { scale: 1 + up.value * 0.05 }] }));
  const out = info && !info.spotted;
  return (
    <Squish onPress={onPress} disabled={disabled} depth={0.96} accessibilityLabel={`${name}${info ? (info.spotted ? ', seen here' : ', already searched') : ''}`} style={{ width: size, height: size * 0.92, opacity: 1 }}>
      <Animated.View style={[{ width: size, height: size * 0.92, alignItems: 'center', justifyContent: 'center', transformOrigin: ['50%', 0, 0] }, style]}>
        <Image source={ART[art]} style={{ width: size * 1.18, height: size * 1.18, marginTop: -size * 0.06, opacity: (out ? 0.42 : 1) * (s.night ? 0.86 : 1) }} contentFit="contain" />
      </Animated.View>
      <View pointerEvents="none" style={[styles.name, { bottom: size * 0.085 }]}>
        <Felt radius={11} inset={3} thick={1.5} fuzzy={false} stitch={null} color={s.night ? '#46384F' : '#FFF8EC'} style={{ paddingHorizontal: 10, height: 24, justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: s.ink }} maxFontSizeMultiplier={1.1}>
            {name}
          </Text>
        </Felt>
      </View>
      {out ? (
        <Svg pointerEvents="none" width={size} height={size * 0.9} style={StyleSheet.absoluteFill}>
          {[`M${size * 0.3} ${size * 0.24}L${size * 0.7} ${size * 0.62}`, `M${size * 0.7} ${size * 0.24}L${size * 0.3} ${size * 0.62}`].map((d) => (
            <React.Fragment key={d}>
              <Path d={d} transform="translate(0 1.6)" stroke="#2E160A" strokeOpacity={0.25} strokeWidth={7} strokeLinecap="round" />
              <Path d={d} stroke={who >= 0 ? MEMBER_WOOL[who % 2].base : wool.coral} strokeWidth={6} strokeLinecap="round" />
              <Path d={d} stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={4.6} strokeDasharray={[2, 4]} />
            </React.Fragment>
          ))}
        </Svg>
      ) : null}
      {info?.spotted ? <Image source={ART.star} style={{ position: 'absolute', right: 2, top: -4, width: 46, height: 46 }} contentFit="contain" /> : null}
    </Squish>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  tokens: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 11, paddingRight: 16, height: 42 },
  name: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  found: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24 },
});
