import React from 'react';
import { Text, type TextProps } from 'react-native';

import { fonts, useSkin } from '@/theme';

/** Puffy screen title. */
export function Title({ style, ...p }: TextProps) {
  const s = useSkin();
  return <Text maxFontSizeMultiplier={1.15} {...p} accessibilityRole="header" style={[{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: s.ink }, style]} />;
}
export function Heading({ style, ...p }: TextProps) {
  const s = useSkin();
  return <Text maxFontSizeMultiplier={1.2} {...p} style={[{ fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: s.ink }, style]} />;
}
export function Body({ style, ...p }: TextProps) {
  const s = useSkin();
  return <Text maxFontSizeMultiplier={1.3} {...p} style={[{ fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: s.ink }, style]} />;
}
export function Strong({ style, ...p }: TextProps) {
  const s = useSkin();
  return <Text maxFontSizeMultiplier={1.25} {...p} style={[{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: s.ink }, style]} />;
}
export function Small({ style, ...p }: TextProps) {
  const s = useSkin();
  return <Text maxFontSizeMultiplier={1.25} {...p} style={[{ fontFamily: fonts.body, fontSize: 14, lineHeight: 18, color: s.ink2 }, style]} />;
}
