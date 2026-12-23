import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, type SharedValue, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { ART, type ArtName } from '@/art';
import { Squish } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import type { Tilt } from '@/components/room/tilt';
import { fonts, useSkin, wool } from '@/theme';

export type Charm = { to: '/quests' | '/album' | '/shop' | '/us'; label: string; art: ArtName; thread: string; badge?: string };

/** Size of the ribbon for a given screen height. */
export function ribbonSize(height: number) {
  const small = height < 700;
  const w = small ? 54 : 60;
  const h = small ? 53 : 62;
  const gap = small ? 6 : 9;
  return { w, h, gap, total: 4 * h + 3 * gap };
}

/** The menu: four felt tags on one ribbon, hanging on the wall beside the window. They sway with the phone. */
export function Ribbon({ charms, tilt, top, height, active }: { charms: readonly Charm[]; tilt: SharedValue<Tilt>; top: number; height: number; active: boolean }) {
  const { w, h, gap, total } = ribbonSize(height);
  const t = useSharedValue(0);
  useEffect(() => {
    if (active) t.value = withRepeat(withTiming(1, { duration: 5200, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [active, t]);
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', right: 12, top, width: w, height: total }} accessibilityRole="menu">
      <View pointerEvents="none" style={[styles.thread, { left: w * 0.26, top: -10, height: total - h * 0.5 }]} />
      <View pointerEvents="none" style={[styles.thread, { right: w * 0.26, top: -10, height: total - h * 0.5 }]} />
      {charms.map((c, i) => (
        <Tag key={c.to} charm={c} i={i} w={w} h={h} y={i * (h + gap)} t={t} tilt={tilt} />
      ))}
    </View>
  );
}

function Tag({ charm, i, w, h, y, t, tilt }: { charm: Charm; i: number; w: number; h: number; y: number; t: SharedValue<number>; tilt: SharedValue<Tilt> }) {
  const s = useSkin();
  // the lower a tag hangs, the more it swings
  const sway = useAnimatedStyle(() => ({
    transform: [{ translateX: tilt.value.x * -1.6 * (i + 1) }, { rotate: `${tilt.value.x * -1.1 * (i + 1) + Math.sin(t.value * 6.283 + i * 0.7) * (0.5 + i * 0.22)}deg` }],
  }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: y, width: w, height: h, transformOrigin: ['50%', 0, 0] }, sway]}>
      <Squish onPress={() => router.push(charm.to)} accessibilityRole="menuitem" accessibilityLabel={charm.badge ? `${charm.label}, ${charm.badge}` : charm.label} hitSlop={3}>
        <Felt radius={17} inset={3.8} thick={2.5} stitch={charm.thread} style={[styles.tag, { width: w, height: h }]}>
          <Image source={ART[charm.art]} style={{ width: h * 0.56, height: h * 0.56 }} contentFit="contain" />
          <Text style={[styles.label, { color: s.ink }]} numberOfLines={1} maxFontSizeMultiplier={1}>
            {charm.label}
          </Text>
        </Felt>
        {charm.badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText} maxFontSizeMultiplier={1}>
              {charm.badge}
            </Text>
          </View>
        ) : null}
      </Squish>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  thread: { position: 'absolute', width: 2, borderRadius: 1, backgroundColor: '#F3D3AE', boxShadow: '1px 0px 1px rgba(60,28,12,0.3)' },
  tag: { alignItems: 'center', justifyContent: 'center', gap: 0 },
  label: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, marginTop: -1 },
  badge: { position: 'absolute', right: -6, top: -5, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: wool.coralDeep, borderWidth: 1.5, borderColor: '#FFF6E9' },
  badgeText: { fontFamily: fonts.display, fontSize: 10, lineHeight: 13, color: '#FFFFFF' },
});
