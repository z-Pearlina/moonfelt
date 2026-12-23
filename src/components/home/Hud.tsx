import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ART } from '@/art';
import { Embroidered } from '@/components/felt/Embroidered';
import { Felt } from '@/components/felt/Felt';
import { ringStitches } from '@/components/felt/shapes';
import type { Tilt } from '@/components/room/tilt';
import { levelOf, levelProgress } from '@/lib/game';
import type { Cat } from '@/lib/types';
import { fonts, useSkin, wool } from '@/theme';

const XP = 18;
export const HUD_H = 52;

/** One tidy row at the very top: who she is on the left, what you have on the right. The window stays free. */
export function Hud({ cat, mood, streak, keptToday, tilt, width, top }: { cat: Cat; mood: string; streak: number; keptToday: boolean; tilt: SharedValue<Tilt>; width: number; top: number }) {
  const s = useSkin();
  const level = levelOf(cat.xp);
  const [on, off] = useMemo(() => ringStitches(22, 22, 19.6, XP, Math.round(levelProgress(cat.xp) * XP)), [cat.xp]);
  const bump = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    bump.value = withSequence(withTiming(1.24, { duration: 120 }), withSpring(1, { stiffness: 200, damping: 8 }));
  }, [cat.fish, bump]);
  const lean = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value.x * -1.2}deg` }] }));
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  const nameW = Math.min(118, width - 252);
  return (
    <View pointerEvents="box-none" style={[styles.row, { top }]}>
      <Animated.View style={[{ transformOrigin: ['50%', 0, 0], flexShrink: 1 }, lean]} accessible accessibilityLabel={`${cat.name}, level ${level}, ${mood}`}>
        <Felt radius={21} inset={4.5} thick={2.5} style={styles.left}>
          <View style={styles.portrait}>
            <Image source={ART.face} style={styles.face} contentFit="cover" />
            <Svg width={44} height={44} style={StyleSheet.absoluteFill}>
              <Path d={off} stroke={s.hole} strokeWidth={1.8} strokeLinecap="round" fill="none" />
              <Path d={on} stroke={wool.sage} strokeWidth={2.8} strokeLinecap="round" fill="none" />
            </Svg>
            <View style={styles.level}>
              <Text style={styles.levelText} maxFontSizeMultiplier={1}>
                {level}
              </Text>
            </View>
          </View>
          <View style={{ minWidth: 56, justifyContent: 'center' }}>
            <View style={{ height: 24, justifyContent: 'center' }}>
              <Embroidered text={cat.name} size={14.5} clear maxWidth={nameW} color={s.thread} />
            </View>
            <Text numberOfLines={1} style={[styles.mood, { color: s.ink2, maxWidth: nameW + 6 }]} maxFontSizeMultiplier={1.1}>
              {mood}
            </Text>
          </View>
        </Felt>
      </Animated.View>
      <Animated.View style={[{ transformOrigin: ['50%', 0, 0] }, lean]}>
        <Felt radius={21} inset={4.5} thick={2.5} style={styles.right}>
          <View style={styles.count} accessible accessibilityLabel={`${streak} day streak`}>
            <Image source={keptToday || streak > 0 ? ART.spool_o : ART.spool_s} style={{ width: 25, height: 26, opacity: streak > 0 ? 1 : 0.55 }} contentFit="contain" />
            <Text style={[styles.num, { color: s.ink }]} maxFontSizeMultiplier={1.1}>
              {streak}
            </Text>
          </View>
          <Animated.View style={[styles.count, pop]} accessible accessibilityLabel={`${cat.fish} fish`}>
            <Image source={ART.coin} style={{ width: 25, height: 25 }} contentFit="contain" />
            <Text style={[styles.num, { color: s.ink }]} maxFontSizeMultiplier={1.1}>
              {cat.fish}
            </Text>
          </Animated.View>
        </Felt>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  left: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 6, paddingRight: 15, height: HUD_H },
  portrait: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  face: { width: 34, height: 34, borderRadius: 17 },
  level: { position: 'absolute', right: -3, bottom: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFF6E9', backgroundColor: wool.sageDeep },
  levelText: { fontFamily: fonts.display, fontSize: 10, lineHeight: 13, color: '#FFFFFF' },
  mood: { fontFamily: fonts.body, fontSize: 12, lineHeight: 15 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 11, height: HUD_H, paddingLeft: 11, paddingRight: 15 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  num: { fontFamily: fonts.display, fontSize: 16, lineHeight: 21 },
});
