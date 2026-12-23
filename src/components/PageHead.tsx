import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { ART } from '@/art';
import { Squish } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import { Small, Title } from '@/components/felt/text';
import { wool } from '@/theme';

/** Back to her room, from anywhere. */
export function goHome() {
  if (router.canGoBack()) router.back();
  else router.replace('/home');
}

export function HomeButton({ onPress = goHome, label = 'Back to her room' }: { onPress?: () => void; label?: string }) {
  return (
    <Squish onPress={onPress} accessibilityLabel={label} hitSlop={8}>
      <Felt radius={18} inset={4} thick={2.5} stitch={wool.coral} style={styles.home}>
        <Image source={ART.house} style={{ width: 37, height: 37 }} contentFit="contain" />
      </Felt>
    </Squish>
  );
}

/** Top of every page: the way home, the title, and whatever belongs on the right. */
export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <HomeButton />
      <View style={{ flex: 1, gap: 0 }}>
        <Title style={{ fontSize: 26, lineHeight: 31 }} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Title>
        {sub ? <Small numberOfLines={2}>{sub}</Small> : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  home: { width: 52, height: 50, alignItems: 'center', justifyContent: 'center' },
});
