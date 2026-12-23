import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';

import { ART, SCARF_ART } from '@/art';
import { FeltButton, Squish, TextLink } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import { Dialog } from '@/components/felt/overlays';
import { Body, Heading, Small, Strong } from '@/components/felt/text';
import type { Stage } from '@/components/room/stage';
import { english } from '@/lib/bidi';
import { friendlyError } from '@/lib/errors';
import { theirName } from '@/lib/people';
import { play } from '@/lib/sound';
import { useStore } from '@/lib/store';
import { countIn, SETS, setOf, treasureOf } from '@/lib/treasures';
import type { GiftResult, Scarf } from '@/lib/types';
import { fonts, useSkin } from '@/theme';

const SHADOW = require('@/assets/felt/ui/shadow.webp');

/** What she put down by her paws for you: a present, or a letter from your partner. */
export function Parcel({ kind, stage, night, onPress }: { kind: 'gift' | 'note'; stage: Stage; night: number; onPress: () => void }) {
  const { k } = stage;
  const size = (kind === 'gift' ? 74 : 62) * k;
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(900, withRepeat(withSequence(withTiming(1, { duration: 110 }), withTiming(-1, { duration: 130 }), withTiming(0.6, { duration: 110 }), withTiming(0, { duration: 150 }), withDelay(2600, withTiming(0, { duration: 10 }))), -1));
    return () => cancelAnimation(t);
  }, [t]);
  const wiggle = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.abs(t.value) * 5 * k }, { rotate: `${t.value * 6}deg` }] }));
  return (
    <Animated.View entering={FadeInDown.springify().damping(11)} exiting={FadeOut.duration(150)} style={{ position: 'absolute', left: stage.sx(258) - size / 2, top: stage.sy(660) - size, width: size, height: size }}>
      <Image source={SHADOW} style={{ position: 'absolute', left: -size * 0.02, bottom: -size * 0.02, width: size * 1.04, height: size * 0.28, opacity: 0.62 }} contentFit="fill" />
      <Squish onPress={onPress} accessibilityLabel={kind === 'gift' ? 'A present. Open it' : 'A letter from your partner. Open it'} hitSlop={8}>
        <Animated.View style={wiggle}>
          <Image source={ART[kind]} style={{ width: size, height: size, opacity: 1 - night * 0.12 }} contentFit="contain" />
        </Animated.View>
      </Squish>
    </Animated.View>
  );
}

/** Unwrapping: the parcel shakes, the lid flies off, and there it is. */
export function GiftDialog({ visible, onClose, onOpened }: { visible: boolean; onClose: () => void; onOpened: () => void }) {
  const s = useSkin();
  const openGift = useStore((st) => st.openGift);
  const treasures = useStore((st) => st.treasures);
  const cat = useStore((st) => st.cat);
  const [got, setGot] = useState<GiftResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shake = useSharedValue(0);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    shake.value = withRepeat(withSequence(withTiming(1, { duration: 70 }), withTiming(-1, { duration: 70 })), -1, true);
    play('yarn');
    const started = Date.now();
    openGift()
      .then(async (r) => {
        await new Promise((ok) => setTimeout(ok, Math.max(0, 1050 - (Date.now() - started))));
        if (!alive) return;
        cancelAnimation(shake);
        shake.value = 0;
        glow.value = withSequence(withTiming(1, { duration: 260 }), withTiming(0.55, { duration: 900, easing: Easing.out(Easing.quad) }));
        play('chime');
        setGot(r);
        onOpened();
      })
      .catch((e) => alive && setError(friendlyError(e)));
    return () => {
      alive = false;
      cancelAnimation(shake);
    };
    // the present is unwrapped once per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const parcel = useAnimatedStyle(() => ({ transform: [{ rotate: `${shake.value * 5}deg` }, { scale: 1 + Math.abs(shake.value) * 0.04 }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.7 + glow.value * 0.5 }] }));
  const close = () => {
    setGot(null);
    setError(null);
    onClose();
  };
  const t = got?.treasure ? treasureOf(got.treasure) : null;
  const set = got?.treasure ? setOf(got.treasure) : 0;
  const scarf = got?.item?.startsWith('scarf:') ? (got.item.slice(6) as Scarf) : null;
  return (
    <Dialog visible={visible} onClose={close}>
      <Felt radius={30} inset={8} style={styles.card}>
        {!got ? (
          <>
            <Heading style={{ textAlign: 'center' }}>{error ? 'Hmm…' : `${cat?.name ?? 'She'} found something!`}</Heading>
            <Animated.View style={[{ alignSelf: 'center', marginVertical: 12 }, parcel]}>
              <Image source={ART.gift} style={{ width: 150, height: 150 }} contentFit="contain" />
            </Animated.View>
            {error ? <Body style={{ textAlign: 'center' }}>{error}</Body> : null}
            {error ? <FeltButton label="OK" onPress={close} /> : null}
          </>
        ) : (
          <>
            <View style={{ height: 170, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View style={[styles.halo, halo]}>
                <Image source={require('@/assets/felt/ui/glow.webp')} style={{ width: 260, height: 260 }} contentFit="fill" />
              </Animated.View>
              <Animated.View entering={ZoomIn.springify().damping(9).stiffness(170)}>
                <Image source={t ? ART[t.art] : ART.coin} style={{ width: 156, height: 156 }} contentFit="contain" />
              </Animated.View>
            </View>
            <Animated.View entering={FadeInDown.delay(180)} style={{ gap: 6, alignItems: 'center' }}>
              <Heading style={{ fontSize: 22, lineHeight: 28, textAlign: 'center' }}>{t ? t.name : `${got.fish} fish!`}</Heading>
              <Body style={{ fontFamily: fonts.hand, fontSize: 15, lineHeight: 22, textAlign: 'center', color: s.ink2 }}>{t ? `“${t.line}”` : '“I found all my treasures. So here is the next best thing.”'}</Body>
              {t ? (
                <Small style={{ marginTop: 2 }}>
                  {SETS[set].name} · {countIn(treasures, set)} of 6
                </Small>
              ) : null}
            </Animated.View>
            {scarf ? (
              <Animated.View entering={FadeInDown.delay(420)}>
                <Felt radius={18} inset={5} thick={2} color={s.feltAlt} style={styles.prize}>
                  <Image source={SCARF_ART[scarf]} style={{ width: 62, height: 46 }} contentFit="contain" />
                  <Strong style={{ flex: 1, fontSize: 15 }}>The set is complete! She gets a new scarf.</Strong>
                </Felt>
              </Animated.View>
            ) : null}
            <FeltButton label="So cute!" onPress={close} style={{ marginTop: 8 }} />
          </>
        )}
      </Felt>
    </Dialog>
  );
}

/** Your partner's note, on paper. */
export function NoteDialog({ note, onClose, onReply }: { note: { from: string; text: string } | null; onClose: () => void; onReply: () => void }) {
  const s = useSkin();
  return (
    <Dialog visible={!!note} onClose={onClose}>
      {note ? (
        <Animated.View entering={FadeIn}>
          <Felt color={s.night ? '#5F4F6D' : '#FFFBF3'} radius={22} inset={8} style={[styles.card, { gap: 14 }]}>
            <Image source={ART.note} style={{ width: 84, height: 84, alignSelf: 'center', marginTop: -6 }} contentFit="contain" />
            <Body style={{ fontFamily: fonts.hand, fontSize: 17, lineHeight: 26, textAlign: 'center' }}>{note.text}</Body>
            <Small style={{ textAlign: 'right', fontFamily: fonts.hand }}>{english(theirName(note.from))}</Small>
            <View>
              <FeltButton label="Write back" onPress={onReply} />
              <TextLink label="Keep it" onPress={onClose} />
            </View>
          </Felt>
        </Animated.View>
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  card: { padding: 24, gap: 10 },
  halo: { position: 'absolute', width: 260, height: 260 },
  prize: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
});
