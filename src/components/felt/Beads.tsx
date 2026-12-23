import { Image } from 'expo-image';
import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ART } from '@/art';
import { NO_RING } from '@/components/felt/controls';
import { fonts, useSkin, wool } from '@/theme';

const TINTS = [wool.coralDeep, wool.blueDeep, wool.orangeDeep, wool.sageDeep, '#7A5FA3', wool.butterDeep];

function String_({ width, height }: { width: number; height: number }) {
  const s = useSkin();
  const y = height / 2;
  const d = `M-6 ${y - 9}C${width * 0.08} ${y - 2} ${width * 0.12} ${y} ${width * 0.2} ${y}H${width * 0.8}C${width * 0.88} ${y} ${width * 0.92} ${y - 2} ${width + 6} ${y - 9}`;
  return (
    <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path d={d} transform="translate(0 1.4)" stroke="#2E160A" strokeOpacity={0.22} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d={d} stroke={s.thread} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Path d={d} stroke="#FFFFFF" strokeOpacity={0.4} strokeWidth={2} strokeDasharray={[0.9, 1.9]} fill="none" />
    </Svg>
  );
}

/** The home code as letter beads on a thread. */
export function Beads({ code, size = 46 }: { code: string; size?: number }) {
  const letters = code.split('');
  const w = letters.length * (size + 3);
  return (
    <View accessible accessibilityLabel={`Code ${letters.join(' ')}`} style={{ width: w, height: size + 10, alignSelf: 'center', justifyContent: 'center' }}>
      <String_ width={w} height={size + 10} />
      <View style={styles.row}>
        {letters.map((c, i) => (
          <Bead key={i} c={c} i={i} size={size} />
        ))}
      </View>
    </View>
  );
}

function Bead({ c, i, size }: { c: string; i: number; size: number }) {
  return (
    <Animated.View entering={ZoomIn.delay(60 * i).springify()}>
      <View style={{ width: size + 3, height: size + 3, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${[-4, 3, -2, 5, -3, 2][i % 6]}deg` }] }}>
        <View style={{ position: 'absolute', width: size * 0.76, height: size * 0.76, borderRadius: size * 0.2, boxShadow: '0px 2px 4px rgba(84,42,18,0.34)' }} />
        <Image source={ART.bead} style={{ position: 'absolute', width: size * 1.34, height: size * 1.34 }} contentFit="contain" />
        <Text maxFontSizeMultiplier={1} style={{ fontFamily: fonts.display, fontSize: size * 0.5, lineHeight: size * 0.66, color: TINTS[i % TINTS.length] }}>
          {c}
        </Text>
      </View>
    </Animated.View>
  );
}

/** Type a code and watch each letter turn into a bead. */
export function BeadInput({ value, onChange, onDone, length = 6, size = 48 }: { value: string; onChange: (v: string) => void; onDone?: () => void; length?: number; size?: number }) {
  const s = useSkin();
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focus, setFocus] = useState(false);
  const w = length * (size + 3);
  return (
    <Pressable accessible={false} onPress={() => ref.current?.focus()} style={{ width: w, height: size + 16, alignSelf: 'center', justifyContent: 'center' }}>
      <String_ width={w} height={size + 16} />
      <View style={styles.row}>
        {Array.from({ length }, (_, i) =>
          value[i] ? (
            <Bead key={`${i}${value[i]}`} c={value[i]} i={i} size={size} />
          ) : (
            <View key={i} style={{ width: size + 3, alignItems: 'center' }}>
              <View
                style={{
                  width: size * 0.72,
                  height: size * 0.72,
                  borderRadius: size * 0.2,
                  borderWidth: 2,
                  borderStyle: 'dashed',
                  borderColor: focus && i === value.length ? wool.orange : s.ink3,
                  backgroundColor: s.linen,
                }}
              />
            </View>
          ),
        )}
      </View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onSubmitEditing={onDone}
        maxLength={length}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
        accessibilityLabel="Invite code"
        placeholder="ABC234"
        placeholderTextColor="transparent"
        caretHidden
        style={[styles.ghost, NO_RING]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  ghost: { ...StyleSheet.absoluteFill, opacity: 0.02, color: 'transparent' } as object,
});
