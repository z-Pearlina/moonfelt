import { Image } from 'expo-image';
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ART, type ArtName } from '@/art';
import { Squish } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import { ringStitches } from '@/components/felt/shapes';
import { fonts, mixHex } from '@/theme';

type Props = {
  label: string;
  art: ArtName;
  /** wool of the cushion */
  cloth: string;
  thread: string;
  /** 0-100: how many stitches are left */
  meter?: number;
  low?: boolean;
  price?: number;
  size: number;
  night?: number;
  onPress: () => void;
};

/** A round felt cushion: picture, name and how she is doing, all in one. Its stitches come undone as the need grows. */
export function CareButton({ label, art, cloth, thread, meter, low, price, size, night = 0, onPress }: Props) {
  const count = size > 92 ? 26 : 22;
  const filled = meter === undefined ? count : Math.max(0, Math.min(count, Math.round((meter / 100) * count)));
  const [on, off] = useMemo(() => ringStitches(size / 2, size / 2, size / 2 - 7.5, count, filled), [size, count, filled]);
  const tug = useSharedValue(0);
  useEffect(() => {
    if (low)
      tug.value = withRepeat(
        withSequence(withDelay(1400, withTiming(1, { duration: 110 })), withTiming(-1, { duration: 130 }), withTiming(0.6, { duration: 120 }), withTiming(0, { duration: 160, easing: Easing.out(Easing.quad) })),
        -1,
      );
    else {
      cancelAnimation(tug);
      tug.value = 0;
    }
  }, [low, tug]);
  const wiggle = useAnimatedStyle(() => ({ transform: [{ rotate: `${tug.value * 9}deg` }, { scale: 1 + Math.abs(tug.value) * 0.07 }] }));
  const dark = night > 0.5;
  const wool = dark ? mixHex(cloth, '#33264A', 0.52) : cloth;
  return (
    <Squish onPress={onPress} accessibilityLabel={`${label}${meter === undefined ? '' : `, ${Math.round(meter)} percent`}${price ? `, costs ${price} fish` : ''}`} depth={0.93}>
      <Felt color={wool} radius={size / 2} stitch={null} thick={4} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, boxShadow: `inset 0px -${size * 0.07}px ${size * 0.12}px rgba(90,40,15,${dark ? 0.34 : 0.17}), inset 0px ${size * 0.04}px ${size * 0.08}px rgba(255,255,255,${dark ? 0.1 : 0.55})` }]} />
        <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Path d={off} stroke={dark ? '#FFF1DE' : '#4A2E20'} strokeOpacity={0.2} strokeWidth={2} strokeLinecap="round" fill="none" />
          <Path d={on} transform="translate(0 1)" stroke="#3A1E0E" strokeOpacity={0.25} strokeWidth={3.7} strokeLinecap="round" fill="none" />
          <Path d={on} stroke={thread} strokeWidth={3.2} strokeLinecap="round" fill="none" />
          <Path d={on} transform="translate(0 -0.5)" stroke="#FFFFFF" strokeOpacity={0.36} strokeWidth={1.1} strokeLinecap="round" fill="none" />
        </Svg>
        <Animated.View style={[{ marginTop: -size * 0.045 }, wiggle]}>
          <Image source={ART[art]} style={{ width: size * 0.5, height: size * 0.5 }} contentFit="contain" />
        </Animated.View>
        <Text style={{ fontFamily: fonts.display, fontSize: size * 0.158, lineHeight: size * 0.21, marginTop: -size * 0.035, color: dark ? '#FCEFDD' : '#5A3322' }} numberOfLines={1} maxFontSizeMultiplier={1}>
          {label}
        </Text>
      </Felt>
      {price ? (
        <View style={styles.price}>
          <Felt color={dark ? '#5F4F6D' : '#FFF8EC'} radius={11} inset={3} thick={1.5} fuzzy={false} stitch={null} style={styles.priceIn}>
            <Text style={[styles.priceText, { color: dark ? '#FCEFDD' : '#5A3322' }]} maxFontSizeMultiplier={1}>
              {price}
            </Text>
            <Image source={ART.coin} style={{ width: 15, height: 15 }} contentFit="contain" />
          </Felt>
        </View>
      ) : null}
    </Squish>
  );
}

const styles = StyleSheet.create({
  price: { position: 'absolute', top: -3, right: -5 },
  priceIn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, height: 22 },
  priceText: { fontFamily: fonts.display, fontSize: 11.5, lineHeight: 15 },
});
