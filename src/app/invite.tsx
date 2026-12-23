import * as Clipboard from 'expo-clipboard';
import { useIsFocused } from 'expo-router';
import React from 'react';
import { Platform, Pressable, Share, useWindowDimensions, View } from 'react-native';

import { Beads } from '@/components/felt/Beads';
import { FeltButton } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import { Body, Small, Strong, Title } from '@/components/felt/text';
import { OnboardingScreen } from '@/components/Onboarding';
import { RoomPreview } from '@/components/room/RoomPreview';
import { english } from '@/lib/bidi';
import { APP_NAME } from '@/lib/brand';
import { isPractice } from '@/lib/demo';
import { enterHome } from '@/lib/nav';
import { requestNotifications } from '@/lib/notifications';
import { play } from '@/lib/sound';
import { useStore } from '@/lib/store';
import { useSkin, wool } from '@/theme';

export default function InviteScreen() {
  const home = useStore((s) => s.home);
  const cat = useStore((s) => s.cat);
  const toast = useStore((s) => s.toast);
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const s = useSkin();
  if (!home || !cat) return null;

  const copy = async () => {
    await Clipboard.setStringAsync(home.code).catch(() => {});
    play('pop');
    toast('Code copied', 'good');
  };
  const share = async () => {
    if (Platform.OS === 'web') return copy();
    await Share.share({ message: `Come raise ${cat.name} with me in ${APP_NAME}! Open the app, tap “I have a code” and enter: ${home.code}` }).catch(() => {});
  };
  const done = async () => {
    await requestNotifications();
    enterHome();
  };

  return (
    <OnboardingScreen back={false} footer={<FeltButton label={`Go to ${cat.name}’s room`} onPress={() => void done()} />}>
      <View style={{ alignItems: 'center', marginTop: -48 }}>
        <RoomPreview width={Math.min(300, width - 60, height * 0.35)} room={cat.room} scarf={cat.scarf} mood="yum" moodKey={1} active={focused} />
      </View>
      <View style={{ gap: 4 }}>
        <Title style={{ textAlign: 'center' }}>{english(`${cat.name} is home!`)}</Title>
        <Body style={{ color: s.ink2, textAlign: 'center' }}>{isPractice() ? 'A pretend partner will drop by soon and help you look after her.' : 'She needs both of you. Send your partner this bracelet:'}</Body>
      </View>
      {isPractice() ? (
        <Felt radius={26} inset={8} style={{ paddingHorizontal: 22, paddingVertical: 20, gap: 6 }}>
          <Strong>Your partner is pretend for now</Strong>
          <Small>Your kitten lives on this phone for now. The README shows how to give the app its own free home online, so your real partner can join.</Small>
        </Felt>
      ) : (
        <>
      <Felt radius={26} inset={8} style={{ paddingHorizontal: 20, paddingVertical: 22, gap: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Copy code ${home.code.split('').join(' ')}`} onPress={() => void copy()}>
          <Beads code={home.code} size={Math.min(47, (width - 96) / 6 - 3)} />
        </Pressable>
        <FeltButton label="Share the code" color={wool.blueDeep} onPress={() => void share()} />
      </Felt>
      <Small style={{ textAlign: 'center' }}>You can find it again anytime under Us.</Small>
        </>
      )}
    </OnboardingScreen>
  );
}
