import React, { memo, useEffect, useMemo } from 'react';
import { type StyleProp, Text, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { fonts, useSkin } from '@/theme';

import { canEmbroider, embroider } from './embroider';

const APath = Animated.createAnimatedComponent(Path);
const LONG = 4000;

type Props = {
  text: string;
  /** height of a capital letter */
  size?: number;
  color?: string;
  weight?: number;
  /** shrink to fit */
  maxWidth?: number;
  /** sew it in front of you */
  sew?: boolean;
  /** keep what comes below clear of the tails of p, g and f */
  clear?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Text sewn in stem stitch. Names people type get embroidered for real; other scripts fall back to type. */
export const Embroidered = memo(function Embroidered({ text, size = 22, color, weight, maxWidth, sew, clear, style }: Props) {
  const skin = useSkin();
  const thread = color ?? skin.thread;
  const ok = useMemo(() => canEmbroider(text), [text]);
  const art = useMemo(() => (ok ? embroider(text, size) : null), [ok, text, size]);
  const p = useSharedValue(sew ? 0 : 1);
  useEffect(() => {
    if (!sew) return;
    p.value = 0;
    p.value = withTiming(1, { duration: 700 + text.length * 130, easing: Easing.inOut(Easing.quad) });
  }, [sew, text, p]);
  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: LONG * (1 - p.value) }));
  const twistProps = useAnimatedProps(() => ({ strokeOpacity: p.value > 0.98 ? 0.34 : 0 }));

  if (!art) {
    return (
      <Text accessibilityRole="text" numberOfLines={1} style={[{ fontFamily: fonts.hand, fontSize: size * 1.05, lineHeight: size * 1.6, color: thread, maxWidth, textAlign: 'left' }, style as object]} maxFontSizeMultiplier={1.1}>
        {text}
      </Text>
    );
  }
  const fit = maxWidth && art.width > maxWidth ? maxWidth / art.width : 1;
  const w = weight ?? Math.max(1.5, size * 0.115);
  const drawn = art.height + art.tail;
  // with tails the letters sit lower in their box, so lift them back to the middle
  const lift = clear && art.tail ? -0.155 * size * fit : 0;
  const dash = sew ? { strokeDasharray: [LONG, LONG] } : null;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={text} style={[{ width: art.width * fit, height: (clear ? drawn : art.height) * fit, marginTop: lift }, style]}>
      <Svg width={art.width * fit} height={drawn * fit} viewBox={`0 0 ${art.width} ${drawn}`} style={{ position: 'absolute', left: 0, top: 0 }}>
        <APath d={art.d} animatedProps={sew ? lineProps : undefined} {...dash} transform="translate(0 1)" stroke="#2E160A" strokeOpacity={0.28} strokeWidth={w + 0.7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <APath d={art.d} animatedProps={sew ? lineProps : undefined} {...dash} stroke={thread} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        {/* the twist of the thread */}
        <APath d={art.d} animatedProps={sew ? twistProps : undefined} stroke="#FFFFFF" strokeOpacity={sew ? 0 : 0.34} strokeWidth={w * 0.82} strokeDasharray={[w * 0.32, w * 0.62]} fill="none" />
      </Svg>
    </View>
  );
});
