import { Image } from 'expo-image';
import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, Pressable, type StyleProp, StyleSheet, Text, TextInput, type TextInputProps, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { ART } from '@/art';
import { buzz } from '@/lib/haptics';
import { play } from '@/lib/sound';
import { fonts, mixHex, useSkin, wool } from '@/theme';

import { Felt } from './Felt';
import { Small, Strong } from './text';

const APressable = Animated.createAnimatedComponent(Pressable);

/** Squishy press, like pushing into something stuffed. */
export function Squish({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  depth = 0.95,
  sound = true,
  ...a11y
}: {
  children: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  depth?: number;
  sound?: boolean;
} & Pick<React.ComponentProps<typeof Pressable>, 'accessibilityLabel' | 'accessibilityRole' | 'accessibilityState' | 'accessibilityHint' | 'hitSlop' | 'testID'>) {
  const s = useSharedValue(1);
  // flatter means wider: stuffing has to go somewhere
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + (1 - s.value) * 0.35 }, { scaleY: s.value }] }));
  return (
    <APressable
      accessibilityRole="button"
      {...a11y}
      disabled={disabled}
      onPressIn={() => {
        s.value = withSpring(depth, { mass: 0.5, stiffness: 420, damping: 22 });
      }}
      onPressOut={() => {
        s.value = withSpring(1, { mass: 0.6, stiffness: 320, damping: 10 });
      }}
      onPress={() => {
        buzz();
        if (sound) play('pop');
        onPress?.();
      }}
      onLongPress={
        onLongPress
          ? () => {
              buzz('land');
              onLongPress();
            }
          : undefined
      }
      style={[style, disabled && { opacity: 0.5 }, anim]}
    >
      {children}
    </APressable>
  );
}

/** The big stitched button. */
export function FeltButton({
  label,
  onPress,
  color = wool.orange,
  textColor,
  loading,
  disabled,
  icon,
  style,
  small,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  textColor?: string;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const light = textColor ?? '#FFFFFF';
  const h = small ? 44 : 58;
  return (
    <Squish onPress={onPress} disabled={disabled || loading} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, busy: !!loading }} style={style}>
      <Felt color={color} radius={h / 2.3} stitch={mixHex(color, '#FFFFFF', textColor ? 0.05 : 0.66)} inset={6} thick={4} style={[styles.button, { minHeight: h, paddingHorizontal: small ? 16 : 24 }]}>
        {loading ? (
          <ActivityIndicator color={light} />
        ) : (
          <>
            {icon}
            <Text
              maxFontSizeMultiplier={1.15}
              numberOfLines={1}
              style={{ fontFamily: fonts.display, fontSize: small ? 15 : 18, lineHeight: small ? 20 : 24, color: light, textShadowColor: textColor ? 'transparent' : 'rgba(80,30,8,0.35)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 }}
            >
              {label}
            </Text>
          </>
        )}
      </Felt>
    </Squish>
  );
}

export function TextLink({ label, onPress, color }: { label: string; onPress: () => void; color?: string }) {
  const s = useSkin();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
      <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: color ?? s.ink2 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Text field on a woven label. */
export function Field({ label, style, error, ...p }: TextInputProps & { label?: string; error?: string | null }) {
  const s = useSkin();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Strong>{label}</Strong> : null}
      <Felt color={s.night ? '#5D4E6B' : '#FFFAF1'} stitch={error ? wool.coral : s.thread} radius={20} thick={2}>
        <TextInput
          placeholderTextColor={s.ink3}
          selectionColor={wool.orange}
          accessibilityLabel={label ?? p.placeholder}
          maxFontSizeMultiplier={1.2}
          {...p}
          style={[{ minHeight: 56, paddingHorizontal: 20, paddingVertical: 10, fontFamily: fonts.bold, fontSize: 18, color: s.ink }, NO_RING, style]}
        />
      </Felt>
      {error ? <Small style={{ color: s.night ? '#FFB9AE' : wool.coralDeep }}>{error}</Small> : null}
    </View>
  );
}

/** Pick one: the chosen option is a felt patch pinned on a strip. */
export function Segmented<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const s = useSkin();
  return (
    <View style={[styles.segment, { backgroundColor: s.night ? 'rgba(20,12,36,0.35)' : 'rgba(120,78,52,0.13)' }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              buzz();
              play('pop');
              onChange(o.value);
            }}
            style={{ flex: 1 }}
          >
            {on ? (
              <Felt color={s.felt} radius={16} inset={4.5} thick={2} fuzzy={false} style={styles.segItem}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.segText, { color: s.ink }]}>
                  {o.label}
                </Text>
              </Felt>
            ) : (
              <View style={styles.segItem}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[styles.segText, { color: s.ink2 }]}>
                  {o.label}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** On/off: a sewn button sliding along a buttonhole. */
export function ButtonToggle({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const s = useSkin();
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    x.value = withSpring(value ? 1 : 0, { mass: 0.6, stiffness: 260, damping: 16 });
  }, [value, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * 26 }, { rotate: `${x.value * 180}deg` }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        buzz();
        play('pop');
        onChange(!value);
      }}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <View style={[styles.hole, { backgroundColor: value ? wool.sage : s.night ? 'rgba(20,12,36,0.45)' : 'rgba(120,78,52,0.22)' }]}>
        <Animated.View style={[{ width: 34, height: 34 }, knob]}>
          <Image source={value ? ART.btn_sage : ART.btn_butter} style={{ width: 34, height: 34 }} contentFit="contain" />
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** The stitches already show which field is active; browsers don't need to draw their own frame. */
export const NO_RING = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 8 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  segment: { flexDirection: 'row', borderRadius: 20, padding: 4, gap: 4 },
  segItem: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segText: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  hole: { width: 62, height: 36, borderRadius: 18, justifyContent: 'center', paddingHorizontal: 1, boxShadow: 'inset 0px 2px 4px rgba(40,20,10,0.28)' },
});
