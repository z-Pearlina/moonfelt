import { router } from 'expo-router';
import React from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Linen } from '@/components/felt/Felt';
import { useSkin } from '@/theme';

/** A sheet of linen with a back button, room for one task, and the next step at the bottom. */
export function OnboardingScreen({ children, footer, back = true }: { children: React.ReactNode; footer?: React.ReactNode; back?: boolean }) {
  const insets = useSafeAreaInsets();
  const s = useSkin();
  return (
    <Linen>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 10, paddingHorizontal: 22, paddingBottom: 16, gap: 20 }}>
          <View style={{ height: 48, justifyContent: 'center' }}>
            {back ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} hitSlop={10} style={({ pressed }) => [styles.back, pressed && { transform: [{ scale: 0.92 }] }]}>
                <Svg width={48} height={48}>
                  <Path d="M29 13L17 24L29 35M18 24H37" transform="translate(0 1.4)" stroke="#2E160A" strokeOpacity={0.25} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <Path d="M29 13L17 24L29 35M18 24H37" stroke={s.thread} strokeWidth={4.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <Path d="M29 13L17 24L29 35M18 24H37" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={3.4} strokeDasharray={[1.4, 2.8]} fill="none" />
                </Svg>
              </Pressable>
            ) : null}
          </View>
          {children}
        </ScrollView>
        {footer ? <View style={{ paddingHorizontal: 22, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 14) + 8, gap: 10 }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </Linen>
  );
}

const styles = StyleSheet.create({ back: { width: 48, height: 48, marginLeft: -10 } });
