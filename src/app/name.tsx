import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { FeltButton, Field } from '@/components/felt/controls';
import { Embroidered } from '@/components/felt/Embroidered';
import { Felt } from '@/components/felt/Felt';
import { Body, Title } from '@/components/felt/text';
import { OnboardingScreen } from '@/components/Onboarding';
import { useStore } from '@/lib/store';
import { fonts, useSkin, wool } from '@/theme';

export default function NameScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const s = useSkin();
  const setDraftName = useStore((st) => st.setDraftName);
  const [name, setName] = useState(useStore.getState().draftName);
  const ok = name.trim().length >= 1;
  const go = () => {
    if (!ok) return;
    setDraftName(name.trim());
    router.push(next === 'join' ? '/join' : '/create');
  };
  return (
    <OnboardingScreen footer={<FeltButton label="Continue" disabled={!ok} onPress={go} />}>
      <View style={{ gap: 4 }}>
        <Title>What’s your name?</Title>
        <Body style={{ color: s.ink2 }}>Your partner will see it on everything you do for the kitten.</Body>
      </View>
      {/* a name tag, sewn while you type */}
      <Felt color={wool.coral} radius={24} inset={7} stitch="#FFE9DF" outer={{ transform: [{ rotate: '-2deg' }], marginHorizontal: 10 }} style={{ padding: 14, gap: 10 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: '#FFFFFF', textAlign: 'center' }} maxFontSizeMultiplier={1.1}>
          Hello, my name is
        </Text>
        <Felt color="#FFFAF1" radius={14} stitch={null} flat fuzzy={false} style={{ height: 96, alignItems: 'center', justifyContent: 'center' }}>
          <Embroidered text={name.trim() || '…'} size={36} clear maxWidth={240} color={wool.blueDeep} />
        </Felt>
      </Felt>
      <Field value={name} onChangeText={setName} placeholder="Your name" maxLength={20} autoFocus returnKeyType="next" onSubmitEditing={go} autoCapitalize="words" accessibilityLabel="Your name" />
    </OnboardingScreen>
  );
}
