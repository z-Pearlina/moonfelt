import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useShallow } from 'zustand/react/shallow';

import { ART, SCARF_ART } from '@/art';
import type { CatMood } from '@/components/cat/director';
import { FeltButton, Squish } from '@/components/felt/controls';
import { Felt, Linen, Seam, Strands } from '@/components/felt/Felt';
import { ask } from '@/components/felt/overlays';
import { pinkedSquare } from '@/components/felt/shapes';
import { Heading, Small, Strong } from '@/components/felt/text';
import { PageHead } from '@/components/PageHead';
import { RoomPreview } from '@/components/room/RoomPreview';
import { friendlyError } from '@/lib/errors';
import { MEDICINE_COST, ROOMS, SCARVES } from '@/lib/game';
import { play } from '@/lib/sound';
import { useStore } from '@/lib/store';
import { countIn, SETS } from '@/lib/treasures';
import type { RoomTheme, Scarf } from '@/lib/types';
import { fonts, useSkin, wool } from '@/theme';

export default function ShopScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const skin = useSkin();
  const { cat, inventory, treasures, buyItem, equipItem, toast } = useStore(
    useShallow((s) => ({ cat: s.cat, inventory: s.inventory, treasures: s.treasures, buyItem: s.buyItem, equipItem: s.equipItem, toast: s.toast })),
  );
  const [busy, setBusy] = useState(false);
  const [scarf, setScarf] = useState<Scarf | null>(null);
  const [room, setRoom] = useState<RoomTheme | null>(null);
  const [cheer, setCheer] = useState<{ mood: CatMood; key: number } | null>(null);
  if (!cat) return <Linen />;

  const wearing = scarf ?? cat.scarf;
  const papered = room ?? cat.room;
  const paper = ROOMS.find((r) => r.id === papered) ?? ROOMS[0];
  // whichever thing she is trying on right now
  const trying = scarf && scarf !== cat.scarf ? { item: `scarf:${scarf}`, name: `${SCARVES.find((s) => s.id === scarf)?.name} scarf`, price: SCARVES.find((s) => s.id === scarf)?.price ?? 0, use: 'Wear it' } : room && room !== cat.room ? { item: `room:${room}`, name: `${paper.name} wallpaper`, price: paper.price, use: 'Hang it' } : null;
  const owned = trying ? inventory.includes(trying.item) : false;
  const short = trying && !owned ? Math.max(0, trying.price - cat.fish) : 0;
  // some scarves can't be bought: they are the present for a full set of treasures
  const set = scarf && !owned ? SCARVES.find((s) => s.id === scarf)?.set : undefined;

  const take = async () => {
    if (!trying || busy) return;
    if (!owned && !(await ask({ title: `Buy the ${trying.name}?`, body: `It costs ${trying.price} fish from the jar you share.`, ok: `Buy for ${trying.price}` }))) return;
    setBusy(true);
    try {
      if (owned) await equipItem(trying.item);
      else {
        await buyItem(trying.item);
        play('chime');
        toast(`The ${trying.name} is yours!`, 'good');
      }
      setScarf(null);
      setRoom(null);
      setCheer((c) => ({ mood: 'yum', key: (c?.key ?? 0) + 1 }));
      setTimeout(() => setCheer(null), 1900);
    } catch (e) {
      toast(friendlyError(e), 'bad');
    } finally {
      setBusy(false);
    }
  };

  const W = width - 32;
  const line = 5;
  const slot = Math.max(78, W / 4.4);

  return (
    <Linen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: Math.max(insets.bottom, 10) + 28, gap: 18 }}>
        <View style={{ paddingHorizontal: 16 }}>
          <PageHead
            title="Shop"
            sub="Tap something to try it on"
            right={
              <Felt radius={22} inset={4.5} thick={2} style={styles.purse}>
                <Image source={ART.coin} style={{ width: 30, height: 30 }} contentFit="contain" />
                <Text style={{ fontFamily: fonts.display, fontSize: 19, lineHeight: 25, color: skin.ink }} accessibilityLabel={`${cat.fish} fish`} maxFontSizeMultiplier={1.15}>
                  {cat.fish}
                </Text>
              </Felt>
            }
          />
        </View>

        {/* her room, wearing whatever you tapped */}
        <View style={{ alignItems: 'center' }}>
          <RoomPreview width={W - 16} room={papered} scarf={wearing} mood={cheer?.mood ?? 'idle'} moodKey={cheer?.key ?? 0} active={focused} />
          {trying ? (
            <Animated.View entering={FadeInDown.springify().damping(14)} style={{ position: 'absolute', left: 30, right: 30, bottom: -14, alignItems: 'center' }}>
              {set !== undefined && trying ? (
                <Squish onPress={() => router.replace('/album')} accessibilityLabel={`The ${trying.name} is a present for all six treasures ${SETS[set].name.toLowerCase()}. Open the album`}>
                  <Felt color={skin.night ? skin.felt : '#FFF6E6'} stitch={wool.orange} radius={20} inset={5} thick={2} style={styles.present}>
                    <Image source={ART.gift} style={{ width: 34, height: 34 }} contentFit="contain" />
                    <View style={{ flexShrink: 1 }}>
                      <Strong style={{ fontSize: 15 }}>Not for sale, it’s a present!</Strong>
                      <Small>For all 6 treasures {SETS[set].name.toLowerCase()}</Small>
                    </View>
                  </Felt>
                </Squish>
              ) : short ? (
                <Felt color={skin.night ? skin.felt : '#FFF6E6'} stitch={wool.coral} radius={20} inset={5} thick={2} style={{ paddingHorizontal: 18, paddingVertical: 11 }}>
                  <Strong style={{ fontSize: 15 }}>
                    {short} more fish for the {trying.name}
                  </Strong>
                </Felt>
              ) : (
                <FeltButton small loading={busy} label={owned ? trying.use : `Buy for ${trying.price} fish`} onPress={() => void take()} />
              )}
            </Animated.View>
          ) : null}
        </View>

        {/* scarves on the washing line */}
        <View style={{ gap: 4 }}>
          <Heading style={{ paddingHorizontal: 18 }}>Fresh off the needles</Heading>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }}>
            <View style={{ width: slot * SCARVES.length, height: 138 }}>
              <Svg width={slot * SCARVES.length + 24} height={40} style={{ position: 'absolute', left: -12, top: 12 }}>
                <Path d={`M0 6Q${(slot * SCARVES.length) / 2} ${6 + line * 4} ${slot * SCARVES.length + 24} 6`} transform="translate(0 1.5)" stroke="#2E160A" strokeOpacity={0.2} strokeWidth={3} fill="none" />
                <Path d={`M0 6Q${(slot * SCARVES.length) / 2} ${6 + line * 4} ${slot * SCARVES.length + 24} 6`} stroke={skin.night ? '#D9C2A4' : '#C99F74'} strokeWidth={2.6} fill="none" />
              </Svg>
              {SCARVES.map((s, i) => {
                const u = (i + 0.5) / SCARVES.length;
                return (
                  <Hanger
                    key={s.id}
                    x={slot * i}
                    y={line * 8 * u * (1 - u)}
                    w={slot}
                    id={s.id}
                    name={s.name}
                    price={s.price}
                    found={s.set === undefined ? undefined : countIn(treasures, s.set)}
                    owned={inventory.includes(`scarf:${s.id}`)}
                    on={cat.scarf === s.id}
                    trying={wearing === s.id}
                    onPress={() => {
                      setRoom(null);
                      setScarf(s.id);
                    }}
                  />
                );
              })}
            </View>
          </ScrollView>
        </View>

        {/* wallpaper swatches */}
        <View style={{ gap: 10, paddingHorizontal: 16 }}>
          <Heading>Wallpaper samples</Heading>
          <View style={styles.swatches}>
            {ROOMS.map((r) => (
              <Swatch
                key={r.id}
                size={(W - 30) / 4}
                colors={r.swatch}
                name={r.name}
                price={r.price}
                owned={inventory.includes(`room:${r.id}`)}
                on={cat.room === r.id}
                trying={papered === r.id}
                onPress={() => {
                  setScarf(null);
                  setRoom(r.id);
                }}
              />
            ))}
          </View>
        </View>

        <Felt radius={24} inset={7} outer={{ marginHorizontal: 16 }} style={styles.care}>
          <Image source={ART.med} style={{ width: 58, height: 58 }} contentFit="contain" />
          <View style={{ flex: 1, gap: 1 }}>
            <Strong>Keep {MEDICINE_COST} fish for medicine</Strong>
            <Small>If {cat.name} ever gets poorly, you give it from her room.</Small>
          </View>
        </Felt>
      </ScrollView>
    </Linen>
  );
}

/** What it costs, or how many of its six treasures are found. */
function PriceTag({ on, owned, price, found, label }: { on: boolean; owned: boolean; price: number; found?: number; label: string }) {
  const text = on ? label : owned ? 'Yours' : found === undefined ? String(price) : `${found}/6`;
  return (
    <View style={[styles.price, { backgroundColor: on ? wool.sageDeep : '#F3DDBB' }]}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: on ? '#FFFFFF' : '#5A3B2A' }} maxFontSizeMultiplier={1.1}>
        {text}
      </Text>
      {!on && !owned ? <Image source={found === undefined ? ART.coin : ART.gift} style={{ width: 16, height: 16 }} contentFit="contain" /> : null}
    </View>
  );
}

function Hanger({ x, y, w, id, name, price, found, owned, on, trying, onPress }: { x: number; y: number; w: number; id: Scarf; name: string; price: number; found?: number; owned: boolean; on: boolean; trying: boolean; onPress: () => void }) {
  const s = useSkin();
  const r = useSharedValue(0);
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Squish
      onPress={() => {
        r.value = withSequence(withTiming(-9, { duration: 110 }), withSpring(0, { stiffness: 60, damping: 3.5, mass: 0.7 }));
        onPress();
      }}
      accessibilityLabel={`${name} scarf, ${on ? 'wearing' : owned ? 'yours' : found === undefined ? `${price} fish` : `a present for six treasures, ${found} found`}`}
      style={{ position: 'absolute', left: x, top: y, width: w, alignItems: 'center' }}
    >
      <Animated.View style={[{ alignItems: 'center', transformOrigin: ['50%', 16, 0] }, swing]}>
        <View style={{ marginTop: 14 }}>
          <Image source={SCARF_ART[id]} style={{ width: w * 0.84, height: w * 0.84 * 0.74 }} contentFit="contain" />
        </View>
        <Image source={ART.peg} style={{ position: 'absolute', top: 0, width: 38, height: 38 }} contentFit="contain" />
      </Animated.View>
      <Strong style={{ fontSize: 14, lineHeight: 18, marginTop: 5, color: trying ? s.ink : s.ink2 }}>{name}</Strong>
      <PriceTag on={on} owned={owned} price={price} found={found} label="Wearing" />
    </Squish>
  );
}

function Swatch({ size, colors, name, price, owned, on, trying, onPress }: { size: number; colors: [string, string]; name: string; price: number; owned: boolean; on: boolean; trying: boolean; onPress: () => void }) {
  const s = useSkin();
  const d = pinkedSquare(size, 8, 3.4);
  return (
    <Squish onPress={onPress} accessibilityLabel={`${name} wallpaper, ${on ? 'on the wall' : owned ? 'yours' : `${price} fish`}`} style={{ width: size, alignItems: 'center' }}>
      <View style={{ width: size, height: size, transform: [{ rotate: trying ? '-3deg' : '0deg' }, { scale: trying ? 1.05 : 1 }] }}>
        <Svg width={size} height={size + 4} style={{ position: 'absolute' }}>
          <Path d={d} transform="translate(0 3)" fill="#2E160A" opacity={0.2} />
          <Path d={d} fill={colors[0]} />
        </Svg>
        <View style={{ position: 'absolute', left: 4, right: 4, bottom: 4, height: size * 0.4, backgroundColor: colors[1] }} />
        <View style={{ position: 'absolute', left: 4, top: 4, right: 4, bottom: 4, overflow: 'hidden' }}>
          <Strands w={size - 8} h={size - 8} shift={Math.round(size)} opacity={0.9} />
          <Seam d={`M4 ${size * 0.6 - 4}H${size - 12}`} w={size - 8} h={size} color="#FFF3E6" width={1.6} />
        </View>
        <Image source={ART.pin} style={{ position: 'absolute', width: 66, height: 66, left: size / 2 - 33, top: -12, transform: [{ rotate: '196deg' }] }} contentFit="contain" />
      </View>
      <Strong style={{ fontSize: 14, lineHeight: 18, marginTop: 7, color: trying ? s.ink : s.ink2 }}>{name}</Strong>
      <PriceTag on={on} owned={owned} price={price} label="On wall" />
    </Squish>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  present: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 13, paddingRight: 18, paddingVertical: 9 },
  purse: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 10, paddingRight: 17, height: 46 },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  price: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3, height: 22, paddingHorizontal: 9, borderRadius: 7, boxShadow: '0px 1.5px 2px rgba(60,28,12,0.25)' },
  care: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14 },
});
