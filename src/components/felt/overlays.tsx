import { Image } from 'expo-image';
import React, { useEffect, useRef } from 'react';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInUp, FadeOut, FadeOutUp, SlideInDown, SlideOutDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { ART } from '@/art';
import { useStore } from '@/lib/store';
import { fonts, useSkin, wool } from '@/theme';

import { FeltButton, TextLink } from './controls';
import { Felt } from './Felt';
import { Body, Heading } from './text';

/**
 * Everything that covers the screen lives in the same window as the app (no native modals), so the
 * phone's own buttons stay hidden and nothing jumps when a sheet opens.
 */
export function Veil({ children, onClose, align = 'center' }: { children: React.ReactNode; onClose: () => void; align?: 'center' | 'bottom' }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close.current();
      return true;
    });
    return () => sub.remove();
  }, []);
  return (
    <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.veil} accessibilityViewIsModal>
      <KeyboardAvoidingView behavior="padding" style={align === 'center' ? styles.center : styles.bottom}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onClose} />
        {children}
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

// ------------------------------------------------------------ questions

type Ask = { title: string; body: string; ok: string; cancel?: string; danger?: boolean };
const useAsk = create<{ ask: Ask | null; answer: ((v: boolean) => void) | null }>()(() => ({ ask: null, answer: null }));

/** A felt dialog instead of the system alert. Resolves to true when the person says yes. */
export function ask(question: Ask): Promise<boolean> {
  useAsk.getState().answer?.(false);
  return new Promise((resolve) => useAsk.setState({ ask: question, answer: resolve }));
}

export function AskHost() {
  const { ask: q, answer } = useAsk();
  const done = (v: boolean) => {
    useAsk.setState({ ask: null, answer: null });
    answer?.(v);
  };
  if (!q) return null;
  return (
    <Veil onClose={() => done(false)}>
      <Animated.View entering={ZoomIn.springify().damping(15).stiffness(260)} style={{ width: '100%', maxWidth: 360 }}>
        <Felt radius={28} inset={8} style={styles.dialog}>
          <Heading style={{ fontSize: 21, lineHeight: 27, textAlign: 'center' }}>{q.title}</Heading>
          <Body style={{ textAlign: 'center' }}>{q.body}</Body>
          <View style={{ gap: 4, marginTop: 6 }}>
            <FeltButton label={q.ok} color={q.danger ? wool.coralDeep : wool.orange} onPress={() => done(true)} />
            <TextLink label={q.cancel ?? 'Not now'} onPress={() => done(false)} />
          </View>
        </Felt>
      </Animated.View>
    </Veil>
  );
}

/** A small patch in the middle of the screen. */
export function Dialog({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  if (!visible) return null;
  return (
    <Veil onClose={onClose}>
      <Animated.View entering={ZoomIn.springify().damping(15).stiffness(260)} style={{ width: '100%', maxWidth: 380 }}>
        {children}
      </Animated.View>
    </Veil>
  );
}

// ------------------------------------------------------------ sheets

/** A big patch that slides up from the bottom. */
export function Sheet({ visible, onClose, title, right, children }: { visible: boolean; onClose: () => void; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const s = useSkin();
  if (!visible) return null;
  return (
    <Veil onClose={onClose} align="bottom">
      <Animated.View entering={SlideInDown.duration(300).easing(Easing.out(Easing.cubic))} exiting={SlideOutDown.duration(190)}>
        <Felt radius={32} inset={9} color={s.felt} outer={{ marginHorizontal: 8, marginBottom: Math.max(insets.bottom + 4, 12) }}>
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false} style={{ maxHeight: height - insets.top - 70 }} contentContainerStyle={styles.sheet}>
            <View style={styles.sheetHead}>
              <Heading style={{ flex: 1, fontSize: 22, lineHeight: 28 }}>{title}</Heading>
              {right}
              <CloseButton onPress={onClose} />
            </View>
            {children}
          </ScrollView>
        </Felt>
      </Animated.View>
    </Veil>
  );
}

/** Close: a cross-stitched button. */
export function CloseButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onPress} hitSlop={10} style={({ pressed }) => pressed && { transform: [{ scale: 0.92 }] }}>
      <Image source={ART.btn_coral} style={{ width: 44, height: 44 }} contentFit="contain" />
    </Pressable>
  );
}

// ------------------------------------------------------------ toasts

const TONE = { info: ART.btn_blue, good: ART.heart, bad: ART.btn_coral, fish: ART.coin, star: ART.star } as const;

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  const s = useSkin();
  return (
    <View pointerEvents="box-none" style={[styles.toasts, { top: insets.top + 6 }]}>
      {toasts.map((t) => (
        <Animated.View key={t.id} entering={FadeInUp.springify().damping(15)} exiting={FadeOutUp.duration(180)}>
          <Pressable onPress={() => dismiss(t.id)} accessibilityRole="alert">
            <Felt color={s.night ? '#5F4F6D' : '#FFFBF3'} radius={20} inset={4.5} thick={2} style={styles.toast}>
              <Image source={TONE[t.tone]} style={{ width: 28, height: 28 }} contentFit="contain" />
              <Text style={{ flexShrink: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: s.ink }} maxFontSizeMultiplier={1.2}>
                {t.text}
              </Text>
            </Felt>
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  veil: { ...StyleSheet.absoluteFill, zIndex: 60, backgroundColor: 'rgba(42,22,14,0.42)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  dialog: { padding: 24, gap: 10 },
  sheet: { padding: 22, paddingTop: 18, gap: 16 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  toasts: { position: 'absolute', left: 14, right: 14, gap: 8, alignItems: 'center', zIndex: 80 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 18, paddingVertical: 9, maxWidth: 480 },
});
