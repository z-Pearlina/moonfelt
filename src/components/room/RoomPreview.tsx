import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import type { CatMood } from '@/components/cat/director';
import { Kitten } from '@/components/home/Kitten';
import { useStroll } from '@/components/home/stroll';
import { Bowl } from '@/components/home/Toy';
import { useDaylight } from '@/lib/daylight';
import type { RoomTheme, Scarf } from '@/lib/types';
import { mixHex, useSkin } from '@/theme';

import { showroom } from './lighting';
import { Room } from './Room';
import type { Stage } from './stage';

const FROM = 226;
const TO = 640;
/** How tall the preview is for a given width. */
export const previewHeight = (width: number) => ((TO - FROM) * width) / 430;

/** Her real room, a little smaller, so you see exactly what you are about to buy. */
export function RoomPreview({ width, room, scarf, mood, moodKey, active }: { width: number; room: RoomTheme; scarf: Scarf; mood: CatMood; moodKey: number; active: boolean }) {
  const skin = useSkin();
  const tilt = useSharedValue({ x: 0, y: 0 });
  const stroll = useStroll();
  const { light: real, hour } = useDaylight();
  const light = useMemo(() => showroom(real), [real]);
  const height = previewHeight(width);
  const stage = useMemo<Stage>(() => {
    const k = width / 430;
    const top = -FROM * k;
    return { k, top, width, height, sx: (x) => x * k, sy: (y) => top + y * k };
  }, [width, height]);
  const { k } = stage;
  const catLight = useMemo(() => ({ amb: light.catAmb, lamp: light.catLamp, glow: light.night > 0.55 ? (light.night - 0.55) * 2.2 : 0 }), [light]);
  const wood = skin.night ? '#8A6547' : '#DDB07A';
  const r = 30;
  return (
    <View style={{ width: width + 16, height: height + 16, padding: 8, borderRadius: r + 6, backgroundColor: wood, boxShadow: `inset 0px 1.5px 0px ${mixHex(wood, '#FFFFFF', 0.4)}, inset 0px -2px 0px ${mixHex(wood, '#3A1E0E', 0.25)}, 0px 4px 0px ${mixHex(wood, '#3A1E0E', 0.42)}, 0px 12px 20px rgba(${skin.night ? '8,4,20,0.5' : '92,50,22,0.28'})` }}>
      <View style={{ width, height, borderRadius: r, overflow: 'hidden', backgroundColor: '#C99B72' }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 20 * k, top: 0, width, height }}>
          <Room stage={stage} light={light} hour={hour} theme={room} tilt={tilt} active={active} />
          <Bowl stage={stage} food={80} night={light.night * 0.6} />
          <Kitten stage={stage} stroll={stroll} label="Your kitten, trying it on" mood={mood} moodKey={moodKey} scarf={scarf} active={active} light={catLight} night={light.night * 0.6} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: r, boxShadow: 'inset 0px 4px 10px rgba(52,28,18,0.42), inset 0px 0px 4px rgba(52,28,18,0.35)' }} />
      </View>
    </View>
  );
}
