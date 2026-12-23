import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { CatView } from '@/components/cat/CatView';
import type { Stage } from '@/components/room/stage';

import type { Stroll } from './stroll';

/** The kitten, standing somewhere in her room. Further back she is smaller, close to you she is big. */
export function Kitten({ stage, stroll, label, ...cat }: { stage: Stage; stroll: Stroll; label: string } & Omit<React.ComponentProps<typeof CatView>, 'size' | 'place' | 'drive' | 'ground'>) {
  const { k } = stage;
  const size = 336 * k;
  const left = stage.sx(0);
  const { top } = stage;
  const { place } = stroll;
  const where = useAnimatedStyle(() => ({ transform: [{ translateX: left + place.value.x * k }, { translateY: top + place.value.y * k }, { scale: place.value.s }] }));
  return (
    <Animated.View style={[styles.feet, { left: -size * 0.4375, top: -size * 0.9297, width: size, height: size }, where]} accessible accessibilityRole="button" accessibilityLabel={label}>
      <CatView {...cat} size={size} ground="rug" place={place} drive={stroll.drive} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ feet: { position: 'absolute', transformOrigin: ['43.75%', '92.97%', 0] } });
