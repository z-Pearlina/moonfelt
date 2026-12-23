import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { SCARF_ART } from '@/art';
import { CatView } from '@/components/cat/CatView';
import type { CatMood } from '@/components/cat/director';
import { FeltButton, Field, Squish } from '@/components/felt/controls';
import { Embroidered } from '@/components/felt/Embroidered';
import { Felt } from '@/components/felt/Felt';
import { Body, Small, Strong, Title } from '@/components/felt/text';
import { OnboardingScreen } from '@/components/Onboarding';
import { friendlyError } from '@/lib/errors';
import { SCARVES } from '@/lib/game';
import { useStore } from '@/lib/store';
import type { Scarf } from '@/lib/types';
import { useSkin, wool } from '@/theme';

export default function CreateScreen() {
  const createHome = useStore((s) => s.createHome);
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const s = useSkin();
  const [name, setName] = useState('');
  const [scarf, setScarf] = useState<Scarf>('mint');
  const [mood, setMood] = useState<{ mood: CatMood; key: number }>({ mood: 'idle', key: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = name.trim().length >= 1;

  const create = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setError(null);
    try {
      await createHome(name.trim(), scarf);
      router.replace('/invite');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const cat = Math.min(270, width * 0.68);
  return (
    <OnboardingScreen footer={<FeltButton label="Adopt her" disabled={!ok} loading={busy} onPress={create} />}>
      <View style={{ gap: 4 }}>
        <Title>Meet your kitten</Title>
        <Body style={{ color: s.ink2 }}>Give her a name and a scarf. You can change both later.</Body>
      </View>
      <View style={{ alignItems: 'center', marginTop: -cat * 0.15 }}>
        <View style={{ height: cat * 0.93 }}>
          <CatView
            ground
            size={cat}
            mood={mood.mood}
            moodKey={mood.key}
            scarf={scarf}
            active={focused}
            light={s.night ? { amb: [0.85, 0.8, 0.87], lamp: [0.1, 0.06, 0.02], glow: 0.7 } : undefined}
            onStrokeStart={(zone) => setMood((m) => ({ mood: zone === 'belly' ? 'giggle' : 'pet', key: m.key + 1 }))}
            onStrokeEnd={() => setMood((m) => ({ mood: 'idle', key: m.key + 1 }))}
          />
        </View>
        <Felt radius={18} inset={5} style={{ height: 64, minWidth: 180, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' }}>
          {ok ? <Embroidered text={name.trim()} size={24} clear maxWidth={width - 130} /> : <Small>her name goes here</Small>}
        </Felt>
      </View>
      <Field value={name} onChangeText={setName} placeholder="Mishmish" maxLength={16} autoCapitalize="words" returnKeyType="done" accessibilityLabel="Kitten’s name" error={error} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -22 }} contentContainerStyle={styles.scarves}>
        {SCARVES.filter((x) => x.set === undefined).map((x) => {
          const on = x.id === scarf;
          return (
            <Squish
              key={x.id}
              onPress={() => {
                setScarf(x.id);
                setMood((m) => ({ mood: 'twirl', key: m.key + 1 }));
                setTimeout(() => setMood((m) => ({ mood: 'idle', key: m.key + 1 })), 1050);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${x.name} scarf`}
            >
              <Felt color={on ? s.felt : s.feltAlt} stitch={on ? wool.orange : null} radius={18} inset={5} thick={on ? 3 : 1} fuzzy={on} style={styles.scarf}>
                <Image source={SCARF_ART[x.id]} style={{ width: 64, height: 48 }} contentFit="contain" />
                <Strong style={{ fontSize: 13, lineHeight: 17, color: on ? s.ink : s.ink2 }}>{x.name}</Strong>
              </Felt>
            </Squish>
          );
        })}
      </ScrollView>
    </OnboardingScreen>
  );
}

const styles = StyleSheet.create({
  scarves: { gap: 10, paddingHorizontal: 22, paddingVertical: 8 },
  scarf: { width: 88, alignItems: 'center', gap: 4, paddingVertical: 11 },
});
