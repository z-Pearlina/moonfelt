import { router, useIsFocused } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CatMood } from '@/components/cat/director';
import { MOVE_MS } from '@/components/cat/director';
import { FeltButton } from '@/components/felt/controls';
import { Embroidered } from '@/components/felt/Embroidered';
import { Felt } from '@/components/felt/Felt';
import { Dialog } from '@/components/felt/overlays';
import { Body, Heading } from '@/components/felt/text';
import { Kitten } from '@/components/home/Kitten';
import { useStroll } from '@/components/home/stroll';
import { Room } from '@/components/room/Room';
import { makeStage } from '@/components/room/stage';
import { useTilt } from '@/components/room/tilt';
import { APP_NAME } from '@/lib/brand';
import { useDaylight } from '@/lib/daylight';
import { isDemo, isPractice, startDemo } from '@/lib/demo';
import { purr } from '@/lib/sound';
import { useStore } from '@/lib/store';
import { deviceTimeZone, dayIn } from '@/lib/time';
import { weatherFor } from '@/lib/weather';
import { fonts, useSkin } from '@/theme';

/** First impression: her room, at this very hour, and her waving at you. */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const skin = useSkin();
  const needsSetup = useStore((s) => s.needsSetup);
  const { light, hour } = useDaylight();
  const tilt = useTilt(focused);
  const stroll = useStroll();
  const [mood, setMood] = useState<{ mood: CatMood; key: number }>({ mood: 'idle', key: 0 });
  const [help, setHelp] = useState(false);
  // no server yet: she lives on this phone, and a pretend partner helps
  const practice = isPractice() || (needsSetup && !isDemo());
  const under = insets.bottom > 0 ? insets.bottom + 12 : 24;
  const footer = (practice ? 58 + 4 + 44 : 58 * 2 + 14) + under;
  const stage = useMemo(() => makeStage(width, height, height - footer - 12), [width, height, footer]);
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value.x * -1.4}deg` }] }));
  const night = Math.min(1, light.night * 1.1);
  const next = (m: CatMood) => setMood((x) => ({ mood: m, key: x.key + 1 }));

  // hello!
  useEffect(() => {
    if (!focused) return;
    const a = setTimeout(() => next('wave'), 900);
    const b = setTimeout(() => next('idle'), 900 + (MOVE_MS.wave ?? 1900));
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [focused]);

  const short = height < 700;
  return (
    <View style={styles.fill}>
      <Room stage={stage} light={light} hour={hour} theme="peach" tilt={tilt} active={focused} weather={weatherFor(dayIn(deviceTimeZone()))} />
      <Kitten
        stage={stage}
        stroll={stroll}
        label="A felt kitten with a crescent on her forehead"
        mood={mood.mood}
        moodKey={mood.key}
        scarf="mint"
        active={focused}
        night={night}
        light={{ amb: light.catAmb, lamp: light.catLamp, glow: light.night > 0.55 ? (light.night - 0.55) * 2.2 : 0 }}
        onStrokeStart={(zone) => {
          next(zone === 'belly' ? 'giggle' : 'pet');
          purr(true);
        }}
        onStrokeEnd={() => {
          purr(false);
          next('idle');
        }}
      />
      {/* the sign hangs above the window, never in front of it */}
      <Animated.View entering={FadeInUp.duration(600)} style={[styles.sign, { top: insets.top + 6, transformOrigin: ['50%', 0, 0] }, swing]}>
        <Felt radius={27} inset={6.5} style={{ paddingHorizontal: 28, paddingTop: 5, paddingBottom: short ? 7 : 11, alignItems: 'center' }}>
          <Embroidered text={APP_NAME} size={short ? 28 : 32} sew clear maxWidth={width - 110} />
          {short ? null : <Body style={{ fontSize: 14, lineHeight: 18, color: skin.ink2, textAlign: 'center', marginTop: -2 }}>One kitten, raised by two</Body>}
        </Felt>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(250).duration(500)} style={[styles.footer, { bottom: under }]}>
        {practice ? (
          <>
            <FeltButton
              label="Adopt a kitten"
              onPress={() => {
                if (!isDemo()) startDemo();
                router.push({ pathname: '/name', params: { next: 'create' } });
              }}
            />
            <View style={{ height: 44, justifyContent: 'center' }}>
              <Text accessibilityRole="button" onPress={() => setHelp(true)} style={styles.hint} maxFontSizeMultiplier={1.15}>
                How do I play with my partner?
              </Text>
            </View>
          </>
        ) : (
          <>
            <FeltButton label="Adopt a kitten" onPress={() => router.push({ pathname: '/name', params: { next: 'create' } })} />
            <FeltButton label="I have a code" color={skin.felt} textColor={skin.ink} onPress={() => router.push({ pathname: '/name', params: { next: 'join' } })} />
          </>
        )}
      </Animated.View>
      <Dialog visible={help} onClose={() => setHelp(false)}>
        <Felt radius={28} inset={8} style={{ padding: 24, gap: 10 }}>
          <Heading style={{ textAlign: 'center' }}>Two phones, one kitten</Heading>
          <Body>For now a pretend partner helps you. Your kitten lives on this phone and waits for you here.</Body>
          <Body>To raise one with your real partner, the app needs its own small, free home online. The README explains it step by step. After that, both of you just need a code.</Body>
          <FeltButton label="Got it" onPress={() => setHelp(false)} style={{ marginTop: 6 }} />
        </Felt>
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#C99B72', overflow: 'hidden' },
  sign: { position: 'absolute', alignSelf: 'center', alignItems: 'center' },
  footer: { position: 'absolute', left: 22, right: 22, gap: 6 },
  hint: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: '#FFF6EA', textAlign: 'center', textDecorationLine: 'underline', textShadowColor: 'rgba(50,24,10,0.75)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } },
});
