import { Image } from 'expo-image';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ART, type ArtName } from '@/art';
import { Squish } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import type { Stage } from '@/components/room/stage';
import { english } from '@/lib/bidi';
import { fonts, useSkin } from '@/theme';

import { SPOTS, type Stroll } from './stroll';

/** Short phones: the menu reaches down to her shoulders, so words go above her head instead of beside it. */
export const isCramped = (stage: Stage, menuEnd: number) => menuEnd > stage.sy(432);

/** What she says, in her own handwriting. It hangs beside her face and never in front of the window. */
export function Speech({ text, stage, stroll, minTop, hudEnd, menuLeft }: { text: string; stage: Stage; stroll: Stroll; /** end of the menu */ minTop: number; hudEnd: number; menuLeft: number }) {
  const s = useSkin();
  const { k } = stage;
  const bg = s.night ? '#5F4F6D' : '#FFFBF3';
  const { place } = stroll;
  const left0 = stage.sx(0);
  const { top, width } = stage;
  const cramped = isCramped(stage, minTop);
  const boxW = cramped ? Math.min(236, menuLeft - 18) : Math.min(188, Math.max(138, width - left0 - (SPOTS.rug.x + 62) * k - 8));
  const follow = useAnimatedStyle(() => {
    const p = place.value;
    // close to the glass there is only room above her
    const above = cramped || p.s > 1.2;
    const x = above ? left0 + p.x * k - boxW * 0.42 : left0 + (p.x + 62 * p.s) * k;
    const y = top + (p.y - (above ? 336 : 236) * p.s) * k;
    const right = cramped ? menuLeft - 8 : width - 8;
    return { transform: [{ translateX: Math.max(8, Math.min(x, right - boxW)) }, { translateY: Math.max(y, cramped ? hudEnd : minTop) }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: boxW }, follow]}>
      <Animated.View key={text} entering={ZoomIn.springify().damping(13).stiffness(240)} exiting={FadeOut.duration(140)} style={{ alignItems: 'flex-start', transformOrigin: ['0%', '100%', 0] }}>
        <View style={{ paddingBottom: 9 }}>
          <Svg width={24} height={18} style={{ position: 'absolute', left: 6, bottom: 0, zIndex: 1 }}>
            <Path d="M5 1C6 7 4 13 1 17C8 16 16 11 21 2Z" fill={bg} />
          </Svg>
          <Felt color={bg} radius={19} inset={4.5} thick={2} stitch={s.night ? '#F5AE7C' : '#EBA79C'} style={styles.speech}>
            <Text style={[styles.speechText, { color: s.ink }]} maxFontSizeMultiplier={1.15}>
              {english(text)}
            </Text>
          </Felt>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** A thought: a little cloud with what she's longing for. Tap it to help. */
export function Thought({ art, x, y, size, label, night, flip, onPress }: { art: ArtName; x: number; y: number; size: number; label: string; night: number; /** she is on its right */ flip?: boolean; onPress: () => void }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(t);
  }, [t]);
  const cloud = { position: 'absolute', left: -size * 0.18, top: -size * 0.18, width: size * 1.36, height: size * 1.36 } as const;
  const float = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * t.value }, { rotate: `${-1.5 + t.value * 3}deg` }] }));
  return (
    <Animated.View entering={ZoomIn.springify().damping(12)} exiting={FadeOut.duration(160)} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2 }}>
      <Puff x={size * (flip ? 0.79 : 0.06)} y={size * 0.78} s={size * 0.15} night={night} />
      <Puff x={size * (flip ? 1.01 : -0.1)} y={size * 0.92} s={size * 0.09} night={night} />
      <Animated.View style={float}>
        <Squish onPress={onPress} accessibilityLabel={label} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
          <Image source={ART.cloud1} style={cloud} contentFit="contain" />
          <Image source={ART.cloud1_n} style={[cloud, { opacity: night * 0.55 }]} contentFit="contain" />
          <Image source={ART[art]} style={{ width: size * 0.44, height: size * 0.44, marginTop: size * 0.02 }} contentFit="contain" />
        </Squish>
      </Animated.View>
    </Animated.View>
  );
}

function Puff({ x, y, s, night }: { x: number; y: number; s: number; night: number }) {
  return <View style={{ position: 'absolute', left: x, top: y, width: s, height: s, borderRadius: s, backgroundColor: night > 0.5 ? '#B9B4CC' : '#F5F1EB', boxShadow: 'inset 0px -2px 3px rgba(70,50,60,0.18), 0px 2px 4px rgba(60,28,12,0.15)' }} />;
}

const styles = StyleSheet.create({
  speech: { paddingHorizontal: 13, paddingVertical: 9 },
  speechText: { fontFamily: fonts.hand, fontSize: 14, lineHeight: 19 },
});
