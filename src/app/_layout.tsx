import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CAT_TEXTURES } from '@/components/cat/textures';
import { FeltButton } from '@/components/felt/controls';
import { Felt, Linen } from '@/components/felt/Felt';
import { AskHost, ToastHost } from '@/components/felt/overlays';
import { Body, Heading, Small, Title } from '@/components/felt/text';
import { preloadTextures } from '@/components/gl/images';
import { ROOM_TEXTURES } from '@/components/room/Room';
import { useDaylight } from '@/lib/daylight';
import { resumeDemo, startDemo, tellPreview } from '@/lib/demo';
import { useLevelUps } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { useStore } from '@/lib/store';
import { isConfigured } from '@/lib/supabase';
import { DAY, fontFiles, NIGHT, SkinContext, wool } from '@/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

/** Pages that only make sense with a kitten. */
const INSIDE = new Set(['home', 'quests', 'album', 'shop', 'us', 'search', 'play']);

const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const [artReady, setArtReady] = useState(false);
  const phase = useStore((s) => s.phase);
  const hasHome = useStore((s) => !!s.home);
  const fullscreen = usePrefs((p) => p.fullscreen);
  const segments = useSegments();
  const { light, hour } = useDaylight();
  useLevelUps();
  const skin = light.night > 0.5 ? NIGHT : DAY;

  useEffect(() => {
    if (DEMO) startDemo({ home: true });
    // no server yet, but a kitten is already living on this phone
    else if (isConfigured || !resumeDemo()) void useStore.getState().boot();
    // the kitten and her room are decoded behind the splash screen, so nothing pops in later
    const patience = setTimeout(() => setArtReady(true), 6000);
    void preloadTextures([...CAT_TEXTURES, ...ROOM_TEXTURES]).then(() => setArtReady(true));
    return () => clearTimeout(patience);
  }, []);

  const ready = (fontsLoaded || !!fontError) && artReady && phase !== 'booting';
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  useEffect(() => {
    if (ready) tellPreview({ night: skin.night, hour });
  }, [ready, skin.night, hour]);

  // whoever loses their home (left, or their place was taken) goes back to the start
  useEffect(() => {
    if (!ready || phase !== 'ready') return;
    const top = segments[0];
    if (!hasHome && INSIDE.has(top ?? '')) {
      if (router.canDismiss()) router.dismissAll();
      router.replace('/welcome');
    }
  }, [ready, phase, hasHome, segments]);

  const options = useMemo(() => ({ headerShown: false, contentStyle: { backgroundColor: skin.linen }, animation: 'fade' as const }), [skin]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SkinContext.Provider value={skin}>
        <View style={{ flex: 1, backgroundColor: skin.linen }}>
          <StatusBar style={skin.night ? 'light' : 'dark'} />
          {/* her room gets the whole screen; the phone's buttons are one swipe away */}
          {Platform.OS === 'android' ? <NavigationBar hidden={fullscreen} style={skin.night ? 'light' : 'dark'} /> : null}
          {phase === 'error' ? (
            <BootError />
          ) : (
            <Stack screenOptions={options}>
              <Stack.Screen name="index" />
              <Stack.Screen name="home" />
              {['quests', 'album', 'shop', 'us'].map((name) => (
                <Stack.Screen key={name} name={name} options={{ animation: 'slide_from_right' }} />
              ))}
              <Stack.Screen name="search" options={{ animation: 'slide_from_bottom' }} />
              {/* fingers go everywhere in a game: a swipe from the edge must not end it */}
              {['play/stitch', 'play/tower', 'play/snacks', 'play/peek'].map((name) => (
                <Stack.Screen key={name} name={name} options={{ gestureEnabled: false }} />
              ))}
            </Stack>
          )}
          <ToastHost />
          <AskHost />
        </View>
      </SkinContext.Provider>
    </GestureHandlerRootView>
  );
}

/** No server yet, or no connection: always a way forward, never a dead end. */
function BootError() {
  const needsSetup = useStore((s) => s.needsSetup);
  const bootError = useStore((s) => s.bootError);
  const boot = useStore((s) => s.boot);
  return (
    <Linen>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 22, gap: 18, flexGrow: 1, justifyContent: 'center' }}>
          <Title>{needsSetup ? 'Almost there' : 'Hmm…'}</Title>
          {needsSetup ? (
            <>
              <Body>The app isn’t connected to your Supabase project yet. You can already play with a pretend partner.</Body>
              <FeltButton label="Start playing" onPress={() => startDemo()} />
              <Felt radius={24} inset={7} style={{ padding: 20, gap: 8 }}>
                <Heading>To play with your real partner</Heading>
                <Body style={{ fontSize: 15 }}>
                  1. Copy the file .env.example to a new file called .env{'\n'}
                  2. Paste your Supabase project URL and publishable key into it{'\n'}
                  3. Stop the dev server and start it again with npx expo start -c
                </Body>
                <Small>The README explains every step.</Small>
              </Felt>
            </>
          ) : (
            <>
              <Body>{bootError}</Body>
              <FeltButton label="Try again" onPress={() => void boot()} />
              <FeltButton label="Play with a pretend partner" color={wool.blueDeep} onPress={() => startDemo()} />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Linen>
  );
}
