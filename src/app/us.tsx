import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useShallow } from 'zustand/react/shallow';

import { ART, type ArtName } from '@/art';
import { Beads } from '@/components/felt/Beads';
import { ButtonToggle, FeltButton, Field, Squish, TextLink } from '@/components/felt/controls';
import { Embroidered } from '@/components/felt/Embroidered';
import { Felt, Linen } from '@/components/felt/Felt';
import { ask, Dialog } from '@/components/felt/overlays';
import { ringStitches } from '@/components/felt/shapes';
import { Body, Heading, Small, Strong } from '@/components/felt/text';
import { PageHead } from '@/components/PageHead';
import { english } from '@/lib/bidi';
import { APP_NAME } from '@/lib/brand';
import { isPractice, TO_REAL_PARTNER } from '@/lib/demo';
import { friendlyError } from '@/lib/errors';
import { levelOf, levelProgress, stageName } from '@/lib/game';
import { useNow, useStreak } from '@/lib/hooks';
import { buzz } from '@/lib/haptics';
import { happened } from '@/lib/moments';
import { requestNotifications, scheduleCatNotifications } from '@/lib/notifications';
import { initialOf, tagName, TheirName, theirName, YOU } from '@/lib/people';
import { setPrefs, usePrefs } from '@/lib/prefs';
import { play } from '@/lib/sound';
import { describeActivity, useStore } from '@/lib/store';
import { timeAgo } from '@/lib/time';
import { fonts, MEMBER_WOOL, useSkin, wool } from '@/theme';

type EditKind = 'cat' | 'me' | null;
const BUTTON: ArtName[] = ['btn_orange', 'btn_blue'];
const KIND_ART: Record<string, ArtName> = {
  feed: 'treat', play: 'yball', pet: 'heart', sleep: 'moonp', wake: 'sun', medicine: 'med', quest: 'btn_orange', streak: 'spool_o', bought: 'purse', created: 'house', joined: 'hearts2', reclaimed: 'hearts2', left: 'note',
  renamed: 'needle', game: 'yball', treasure: 'gift', set: 'rosette', wish: 'star', note: 'note', got_sick: 'ice', ran_away: 'note', searched: 'paw', spotted: 'paw', found: 'house',
};

export default function UsScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const skin = useSkin();
  const s = useStore(
    useShallow((st) => ({
      home: st.home,
      cat: st.cat,
      members: st.members,
      userId: st.userId,
      activity: st.activity,
      done: st.doneBefore + st.completions.length,
      renameCat: st.renameCat,
      setDisplayName: st.setDisplayName,
      leaveHome: st.leaveHome,
      leaveNote: st.leaveNote,
      toast: st.toast,
    })),
  );
  const now = useNow(60_000);
  const { streak } = useStreak();
  const prefs = usePrefs();
  const { write } = useLocalSearchParams<{ write?: string }>();
  const [edit, setEdit] = useState<EditKind>(null);
  const [writing, setWriting] = useState(write === '1');
  const [all, setAll] = useState(false);
  if (!s.home || !s.cat) return <Linen />;
  const { home, cat, members, userId, done } = s;
  const me = members.find((m) => m.user_id === userId);
  const partner = members.find((m) => m.user_id !== userId);
  const level = levelOf(cat.xp);
  const days = Math.max(1, Math.ceil((now - Date.parse(cat.created_at)) / 86_400_000));
  const alone = members.length < 2;

  const message = `Come raise ${cat.name} with me in ${APP_NAME}! Open the app, tap “I have a code” and enter: ${home.code}`;
  const copy = async () => {
    await Clipboard.setStringAsync(home.code).catch(() => {});
    play('pop');
    s.toast('Code copied', 'good');
  };
  const share = async () => {
    if (Platform.OS === 'web') return copy();
    await Share.share({ message }).catch(() => {});
  };

  const toggleNotifications = async (on: boolean) => {
    if (on && !(await requestNotifications())) {
      s.toast('Notifications are blocked in your phone settings.', 'bad');
      return;
    }
    setPrefs({ notifications: on });
    void scheduleCatNotifications(on ? cat : null);
  };
  const toggleDaily = (on: boolean) => {
    setPrefs({ dailyReminder: on });
    void scheduleCatNotifications(cat);
  };

  const leave = async () => {
    const ok = await ask({
      title: 'Leave this home?',
      body: alone || isPractice() ? english(`${cat.name} and everything here will be deleted. This can’t be undone.`) : `Your quests will be deleted. You can come back later with the code ${home.code}.`,
      ok: 'Leave',
      cancel: 'Stay',
      danger: true,
    });
    if (ok) s.leaveHome().catch((e) => s.toast(friendlyError(e), 'bad'));
  };

  const W = width - 32;
  const feed = s.activity.slice(0, all ? 40 : 6);

  return (
    <Linen>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 10) + 28, gap: 18 }}>
        <PageHead title="Us" sub={alone ? 'Your partner is still missing' : `You, ${theirName(partner?.display_name)} and ${cat.name}`} />

        {/* two buttons on one thread */}
        <View style={{ height: 150 }}>
          <Svg width={W} height={92} style={StyleSheet.absoluteFill}>
            {['translate(0 1.6)', ''].map((t, i) => (
              <Path
                key={i}
                transform={t || undefined}
                d={`M${W * 0.22} 47C${W * 0.34} 4 ${W * 0.42} 92 ${W * 0.5} 47S${W * 0.66} 4 ${W * 0.78} 47`}
                stroke={i ? wool.coral : '#2E160A'}
                strokeOpacity={i ? 1 : 0.2}
                strokeWidth={4}
                strokeDasharray={alone && i ? [9, 8] : undefined}
                strokeLinecap="round"
                fill="none"
              />
            ))}
            <Path d={`M${W * 0.22} 47C${W * 0.34} 4 ${W * 0.42} 92 ${W * 0.5} 47S${W * 0.66} 4 ${W * 0.78} 47`} stroke="#FFFFFF" strokeOpacity={alone ? 0 : 0.35} strokeWidth={3} strokeDasharray={[1.2, 2.6]} fill="none" />
          </Svg>
          <Image source={ART.heart} style={{ position: 'absolute', width: 52, height: 52, left: W / 2 - 26, top: 21, opacity: alone ? 0.45 : 1 }} contentFit="contain" />
          {[0, 1].map((i) => {
            const m = members[i];
            const mine = m?.user_id === userId;
            return (
              <View key={i} style={{ position: 'absolute', left: W * (i ? 0.78 : 0.22) - W * 0.21, width: W * 0.42, alignItems: 'center' }}>
                {m ? (
                  <View style={styles.coin}>
                    <Image source={ART[BUTTON[i]]} style={{ position: 'absolute', width: 116, height: 116 }} contentFit="contain" />
                    <View style={[styles.initialDot, { backgroundColor: MEMBER_WOOL[i].base }]}>
                      {initialOf(m.display_name) ? (
                        <Text style={styles.initial} maxFontSizeMultiplier={1}>
                          {initialOf(m.display_name)}
                        </Text>
                      ) : (
                        <Image source={ART.paw} style={{ width: 34, height: 34 }} contentFit="contain" tintColor="#FFF8EC" />
                      )}
                    </View>
                  </View>
                ) : (
                  <View style={[styles.coin, styles.missing, { borderColor: skin.ink3, backgroundColor: skin.linen }]}>
                    <Text style={[styles.initial, { color: skin.ink3 }]} maxFontSizeMultiplier={1}>
                      ?
                    </Text>
                  </View>
                )}
                <Strong numberOfLines={1} style={{ marginTop: 6, maxWidth: '100%' }}>
                  {!m ? 'Your partner' : !mine ? tagName(m.display_name) : m.display_name === YOU ? YOU : english(`${m.display_name} (you)`)}
                </Strong>
                <Small numberOfLines={1}>{m ? (mine ? 'here now' : `seen ${timeAgo(m.last_seen, now)}`) : 'not here yet'}</Small>
              </View>
            );
          })}
        </View>

        {isPractice() ? (
          <Felt radius={26} inset={8} style={styles.card}>
            <Heading style={{ textAlign: 'center' }}>Your partner is pretend for now</Heading>
            <Small style={{ textAlign: 'center' }}>
              {english(cat.name)} lives on this phone, and everything you do is kept here. {TO_REAL_PARTNER}
            </Small>
          </Felt>
        ) : (
        <Felt radius={26} inset={8} style={styles.card}>
          <Heading style={{ textAlign: 'center' }}>{alone ? 'Send your partner this bracelet' : 'Your home code'}</Heading>
          <Pressable accessibilityRole="button" accessibilityLabel={`Copy code ${home.code.split('').join(' ')}`} onPress={() => void copy()}>
            <Beads code={home.code} size={Math.min(47, (W - 60) / 6 - 3)} />
          </Pressable>
          <Small style={{ textAlign: 'center' }}>
            {alone ? 'They install the app, tap “I have a code” and thread the same six beads.' : 'Tap to copy. It lets either of you back in after reinstalling the app.'}
          </Small>
          {alone ? <FeltButton label="Share the code" onPress={() => void share()} style={{ marginTop: 4 }} /> : null}
        </Felt>
        )}

        {alone ? null : (
          <Felt radius={26} inset={8} style={[styles.card, { gap: 10, alignItems: 'stretch' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Image source={ART.note} style={{ width: 58, height: 58 }} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Strong>{english(partner?.note ? `${TheirName(partner.display_name)} wrote` : `A note for ${theirName(partner?.display_name)}`)}</Strong>
                {partner?.note ? <Body style={{ fontFamily: fonts.hand, fontSize: 14.5, lineHeight: 21 }}>{partner.note}</Body> : <Small>{cat.name} will carry it to them</Small>}
              </View>
            </View>
            {me?.note ? <Small numberOfLines={2}>You wrote: {me.note}</Small> : null}
            <FeltButton
              small
              label={partner?.note ? 'Write back' : 'Write a note'}
              color={wool.blueDeep}
              onPress={() => {
                // whoever answers a letter here has read it: it needn't wait on the rug anymore
                if (partner?.note_at) setPrefs({ readNote: partner.note_at });
                setWriting(true);
              }}
            />
          </Felt>
        )}

        <Felt radius={26} inset={8} style={[styles.card, { gap: 14 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Portrait progress={levelProgress(cat.xp)} level={level} />
            <View style={{ flex: 1, gap: 1 }}>
              <Squish onPress={() => setEdit('cat')} accessibilityLabel={`Rename ${cat.name}`} style={{ alignSelf: 'flex-start' }}>
                <Embroidered text={cat.name} size={25} clear maxWidth={W - 150} />
              </Squish>
              <Small>
                {stageName(level)} · {100 - (cat.xp % 100)} xp to level {level + 1}
              </Small>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat art="sun" value={days} label={days === 1 ? 'day together' : 'days together'} />
            <Stat art="btn_orange" value={done} label={done === 1 ? 'quest done' : 'quests done'} />
            <Stat art="spool_o" value={streak} label="day streak" />
          </View>
        </Felt>

        <Felt radius={26} inset={8} style={[styles.card, { gap: 2, alignItems: 'stretch' }]}>
          <Heading style={{ marginBottom: 6 }}>Lately</Heading>
          {feed.length === 0 ? <Body>Nothing yet. Go say hi to {cat.name}!</Body> : null}
          {feed.map((a, i) => {
            const idx = members.findIndex((m) => m.user_id === a.user_id);
            return (
              <View key={a.id} style={styles.feedRow}>
                {i < feed.length - 1 ? <View style={[styles.feedLine, { borderColor: skin.hole }]} /> : null}
                <Image source={ART[a.kind === 'quest' && idx === 1 ? 'btn_blue' : (KIND_ART[a.kind] ?? 'heart')]} style={{ width: 34, height: 34 }} contentFit="contain" />
                <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, lineHeight: 20, color: skin.ink }} maxFontSizeMultiplier={1.2}>
                  {english(describeActivity(a, { members, userId, cat }))}
                </Text>
                <Small style={{ fontSize: 12 }}>{timeAgo(a.created_at, now)}</Small>
              </View>
            );
          })}
          {s.activity.length > 6 ? <TextLink label={all ? 'Show less' : 'Show more'} onPress={() => setAll((v) => !v)} /> : null}
        </Felt>

        <Felt radius={26} inset={8} style={[styles.card, { gap: 12, alignItems: 'stretch' }]}>
          <Heading>Settings</Heading>
          <Pressable accessibilityRole="button" onPress={() => setEdit('me')} style={styles.setting}>
            <View style={{ flex: 1 }}>
              <Strong>Your name</Strong>
              <Small>{me?.display_name === YOU ? 'What your partner sees' : me?.display_name}</Small>
            </View>
            <Image source={ART.needle} style={{ width: 62, height: 62, marginVertical: -8, transform: [{ rotate: '-32deg' }] }} contentFit="contain" />
          </Pressable>
          <Row label="Sounds" sub="Purring, munching, little pops">
            <ButtonToggle
              label="Sounds"
              value={prefs.sound}
              onChange={(on) => {
                setPrefs({ sound: on });
                if (on) play('chime');
              }}
            />
          </Row>
          <Row label="Vibration" sub="Tiny taps in games. Never when you stroke her">
            <ButtonToggle
              label="Vibration"
              value={prefs.buzz}
              onChange={(on) => {
                setPrefs({ buzz: on });
                if (on) buzz('win');
              }}
            />
          </Row>
          {Platform.OS === 'ios' ? null : (
            <Row label="Full screen" sub="Hides your phone’s buttons. Swipe up from the bottom edge to see them">
              <ButtonToggle label="Full screen" value={prefs.fullscreen} onChange={(on) => setPrefs({ fullscreen: on })} />
            </Row>
          )}
          <Row label="Reminders" sub={`When ${cat.name} gets hungry or poorly`}>
            <ButtonToggle label="Reminders" value={prefs.notifications} onChange={(v) => void toggleNotifications(v)} />
          </Row>
          <Row label="Evening nudge" sub="One friendly line at 8 pm">
            <ButtonToggle label="Evening nudge" value={prefs.dailyReminder} disabled={!prefs.notifications} onChange={toggleDaily} />
          </Row>
          <TextLink label="Leave this home" color={skin.night ? '#FFB3A6' : wool.coralDeep} onPress={() => void leave()} />
        </Felt>
        <Small style={{ textAlign: 'center' }}>{APP_NAME} · sewn with love</Small>
      </ScrollView>

      <EditName
        key={edit ?? 'none'}
        kind={edit}
        initial={edit === 'cat' ? cat.name : (me?.display_name ?? '')}
        onClose={() => setEdit(null)}
        onSave={async (value) => {
          if (edit === 'cat') await s.renameCat(value);
          else await s.setDisplayName(value);
        }}
      />
      <WriteNote
        visible={writing && !alone}
        to={theirName(partner?.display_name)}
        onClose={() => setWriting(false)}
        onSend={async (text) => {
          await s.leaveNote(text);
          happened('note');
          s.toast(`${cat.name} is on her way with your note`, 'good');
        }}
      />
    </Linen>
  );
}

function Portrait({ progress, level }: { progress: number; level: number }) {
  const s = useSkin();
  const [on, off] = ringStitches(44, 44, 36, 26, Math.round(progress * 26));
  return (
    <View style={{ width: 88, height: 92, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 68, height: 68, borderRadius: 34, overflow: 'hidden', backgroundColor: s.night ? '#6B5A79' : '#F6D9BC' }}>
        <Image source={ART.face} style={{ width: 68, height: 68 }} contentFit="cover" />
      </View>
      <Svg width={88} height={88} style={{ position: 'absolute', top: 2 }}>
        <Path d={off} stroke={s.hole} strokeWidth={2.2} strokeLinecap="round" fill="none" />
        <Path d={on} stroke={wool.sage} strokeWidth={3.6} strokeLinecap="round" fill="none" />
      </Svg>
      <View style={styles.level}>
        <Text style={{ fontFamily: fonts.display, fontSize: 13, lineHeight: 17, color: '#FFFFFF' }} maxFontSizeMultiplier={1}>
          {level}
        </Text>
      </View>
    </View>
  );
}

function Stat({ art, value, label }: { art: ArtName; value: number; label: string }) {
  const s = useSkin();
  return (
    <View style={[styles.stat, { backgroundColor: s.night ? 'rgba(20,12,36,0.28)' : 'rgba(226,150,90,0.14)' }]} accessible accessibilityLabel={`${value} ${label}`}>
      <Image source={ART[art]} style={{ width: 32, height: 32 }} contentFit="contain" />
      <Text style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: s.ink }} maxFontSizeMultiplier={1.1}>
        {value}
      </Text>
      <Small style={{ fontSize: 12, lineHeight: 15, textAlign: 'center' }}>{label}</Small>
    </View>
  );
}

function Row({ label, sub, children }: { label: string; sub: string; children: React.ReactNode }) {
  return (
    <View style={styles.setting}>
      <View style={{ flex: 1 }}>
        <Strong>{label}</Strong>
        <Small>{sub}</Small>
      </View>
      {children}
    </View>
  );
}

function EditName({ kind, initial, onClose, onSave }: { kind: EditKind; initial: string; onClose: () => void; onSave: (v: string) => Promise<void> }) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const max = kind === 'cat' ? 16 : 20;
  const save = async () => {
    if (!value.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(value.trim());
      play('sew');
      onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog visible={kind !== null} onClose={onClose}>
      <Felt radius={28} inset={8} style={{ padding: 24, gap: 14 }}>
        <Heading style={{ textAlign: 'center', fontSize: 21, lineHeight: 27 }}>{kind === 'cat' ? 'Sew a new name' : 'Your name'}</Heading>
        {kind === 'cat' ? (
          <View style={{ alignItems: 'center', minHeight: 66, justifyContent: 'center' }}>
            <Embroidered text={value.trim() || '…'} size={30} clear maxWidth={250} />
          </View>
        ) : null}
        <Field value={value} onChangeText={setValue} maxLength={max} autoFocus error={error} placeholder={kind === 'cat' ? 'Mishmish' : 'Your name'} accessibilityLabel="Name" onSubmitEditing={() => void save()} />
        <FeltButton label="Save" loading={saving} disabled={!value.trim()} onPress={() => void save()} />
        <TextLink label="Cancel" onPress={onClose} />
      </Felt>
    </Dialog>
  );
}

function WriteNote({ visible, to, onClose, onSend }: { visible: boolean; to: string; onClose: () => void; onSend: (text: string) => Promise<void> }) {
  const s = useSkin();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(text.trim());
      play('sew');
      setText('');
      onClose();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog visible={visible} onClose={onClose}>
      <Felt color={s.night ? '#5F4F6D' : '#FFFBF3'} radius={26} inset={8} style={{ padding: 22, gap: 14 }}>
        <Heading style={{ textAlign: 'center', fontSize: 20, lineHeight: 26 }}>{`To ${to}`}</Heading>
        <Field value={text} onChangeText={setText} maxLength={140} multiline autoFocus error={error} placeholder="Don’t forget to drink water!" accessibilityLabel="Your note" style={{ minHeight: 104, fontFamily: fonts.hand, fontSize: 16, lineHeight: 23, textAlignVertical: 'top', paddingTop: 14 }} />
        <FeltButton label="Give it to her" loading={busy} disabled={!text.trim()} onPress={() => void send()} />
        <TextLink label="Cancel" onPress={onClose} />
      </Felt>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  coin: { width: 94, height: 94, alignItems: 'center', justifyContent: 'center' },
  missing: { width: 82, height: 82, margin: 6, borderRadius: 41, borderWidth: 2.5, borderStyle: 'dashed' },
  initialDot: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', boxShadow: 'inset 0px 2px 5px rgba(60,28,12,0.35)' },
  initial: { fontFamily: fonts.display, fontSize: 27, lineHeight: 34, color: '#FFFFFF' },
  card: { paddingHorizontal: 22, paddingVertical: 20, gap: 12 },
  stat: { flex: 1, alignItems: 'center', borderRadius: 18, paddingVertical: 10, paddingHorizontal: 4 },
  level: { position: 'absolute', right: 4, bottom: 2, minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: wool.sageDeep, borderWidth: 2, borderColor: '#FFF6E9' },
  feedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  feedLine: { position: 'absolute', left: 16.5, top: 40, height: 12, borderLeftWidth: 2, borderStyle: 'dashed' },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
});
