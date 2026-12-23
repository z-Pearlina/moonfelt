import { Image } from 'expo-image';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { ART, type ArtName } from '@/art';
import { FeltButton, Field, Segmented, Squish } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import { Sheet } from '@/components/felt/overlays';
import { Strong } from '@/components/felt/text';
import { friendlyError } from '@/lib/errors';
import { QUEST_SIZES } from '@/lib/game';
import { tagName, theirName } from '@/lib/people';
import { play } from '@/lib/sound';
import { useStore } from '@/lib/store';
import { fonts, useSkin } from '@/theme';

type Props = { visible: boolean; onClose: () => void; preset?: string };
const SIZE_ART: Record<2 | 4 | 6, ArtName[]> = { 2: ['coin'], 4: ['coin', 'coin'], 6: ['coin', 'coin', 'coin'] };

export function AddQuestSheet({ visible, onClose, preset }: Props) {
  const s = useSkin();
  const { members, userId, addQuest, toast } = useStore(useShallow((st) => ({ members: st.members, userId: st.userId, addQuest: st.addQuest, toast: st.toast })));
  const partner = members.find((m) => m.user_id !== userId);
  const [title, setTitle] = useState(preset ?? '');
  const [owner, setOwner] = useState<string>(userId ?? '');
  const [reward, setReward] = useState<2 | 4 | 6>(4);
  const [repeat, setRepeat] = useState<'once' | 'daily'>('daily');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const t = title.trim();
    if (!t) {
      setError('Give your quest a name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await addQuest({ title: t, ownerId: owner || (userId ?? ''), reward, repeat });
      play('sew');
      toast(owner === userId ? 'Quest added' : `Quest added for ${theirName(partner?.display_name)}`, 'good');
      onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="New quest">
      <Field label="What’s the quest?" value={title} onChangeText={setTitle} placeholder="Read 20 pages" maxLength={60} autoFocus={!preset} returnKeyType="done" onSubmitEditing={save} error={error} />
      {partner ? (
        <View style={styles.group}>
          <Strong>Who does it?</Strong>
          <Segmented
            options={[
              { value: userId ?? '', label: 'Me' },
              { value: partner.user_id, label: tagName(partner.display_name) },
            ]}
            value={owner}
            onChange={setOwner}
          />
        </View>
      ) : null}
      <View style={styles.group}>
        <Strong>How big is it?</Strong>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {QUEST_SIZES.map((q) => {
            const on = q.reward === reward;
            return (
              <Squish key={q.reward} onPress={() => setReward(q.reward)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${q.label}, ${q.reward} fish`} style={{ flex: 1 }}>
                <Felt color={on ? (s.night ? '#7A6485' : '#FBDDBB') : s.feltAlt} stitch={on ? s.thread : null} radius={18} inset={5} thick={on ? 3 : 1} fuzzy={on} style={styles.size}>
                  <View style={{ flexDirection: 'row', height: 28 }}>
                    {SIZE_ART[q.reward].map((a, i) => (
                      <Image key={i} source={ART[a]} style={{ width: 27, height: 27, marginLeft: i ? -11 : 0 }} contentFit="contain" />
                    ))}
                  </View>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 18, color: s.ink }} maxFontSizeMultiplier={1.15}>
                    {q.label} · {q.reward}
                  </Text>
                </Felt>
              </Squish>
            );
          })}
        </View>
      </View>
      <View style={styles.group}>
        <Strong>How often?</Strong>
        <Segmented
          options={[
            { value: 'daily', label: 'Every day' },
            { value: 'once', label: 'Just once' },
          ]}
          value={repeat}
          onChange={(v) => setRepeat(v as 'once' | 'daily')}
        />
      </View>
      <FeltButton label="Add quest" onPress={save} loading={saving} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  size: { alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 12 },
});
