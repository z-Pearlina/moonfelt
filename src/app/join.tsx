import { useIsFocused } from 'expo-router';
import React, { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useShallow } from 'zustand/react/shallow';

import { CatView } from '@/components/cat/CatView';
import { BeadInput } from '@/components/felt/Beads';
import { FeltButton } from '@/components/felt/controls';
import { Embroidered } from '@/components/felt/Embroidered';
import { Felt } from '@/components/felt/Felt';
import { Body, Small, Title } from '@/components/felt/text';
import { OnboardingScreen } from '@/components/Onboarding';
import { friendlyError } from '@/lib/errors';
import { enterHome } from '@/lib/nav';
import { requestNotifications } from '@/lib/notifications';
import { theirName } from '@/lib/people';
import { play } from '@/lib/sound';
import { useStore } from '@/lib/store';
import type { HomePreview } from '@/lib/types';
import { useSkin, wool } from '@/theme';

const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

export default function JoinScreen() {
  const { previewHome, joinHome, reclaimSpot } = useStore(useShallow((s) => ({ previewHome: s.previewHome, joinHome: s.joinHome, reclaimSpot: s.reclaimSpot })));
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const s = useSkin();
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<HomePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const find = async () => {
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      setPreview(await previewHome(code));
      play('chime');
    } catch (e) {
      setPreview(null);
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await requestNotifications();
      enterHome();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const reclaimable = preview?.members.filter((m) => m.can_reclaim) ?? [];
  return (
    <OnboardingScreen
      footer={
        !preview ? (
          <FeltButton label="Find the home" disabled={code.length !== 6} loading={busy} onPress={() => void find()} />
        ) : !preview.full ? (
          <FeltButton label={`Join and meet ${preview.cat_name}`} loading={busy} onPress={() => void finish(() => joinHome(code))} />
        ) : null
      }
    >
      <View style={{ gap: 4 }}>
        <Title>Thread the beads</Title>
        <Body style={{ color: s.ink2 }}>Type the six letters your partner sent you. They’re under Us in their app.</Body>
      </View>
      <Felt radius={26} inset={8} style={{ paddingVertical: 20 }}>
        <BeadInput
          value={code}
          size={Math.min(50, (width - 80) / 6 - 3)}
          onChange={(t) => {
            const next = clean(t);
            if (next.length > code.length) play('pop');
            setCode(next);
            setPreview(null);
            setError(null);
          }}
          onDone={() => void find()}
        />
      </Felt>
      {error ? <Body style={{ color: s.night ? '#FFB9AE' : wool.coralDeep, textAlign: 'center' }}>{error}</Body> : null}
      {preview ? (
        <Animated.View entering={FadeInDown.springify().damping(15)}>
          <Felt radius={26} inset={8} style={{ alignItems: 'center', paddingHorizontal: 20, paddingBottom: 22, paddingTop: 4, gap: 6 }}>
            <View style={{ height: 176 }}>
              <CatView ground size={190} mood="idle" scarf={preview.scarf} active={focused} light={s.night ? { amb: [0.85, 0.8, 0.87], lamp: [0.1, 0.06, 0.02], glow: 0.7 } : undefined} />
            </View>
            <Embroidered text={preview.cat_name} size={26} clear maxWidth={width - 110} />
            <Small>lives with {preview.members.map((m) => theirName(m.display_name)).join(' and ')}</Small>
            {preview.full ? (
              reclaimable.length ? (
                <View style={{ gap: 10, alignSelf: 'stretch', marginTop: 6 }}>
                  <Body style={{ textAlign: 'center' }}>This home is full. If you reinstalled the app, tap your name to get your place back.</Body>
                  {reclaimable.map((m) => (
                    <FeltButton key={m.user_id} small label={`I’m ${m.display_name}`} color={wool.sageDeep} disabled={busy} onPress={() => void finish(() => reclaimSpot(code, m.user_id))} />
                  ))}
                </View>
              ) : (
                <Body style={{ textAlign: 'center' }}>Two people already live in this home. Is one of them you, on a new phone or after reinstalling? Then come back in half an hour to take your place again.</Body>
              )
            ) : null}
          </Felt>
        </Animated.View>
      ) : null}
    </OnboardingScreen>
  );
}
