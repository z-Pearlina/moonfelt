import { Image } from 'expo-image';
import React, { memo, useMemo, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { mixHex, useSkin } from '@/theme';

import { fuzzPath, roundRectPath } from './shapes';

const FELT = require('@/assets/felt/ui/felt.webp');
const LINEN = require('@/assets/felt/ui/linen.webp');
const TILE = 260;

/** Real wool (or linen) strands laid over a flat colour. Tiles are seamless. */
export const Strands = memo(function Strands({ w, h, kind = 'felt', opacity = 1, shift = 0 }: { w: number; h: number; kind?: 'felt' | 'linen'; opacity?: number; shift?: number }) {
  const cols = Math.ceil((w + shift) / TILE);
  const rows = Math.ceil((h + shift) / TILE);
  if (w < 1 || h < 1) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      {Array.from({ length: cols * rows }, (_, i) => (
        <Image
          key={i}
          source={kind === 'felt' ? FELT : LINEN}
          style={{ position: 'absolute', width: TILE, height: TILE, left: (i % cols) * TILE - shift, top: Math.floor(i / cols) * TILE - shift }}
          contentFit="fill"
        />
      ))}
    </View>
  );
});

type FeltProps = ViewProps & {
  color?: string;
  radius?: number;
  /** thread colour; null for no stitching */
  stitch?: string | null;
  inset?: number;
  fuzzy?: boolean;
  /** thickness of the felt sheet in points */
  thick?: number;
  flat?: boolean;
  outer?: StyleProp<ViewStyle>;
};

/** A cut piece of felt: soft edge, visible fibres, running stitch. The app's card. */
export function Felt({ color, radius = 22, stitch, inset = 7, fuzzy = true, thick = 3, flat, style, outer, children, ...rest }: FeltProps) {
  const skin = useSkin();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const base = color ?? skin.felt;
  const edge = mixHex(base, skin.night ? '#140E22' : '#8A5A34', skin.night ? 0.42 : 0.26);
  const thread = stitch === undefined ? skin.thread : stitch;
  const { w, h } = box;
  const paths = useMemo(() => {
    if (!w || !h) return null;
    const seed = Math.round(w * 3 + h * 7 + radius);
    return {
      fuzz: fuzzy ? fuzzPath(w, h, radius, seed) : '',
      seam: roundRectPath(inset, inset, w - inset * 2, h - inset * 2, Math.max(2, radius - inset)),
    };
  }, [w, h, radius, inset, fuzzy]);
  return (
    <View
      {...rest}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (Math.abs(width - w) > 0.5 || Math.abs(height - h) > 0.5) setBox({ w: width, h: height });
        rest.onLayout?.(e);
      }}
      style={outer}
    >
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            backgroundColor: base,
            boxShadow: flat
              ? undefined
              : `0px ${thick}px 0px ${edge}, 0px ${thick + 6}px 16px rgba(${skin.night ? '10,6,24,0.45' : '92,50,22,0.20'})`,
          },
        ]}
      />
      {paths && fuzzy ? (
        <Svg pointerEvents="none" width={w + 16} height={h + 16} viewBox={`-8 -8 ${w + 16} ${h + 16}`} style={styles.fuzz}>
          <Path d={paths.fuzz} stroke={mixHex(base, skin.night ? '#8E7FB0' : '#FFFFFF', 0.22)} strokeWidth={0.6} strokeLinecap="round" fill="none" />
        </Svg>
      ) : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
        <Strands w={w} h={h} opacity={skin.night ? 0.62 : 0.8} shift={Math.round((w * 13 + h * 7) % 120)} />
      </View>
      {paths && thread ? <Seam d={paths.seam} w={w} h={h} color={thread} /> : null}
      <View style={style}>{children}</View>
    </View>
  );
}

/** A running stitch along any path: a shadow, the thread, and a glint of light on it. */
export function Seam({ d, w, h, color, width = 1.7, dash = [6, 4.6] }: { d: string; w: number; h: number; color: string; width?: number; dash?: [number, number] }) {
  return (
    <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
      <Path d={d} transform="translate(0 0.9)" stroke="#3A1E0E" strokeOpacity={0.22} strokeWidth={width + 0.5} strokeDasharray={dash} strokeLinecap="round" fill="none" />
      <Path d={d} stroke={color} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" fill="none" />
      <Path d={d} transform="translate(0 -0.35)" stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={width * 0.4} strokeDasharray={dash} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/** The linen every screen (except the room) is sewn onto. */
export function Linen({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const skin = useSkin();
  const [box, setBox] = useState({ w: 0, h: 0 });
  return (
    <View
      style={[{ flex: 1, backgroundColor: skin.linen }, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== box.w || height !== box.h) setBox({ w: width, h: height });
      }}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <Strands w={box.w} h={box.h} kind="linen" opacity={skin.night ? 0.5 : 0.85} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fuzz: { position: 'absolute', left: -8, top: -8 } });
