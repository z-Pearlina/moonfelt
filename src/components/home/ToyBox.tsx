import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { ART } from '@/art';
import { Squish } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import { Sheet } from '@/components/felt/overlays';
import { Small, Strong } from '@/components/felt/text';
import { GAME_FISH, levelOf, STITCH_FISH } from '@/lib/game';
import { beats, type GameInfo, GAMES, scoreText, shownScore } from '@/lib/games';
import { useToday } from '@/lib/hooks';
import { tagName } from '@/lib/people';
import { useStore } from '@/lib/store';
import { TRICKS, type TrickId } from '@/lib/tricks';
import { wishFor } from '@/lib/wishes';
import { fonts, mixHex, useSkin, wool } from '@/theme';

/** Everything there is to play with: her yarn, four little games, and the tricks she has learned. */
export function ToyBox({ visible, onClose, onYarn, onTrick }: { visible: boolean; onClose: () => void; onYarn: () => void; onTrick: (id: TrickId) => void }) {
  const s = useSkin();
  const { width } = useWindowDimensions();
  const today = useToday();
  const { cat, scores, members, userId } = useStore(useShallow((st) => ({ cat: st.cat, scores: st.scores, members: st.members, userId: st.userId })));
  if (!cat) return null;
  const level = levelOf(cat.xp);
  const partner = members.find((m) => m.user_id !== userId);
  const wish = wishFor(today);
  const wished = cat.wish_day === today;
  const cell = (width - 16 - 44 - 12) / 2;
  return (
    <Sheet visible={visible} onClose={onClose} title="Toy box">
      <View style={[styles.wish, { backgroundColor: s.night ? 'rgba(20,12,36,0.28)' : 'rgba(226,150,90,0.14)' }]} accessible accessibilityLabel={wished ? 'Today’s wish came true' : `Today’s wish: “${wish.text}” ${wish.hint}`}>
        <Image source={ART[wished ? 'star' : wish.art]} style={{ width: 36, height: 36 }} contentFit="contain" />
        <View style={{ flex: 1 }}>
          <Strong style={{ fontSize: 15, lineHeight: 20 }}>{wished ? 'Her wish came true!' : `“${wish.text}”`}</Strong>
          <Small>{wished ? 'A new one tomorrow' : `${wish.hint} · +5 fish`}</Small>
        </View>
      </View>

      <Squish onPress={onYarn} accessibilityLabel="Throw the yarn">
        <Felt color={s.night ? s.feltAlt : '#FBE3C6'} radius={22} inset={5.5} thick={2.5} stitch={wool.orange} style={styles.yarn}>
          <Image source={ART.yball} style={{ width: 54, height: 54 }} contentFit="contain" />
          <View style={{ flex: 1 }}>
            <Strong>Ball of yarn</Strong>
            <Small>Throw it for her. You can also grab it from the rug.</Small>
          </View>
        </Felt>
      </Squish>

      <View style={styles.grid}>
        {GAMES.map((g) => (
          <GameCard
            key={g.id}
            game={g}
            width={cell}
            mine={shownScore(g.id, scores.find((x) => x.game === g.id && x.user_id === userId), today)}
            theirs={partner ? { name: tagName(partner.display_name), score: shownScore(g.id, scores.find((x) => x.game === g.id && x.user_id === partner.user_id), today) } : null}
            fresh={scores.find((x) => x.game === g.id && x.user_id === userId)?.day !== today}
            onPress={() => {
              onClose();
              router.push(g.route);
            }}
          />
        ))}
      </View>

      <View style={{ gap: 8 }}>
        <Strong>Her tricks</Strong>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -22 }} contentContainerStyle={{ paddingHorizontal: 22, gap: 10, paddingBottom: 6 }}>
          {TRICKS.map((t) => {
            const known = level >= t.level;
            return (
              <Squish key={t.id} disabled={!known} onPress={() => onTrick(t.id)} accessibilityLabel={known ? t.name : `${t.name}, she learns it at level ${t.level}`}>
                <Felt color={known ? (s.night ? s.feltAlt : '#FFF9EF') : s.night ? '#46384F' : '#EFDCC4'} radius={18} inset={4.5} thick={2} fuzzy={known} stitch={known ? wool.sage : null} style={styles.trick}>
                  <Image source={ART[t.art]} style={{ width: 32, height: 32, opacity: known ? 1 : 0.35 }} contentFit="contain" />
                  <Text style={{ fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 16, color: known ? s.ink : s.ink3 }} numberOfLines={1} maxFontSizeMultiplier={1.05}>
                    {known ? t.name : `Level ${t.level}`}
                  </Text>
                </Felt>
              </Squish>
            );
          })}
        </ScrollView>
      </View>
    </Sheet>
  );
}

function GameCard({ game, width, mine, theirs, fresh, onPress }: { game: GameInfo; width: number; mine: number | null; theirs: { name: string; score: number | null } | null; fresh: boolean; onPress: () => void }) {
  const s = useSkin();
  const cloth = s.night ? mixHex(game.cloth, '#4A3B58', 0.72) : game.cloth;
  const ahead = theirs && theirs.score !== null && mine !== null ? (beats(game.id, mine, theirs.score) ? 1 : mine === theirs.score ? 0 : -1) : 0;
  const line = mine === null && (theirs?.score ?? null) === null ? game.line : null;
  const fish = game.id === 'stitch' ? STITCH_FISH : GAME_FISH;
  return (
    <Squish onPress={onPress} accessibilityLabel={`${game.name}. ${game.line}${mine !== null ? `. Your best: ${scoreText(game.id, mine)}` : ''}`}>
      <Felt color={cloth} radius={24} inset={6} thick={3} stitch={s.night ? '#F5AE7C' : '#FFFFFF'} style={[styles.game, { width }]}>
        <View style={{ height: 74, alignItems: 'center', justifyContent: 'center' }}>
          <Picture id={game.id} />
        </View>
        <Text style={{ fontFamily: fonts.display, fontSize: 15.5, lineHeight: 20, color: s.ink, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.05}>
          {game.name}
        </Text>
        {line ? (
          <Small style={{ textAlign: 'center', fontSize: 12.5, lineHeight: 16 }}>{line}</Small>
        ) : (
          <View style={{ alignItems: 'center' }}>
            <Small style={{ fontSize: 12.5, lineHeight: 16, color: ahead > 0 ? (s.night ? '#CFE3C4' : wool.sageDeep) : s.ink2 }}>{mine === null ? (game.id === 'stitch' ? 'You: not yet today' : 'You: not yet') : `You: ${scoreText(game.id, mine)}`}</Small>
            {theirs ? <Small style={{ fontSize: 12.5, lineHeight: 16, color: ahead < 0 ? (s.night ? '#FFC9A8' : wool.orangeDeep) : s.ink2 }} numberOfLines={1}>{(`${theirs.name}: ${theirs.score === null ? '–' : scoreText(game.id, theirs.score)}`)}</Small> : null}
          </View>
        )}
      </Felt>
      {fresh ? (
        <View style={styles.fresh}>
          <Text style={styles.freshText} maxFontSizeMultiplier={1}>
            +{fish}
          </Text>
          <Image source={ART.coin} style={{ width: 16, height: 16 }} contentFit="contain" />
        </View>
      ) : null}
    </Squish>
  );
}

/** Little still lives made of the games' own toys. */
function Picture({ id }: { id: GameInfo['id'] }) {
  const at = (art: keyof typeof ART, size: number, x: number, y: number, turn = 0) => (
    <Image source={ART[art]} style={{ position: 'absolute', width: size, height: size, left: 50 - size / 2 + x, top: 37 - size / 2 + y, transform: [{ rotate: `${turn}deg` }] }} contentFit="contain" />
  );
  return (
    <View style={{ width: 100, height: 74 }}>
      {id === 'tower' ? (
        <>
          {at('cush3', 78, 3, 24)}
          {at('cush4', 78, -4, 5)}
          {at('cush0', 78, 5, -14)}
          {at('star', 24, 38, -24, 12)}
        </>
      ) : id === 'snacks' ? (
        <>
          {at('treat', 46, -20, -8, -18)}
          {at('treat', 38, 26, 8, 22)}
          {at('coin', 25, 14, -24)}
          {at('burr', 28, -30, 24)}
        </>
      ) : id === 'peek' ? (
        <>
          {at('cozy0', 52, -26, 6)}
          {at('cozy2', 52, 26, 6)}
          {at('cozy1', 58, 0, 2)}
        </>
      ) : (
        <>
          {at('hoop', 76, 0, 2)}
          {at('btn_orange', 22, -14, -10)}
          {at('btn_sage', 22, 13, 14)}
          {at('needle', 66, 14, -8, -20)}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wish: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  yarn: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  game: { alignItems: 'center', paddingHorizontal: 8, paddingTop: 10, paddingBottom: 12, gap: 1, minHeight: 150 },
  trick: { width: 82, alignItems: 'center', gap: 3, paddingVertical: 10 },
  fresh: { position: 'absolute', right: -3, top: -5, flexDirection: 'row', alignItems: 'center', gap: 2, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: wool.coralDeep, borderWidth: 1.5, borderColor: '#FFF6E9' },
  freshText: { fontFamily: fonts.display, fontSize: 11.5, lineHeight: 15, color: '#FFFFFF' },
});
