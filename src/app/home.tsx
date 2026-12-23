import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useAnimatedReaction, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useShallow } from 'zustand/react/shallow';

import { ART } from '@/art';
import type { Look, Zone } from '@/components/cat/CatView';
import { type CatMood, CHEW_MS, MOVE_MS } from '@/components/cat/director';
import { FeltButton, Squish } from '@/components/felt/controls';
import { Felt } from '@/components/felt/Felt';
import { isCramped, Speech, Thought } from '@/components/home/Bubble';
import { CareButton } from '@/components/home/CareButton';
import { Hud, HUD_H } from '@/components/home/Hud';
import { Kitten } from '@/components/home/Kitten';
import { LIFE, nextAct, type Set as Props, trickScript } from '@/components/home/life';
import { GiftDialog, NoteDialog, Parcel } from '@/components/home/Parcel';
import { type ParticleKind, Particles, useParticles } from '@/components/home/Particles';
import { type Charm, Ribbon, ribbonSize } from '@/components/home/Ribbon';
import { useScene } from '@/components/home/scene';
import { SPOTS, useStroll } from '@/components/home/stroll';
import { Bowl, Toy, useToy } from '@/components/home/Toy';
import { ToyBox } from '@/components/home/ToyBox';
import { useVisitor, Visitor } from '@/components/home/Visitor';
import { Room } from '@/components/room/Room';
import { makeStage } from '@/components/room/stage';
import { useTilt } from '@/components/room/tilt';
import { now } from '@/lib/clock';
import { useDaylight } from '@/lib/daylight';
import { friendlyError } from '@/lib/errors';
import { FEED_COST, MEDICINE_COST } from '@/lib/game';
import { useLiveCat, useMyOpenQuests, useStreak, useToday } from '@/lib/hooks';
import { happened, timesToday, useGranted } from '@/lib/moments';
import { newsLines } from '@/lib/news';
import { requestNotifications } from '@/lib/notifications';
import { TheirName, theirName, YOU } from '@/lib/people';
import { getPrefs, setPrefs, usePrefs } from '@/lib/prefs';
import { play as sound, purr } from '@/lib/sound';
import { useStore } from '@/lib/store';
import { greeting, todFromDate } from '@/lib/time';
import type { TrickId } from '@/lib/tricks';
import { weatherFor } from '@/lib/weather';
import { wishFor } from '@/lib/wishes';
import { fonts, useSkin, wool } from '@/theme';

/** Tap the window and she comes over to look out with you. */
const atWindow = LIFE.find((a) => a.id === 'window') ?? LIFE[0];

/** The kitten who already said hello since the app was opened. */
let greeted: string | null = null;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const { cat, members, userId, latest, catAction, refreshCat } = useStore(
    useShallow((s) => ({ cat: s.cat, members: s.members, userId: s.userId, latest: s.activity[0], catAction: s.catAction, refreshCat: s.refreshCat })),
  );
  const live = useLiveCat(4000);
  const { streak, keptToday } = useStreak();
  const today = useToday();
  const openQuests = useMyOpenQuests();
  const tip = usePrefs((p) => p.tip);
  const readNote = usePrefs((p) => p.readNote);
  const [focused, setFocused] = useState(true);
  const [height, setHeight] = useState(0);
  const [toys, setToys] = useState(false);
  const [gift, setGift] = useState(false);
  const [letter, setLetter] = useState<{ from: string; text: string } | null>(null);
  const [paw, setPaw] = useState(false);
  const [near, setNear] = useState(false);

  // ------------------------------------------------------------ stage: one row on top, one row at the bottom, her room in between
  const { width } = win;
  const full = height || win.height;
  const big = Math.min(106, width * 0.268);
  const small = Math.round(big * 0.85);
  const under = insets.bottom > 0 ? insets.bottom + 12 : 24;
  const dockTop = full - under - big;
  const stage = useMemo(() => makeStage(width, full, dockTop - 4), [width, full, dockTop]);
  const { k } = stage;
  const hudTop = insets.top + 6;
  const ribbonTop = hudTop + HUD_H + 13;
  const talkTop = ribbonTop + ribbonSize(full).total + 8;

  // ------------------------------------------------------------ light
  const asleep = !!live?.asleep && cat?.status !== 'away';
  const { light: base, hour } = useDaylight(asleep);
  const [lamp, setLamp] = useState<boolean | null>(null);
  const [bulbs, setBulbs] = useState<boolean | null>(null);
  const light = useMemo(() => {
    const l = { ...base };
    if (lamp === false) {
      l.lamp = [0, 0, 0];
      l.catLamp = base.catLamp.map((v) => v * 0.45);
    } else if (lamp === true) l.lamp = base.lamp.map((v, i) => Math.max(v, [0.85, 0.5, 0.2][i]));
    if (bulbs === false) l.bulbs = [0, 0, 0];
    else if (bulbs === true) l.bulbs = base.bulbs.map((v, i) => Math.max(v, [0.8, 0.52, 0.24][i]));
    return l;
  }, [base, lamp, bulbs]);
  const night = Math.min(1, light.night * 1.1);
  const tilt = useTilt(focused);
  const catLight = useMemo(() => ({ amb: light.catAmb, lamp: light.catLamp, glow: light.night > 0.55 ? (light.night - 0.55) * 2.2 : 0 }), [light]);
  const weather = weatherFor(today);

  // ------------------------------------------------------------ the kitten
  const stroll = useStroll();
  const scene = useScene(stroll);
  const look = useSharedValue<Look>({ on: 0, x: 0, y: 0 });
  const toy = useToy(look);
  const visitor = useVisitor(look);
  const { list, spawn, drop } = useParticles();
  const [say, setSay] = useState<string | null>(() => {
    // hello, once per app session (the flag is set after mount)
    const st = useStore.getState();
    const me = st.members.find((m) => m.user_id === st.userId);
    if (!st.cat || greeted === st.cat.created_at || !me || st.cat.asleep || st.cat.status !== 'ok') return null;
    if (now() - Date.parse(st.cat.created_at) < 10 * 60_000) return `Hi! I’m ${st.cat.name}. Will you stroke me?`;
    return greeting(todFromDate(new Date(now())), me.display_name === YOU ? null : me.display_name);
  });
  const quiet = useRef<ReturnType<typeof setTimeout> | null>(null);
  const strokes = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPet = useRef(0);
  const lastPlay = useRef(0);
  const covered = toys || gift || !!letter;

  const speak = useCallback((text: string | null, ms = 2800) => {
    if (quiet.current) clearTimeout(quiet.current);
    setSay(text);
    if (text) quiet.current = setTimeout(() => setSay(null), ms);
  }, []);

  /** Particles come from wherever she is right now. */
  const puff = useCallback(
    (kind: ParticleKind, n = 1, low = false) => {
      const p = stroll.place.value;
      const mouth = low || kind === 'crumb' || kind === 'fluff';
      spawn(kind, stage.sx(p.x + (mouth ? 7 : -3) * p.s + (kind === 'heart' ? (Math.random() - 0.5) * 80 : 0)), stage.sy(p.y - (low ? 40 : mouth ? 138 : 250) * p.s), n);
    },
    [spawn, stage, stroll],
  );

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      void refreshCat();
      const id = setInterval(() => {
        void refreshCat();
        setPrefs({ visited: now() });
      }, 120_000);
      return () => {
        setFocused(false);
        setPrefs({ visited: now() });
        purr(false);
        clearInterval(id);
      };
    }, [refreshCat]),
  );
  useEffect(() => {
    greeted = useStore.getState().cat?.created_at ?? null;
    const news: ReturnType<typeof setTimeout>[] = [];
    if (say) {
      quiet.current = setTimeout(() => setSay(null), 5200);
      void scene.play(async (c) => c.act('wave', MOVE_MS.wave), true);
      // then the gossip: what your partner did while you were out
      const st = useStore.getState();
      newsLines(st.activity, st.members, st.userId, Math.max(getPrefs().visited, now() - 48 * 3_600_000)).forEach((line, i) => {
        news.push(setTimeout(() => {
          const c = useStore.getState().cat;
          // nobody tells stories in their sleep
          if (c && !c.asleep && c.status === 'ok' && !scene.busy.current && !strokes.current) speak(line, 3400);
        }, 5700 + i * 3900));
      });
    }
    setPrefs({ visited: now() });
    if (!getPrefs().askedNotifications) void requestNotifications();
    return () => {
      news.forEach(clearTimeout);
      if (quiet.current) clearTimeout(quiet.current);
      if (strokes.current) clearInterval(strokes.current);
      purr(false);
    };
    // first mount only: says hello and asks for reminders once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // close to the glass she stands in front of the bowl and the yarn
  useAnimatedReaction(
    () => stroll.place.value.s > 1.16,
    (v, before) => {
      if (v !== before && before !== null) scheduleOnRN(setNear, v);
    },
  );

  // what the little scenes may use; always up to date, without restarting anything
  const props = useRef<Props>(null as unknown as Props);
  useEffect(() => {
    props.current = { say: speak, sound, puff, visitor, look, weather, night: night > 0.5, food: live?.food ?? 100, bulbs: light.bulbs[0] > 0.2 };
  });

  const sad = !!cat && !asleep && (cat.status === 'sick' || (!!live && (live.food < 12 || live.joy < 12)));
  const awake = !!cat && cat.status === 'ok' && !asleep && !sad;

  // ------------------------------------------------------------ her own ideas
  useEffect(() => {
    if (!focused || !awake || covered) return;
    let last = '';
    let on = true;
    let id: ReturnType<typeof setTimeout>;
    const later = (ms: number) => {
      id = setTimeout(async () => {
        if (!scene.busy.current && !strokes.current) {
          const act = nextAct(props.current, last);
          last = act.id;
          await scene.play(act.play(props.current), true);
        }
        // the page may have changed while she was at it
        if (on) later(4500 + Math.random() * 8000);
      }, ms);
    };
    later(7000 + Math.random() * 4000);
    return () => {
      on = false;
      clearTimeout(id);
    };
  }, [focused, awake, covered, scene]);

  // bedtime: she always sleeps on her rug
  useEffect(() => {
    if (asleep) void scene.play(async (c) => c.go(SPOTS.rug), true);
  }, [asleep, scene]);

  // a wish came true somewhere in the app
  const granted = useGranted();
  const seenWish = useRef(granted);
  useEffect(() => {
    if (!focused || granted === seenWish.current) return;
    seenWish.current = granted;
    const t = setTimeout(() => {
      if (scene.busy.current) return;
      speak('My wish! You did it!', 2600);
      puff('star', 6);
      void scene.play(async (c) => c.act('hooray', MOVE_MS.hooray));
    }, 500);
    return () => clearTimeout(t);
  }, [granted, focused, scene, speak, puff]);

  const fail = useCallback(
    (e: unknown) => {
      speak(friendlyError(e), 3600);
      void scene.play(async (c) => c.act('no', 760));
    },
    [scene, speak],
  );

  const eat = useCallback(
    (line: string) =>
      scene.play(async (c) => {
        speak(null);
        sound('munch');
        await c.act('eat', 420);
        for (let i = 0; i < 4; i++) {
          puff('crumb', 3);
          await c.wait(i < 3 ? 550 : CHEW_MS + 150 - 420 - 3 * 550);
        }
        sound('chime');
        puff('heart', 4);
        speak(line, 2600);
        await c.act('yum', 1350);
      }),
    [scene, speak, puff],
  );

  const pounce = useCallback(
    (line: string) =>
      scene.play(async (c) => {
        speak(null);
        await c.act('watch', 950);
        await c.act('crouch', 180);
        sound('boop');
        const from = stroll.at.current.x;
        const x = toy.ball.value.x;
        const dir = x > from ? 1 : -1;
        await c.leap({ x: Math.max(92, Math.min(262, x - dir * 46)), y: 622 });
        toy.kick(dir);
        sound('yarn');
        puff('star', 5);
        speak(line, 2400);
        await c.act('yum', 1200);
        await c.go(SPOTS.rug);
      }),
    [scene, speak, puff, toy, stroll],
  );

  // your partner did something just now: see it happen
  const seen = useRef(latest?.id);
  const latestId = latest?.id;
  useEffect(() => {
    if (!latest || seen.current === latest.id) return;
    seen.current = latest.id;
    if (!focused || scene.busy.current || latest.user_id === userId || now() - Date.parse(latest.created_at) > 20_000) return;
    const name = members.find((m) => m.user_id === latest.user_id)?.display_name;
    const who = TheirName(name);
    const later = setTimeout(() => {
      if (scene.busy.current) return;
      if (latest.kind === 'feed') void eat(`${who} brought me fish!`);
      else if (latest.kind === 'play') {
        toy.fling();
        void pounce(`${who} is fun!`);
      } else if (latest.kind === 'pet' && !asleep) {
        puff('heart', 5);
        speak(`${who} gives the best scratches`, 2400);
        void scene.play(async (c) => c.act('bliss', 2200));
      } else if (latest.kind === 'note' && !asleep) {
        speak(`Post for you! From ${theirName(name)}!`, 2800);
        void scene.play(async (c) => c.act('hooray', MOVE_MS.hooray));
      }
    }, 60);
    return () => clearTimeout(later);
    // only a new entry should start a scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestId]);

  // sleepy z's and sad tears
  useEffect(() => {
    if (!focused || !cat || cat.status === 'away' || (!asleep && !sad)) return;
    const id = setInterval(
      () => {
        if (asleep) spawn('zed', stage.sx(262), stage.sy(392));
        else if (!scene.busy.current) spawn('tear', stage.sx(Math.random() < 0.5 ? 129 : 213), stage.sy(462));
      },
      asleep ? 1700 : 2600,
    );
    return () => clearInterval(id);
  }, [asleep, sad, focused, cat, spawn, stage, scene]);

  // her wish of the day drifts by now and then
  const wish = wishFor(today);
  const wishOpen = awake && cat?.wish_day !== today && tip > 2;
  const [cloud, setCloud] = useState(false);
  useEffect(() => {
    if (!focused || !wishOpen) return;
    let id: ReturnType<typeof setTimeout>;
    const show = () => {
      setCloud(true);
      id = setTimeout(() => {
        setCloud(false);
        id = setTimeout(show, 34_000);
      }, 15_000);
    };
    id = setTimeout(show, 6500);
    return () => {
      clearTimeout(id);
      setCloud(false);
    };
  }, [focused, wishOpen]);

  if (!cat || !live) return <View style={styles.fill} />;

  const away = cat.status === 'away';
  const sick = cat.status === 'sick';
  const low = live.food < 25 || live.joy < 25 || live.energy < 20;
  const calm: CatMood = asleep ? 'sleep' : sick ? 'sick' : sad ? 'sad' : low ? 'droop' : 'idle';
  const reaction = scene.reaction;
  const mood = reaction?.mood ?? calm;
  const bandage = !!cat.found_at && now() - Date.parse(cat.found_at) < 24 * 3600 * 1000;
  const moodText = away ? 'Out exploring…' : sick ? 'Feeling poorly' : asleep ? 'Fast asleep' : live.food < 25 ? 'Hungry' : live.energy < 20 ? 'Sleepy' : live.joy < 25 ? 'A bit lonely' : 'Cozy & happy';
  const me = members.find((m) => m.user_id === userId);
  const partner = members.find((m) => m.user_id !== userId);
  const unread = !!partner?.note && !!partner.note_at && partner.note_at > readNote;
  const giftReady = !!me && me.gift_day !== today && (tip > 2 || now() - Date.parse(cat.created_at) > 3_600_000);
  const parcel = away || asleep || sick ? null : unread ? 'note' : giftReady ? 'gift' : null;

  /** The first minutes: she shows you around, one thing at a time. */
  const nextTip = (from: number, line: string, ms = 4200) => {
    if (getPrefs().tip !== from) return false;
    setPrefs({ tip: from + 1 });
    speak(line, ms);
    return true;
  };

  // ------------------------------------------------------------ touching her (never a buzz, only purrs)
  const strokeStart = (zone: Zone) => {
    if (away || scene.busy.current) return;
    if (asleep) {
      speak('Shh… dreaming of fish', 2200);
      return;
    }
    scene.cut();
    look.value = { on: 0, x: 0, y: 0 };
    speak(null);
    if (zone === 'belly' && !sick) scene.react('giggle');
    else if (zone === 'tail' && !sick) scene.react('watch');
    else {
      if (!sick) scene.react('pet');
      purr(true);
    }
    let n = 0;
    if (strokes.current) clearInterval(strokes.current);
    strokes.current = setInterval(() => {
      n += 1;
      if (sick) {
        if (n % 5 === 1) puff('heart');
        return;
      }
      if (zone === 'belly') {
        if (n === 5) scene.react('tickle');
        if (n > 5 && n % 4 === 0) puff('heart');
      } else if (zone !== 'tail') {
        if (n % 3 === 1) puff('heart');
        if (n === 11) scene.react('bliss');
      }
    }, 170);
  };
  const strokeEnd = (ms: number, zone: Zone, tap: boolean) => {
    if (!strokes.current) return;
    clearInterval(strokes.current);
    strokes.current = null;
    if (!tap && Date.now() - lastPet.current > 30_000) {
      lastPet.current = Date.now();
      catAction('pet').catch(() => {});
    }
    if (sick) {
      speak('Thank you… that helps a little', 2400);
      void scene.play(async (c) => { await c.wait(700); purr(false); }, true);
      return;
    }
    if (tap && zone !== 'head') {
      purr(false);
      if (zone === 'nose') {
        sound('boop');
        happened('boop');
        const third = timesToday('boop') % 3 === 0;
        speak(third ? 'Ah… ah…' : 'Boop!', 1300);
        void scene.play(async (c) => {
          if (!third) return c.act('yum', 700);
          await c.act('sneeze', 740);
          puff('fluff', 6);
          speak('CHOO!', 1300);
          await c.wait(700);
        }, true);
      } else if (zone === 'paw') {
        speak('Pat pat', 1300);
        void scene.play(async (c) => c.act('pat', MOVE_MS.pat), true);
      } else if (zone === 'tail') {
        speak('Hey! That’s my tail', 1900);
        void scene.play(async (c) => { await c.act('watch', 500); await c.act('twirl', MOVE_MS.twirl); await c.act('dizzy', 1200); }, true);
      } else {
        speak('Hihi!', 1200);
        void scene.play(async (c) => c.act('giggle', 900), true);
      }
      return;
    }
    if (zone === 'belly') {
      if (ms > 1100) happened('belly');
      speak(ms > 1100 ? 'Hihihi! Stop! …don’t stop' : 'Hihi! That tickles', 2000);
      void scene.play(async (c) => { await c.act(ms > 1100 ? 'tickle' : 'giggle', 800); await c.act('yum', 700); await c.go(SPOTS.rug); }, true);
      return;
    }
    if (zone === 'tail') {
      speak('Swish.', 1300);
      void scene.play(async (c) => { await c.wait(300); await c.go(SPOTS.rug); }, true);
      return;
    }
    const long = ms > 1500;
    if (ms > 2500) happened('cuddle');
    // someone may have fed her already, then the toys are next
    const full = live.food > 94;
    if (!nextTip(0, full ? 'That was lovely! Press Play, I have toys!' : 'That was lovely! Now… is there fish?')) speak(tap ? 'Prrrt?' : long ? 'Purrr… don’t stop' : 'Prrrt!', 1800);
    else if (full) setPrefs({ tip: 2 });
    void scene.play(async (c) => {
      await c.wait(long ? 900 : 650);
      purr(false);
      await c.act('idle', 500);
      await c.go(SPOTS.rug);
    }, true);
  };

  // ------------------------------------------------------------ care
  const feed = () => {
    if (scene.busy.current) return;
    if (live.food > 94) {
      // no fish wasted on a full tummy
      if (!nextTip(1, 'I’m so full! Press Play, I have toys!')) speak('I’m so full… look at this tummy!', 2600);
      void scene.play(async (c) => { await c.act('giggle', 900); await c.act('wash', 1500); });
      return;
    }
    if (cat.fish < FEED_COST) {
      speak('The fish jar is empty. A quest or a game brings more!', 3400);
      void scene.play(async (c) => c.act('no', 760));
      return;
    }
    const first = getPrefs().tip === 1;
    if (first) setPrefs({ tip: 2 });
    void eat(first ? 'Yum! Press Play, I have toys!' : 'Mmm… best fish ever');
    catAction('feed').then(() => happened('feed')).catch(fail);
  };

  const throwYarn = (thrown: boolean) => {
    if (away || asleep) {
      if (asleep) speak('Zzz…', 1400);
      return;
    }
    if (scene.busy.current) return;
    if (sick || live.energy < 10) {
      if (thrown) return;
      speak(sick ? 'Too weak to play… medicine first?' : 'Too sleepy to run… a quiet game?', 3000);
      void scene.play(async (c) => c.act('no', 760));
      return;
    }
    if (!thrown) toy.fling();
    void pounce('Again! Again!');
    happened('yarn');
    // throwing the yarn again and again is free fun; it only counts as playtime once in a while
    if (Date.now() - lastPlay.current < 45_000) return;
    lastPlay.current = Date.now();
    catAction('play').catch(() => {});
  };

  const openToys = () => {
    if (sick) {
      speak('Too weak to play… medicine first?', 3000);
      if (!scene.busy.current) void scene.play(async (c) => c.act('no', 760));
      return;
    }
    if (getPrefs().tip === 2) setPrefs({ tip: 3 });
    setToys(true);
  };

  const sleepOrWake = () => {
    if (scene.busy.current) return;
    if (asleep) {
      speak('Mmm… what a nap!', 2400);
      void scene.play(async (c) => c.act('wake', 1500));
      catAction('wake').catch(fail);
      return;
    }
    if (live.energy >= 95) {
      speak('Not sleepy yet, I’m full of beans!', 2600);
      void scene.play(async (c) => c.act('no', 760));
      return;
    }
    speak('Night night…', 2400);
    void scene.play(async (c) => {
      await c.go(SPOTS.rug);
      await c.act('yawn', 1500);
      catAction('sleep').catch(fail);
      await c.act('loaf', 500);
    });
  };

  const medicine = () => {
    if (scene.busy.current) return;
    if (cat.fish < MEDICINE_COST) {
      speak(`Medicine costs ${MEDICINE_COST} fish. A quest or two will do it!`, 3600);
      return;
    }
    catAction('medicine')
      .then(() => {
        sound('chime');
        puff('heart', 6);
        speak('I feel so much better!', 2800);
        void scene.play(async (c) => { await c.act('yum', 1200); await c.act('hooray', MOVE_MS.hooray); });
      })
      .catch(fail);
  };

  const trick = (id: TrickId) => {
    setToys(false);
    if (asleep) {
      speak('Zzz…', 1400);
      return;
    }
    happened('trick');
    look.value = { on: 0, x: 0, y: 0 };
    if (id !== 'five') {
      void scene.play(async (c) => { await c.go(SPOTS.rug); await trickScript(id, props.current)(c); });
      return;
    }
    void scene.play(async (c) => {
      await c.go(SPOTS.rug);
      speak('Paw up! Tap it!', 3000);
      setPaw(true);
      await c.act('five', 3200);
      setPaw(false);
      speak('Aww. Next time!', 1700);
      await c.act('no', 700);
    });
  };
  const highFive = () => {
    setPaw(false);
    sound('pop');
    puff('star', 8);
    speak('Yes! Best team!', 1900);
    void scene.play(async (c) => { await c.act('hooray', MOVE_MS.hooray); await c.act('yum', 700); });
  };

  const need = !away && !asleep && !reaction && !say && !covered ? (sick ? 'med' : live.food < 25 ? 'treat' : live.energy < 20 ? 'moonp' : live.joy < 25 ? 'ball' : null) : null;
  const grant = { med: medicine, treat: feed, moonp: sleepOrWake, ball: () => throwYarn(false) };
  const needLabel = { med: 'She needs medicine', treat: 'She is hungry', moonp: 'She is sleepy', ball: 'She wants to play' };
  const showWish = !need && cloud && wishOpen && !reaction && !say && !covered;

  const alone = members.length < 2;
  const charms: Charm[] = [
    { to: '/quests', label: 'Quests', art: 'list', thread: wool.orange, badge: openQuests ? String(openQuests) : undefined },
    { to: '/album', label: 'Album', art: 'book', thread: wool.blue },
    { to: '/shop', label: 'Shop', art: 'purse', thread: wool.sage },
    { to: '/us', label: 'Us', art: 'hearts2', thread: wool.coral, badge: alone ? '+1' : undefined },
  ];
  // on short phones her thoughts go to the other side of her head
  const cramped = isCramped(stage, talkTop);
  const cloudAt = { x: stage.sx(cramped ? 48 : 284), y: cramped ? stage.sy(396) : Math.max(stage.sy(404), talkTop + 44 * k), size: 94 * k, flip: cramped };

  return (
    <View testID="home-root" style={styles.fill} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <Room
        stage={stage}
        light={light}
        hour={hour}
        theme={cat.room}
        tilt={tilt}
        active={focused}
        weather={weather}
        onLamp={() => {
          sound('pop');
          setLamp((v) => !(v ?? base.lamp[0] > 0.2));
        }}
        onBulbs={() => {
          sound('pop');
          setBulbs((v) => !(v ?? base.bulbs[0] > 0.2));
        }}
        onWindow={() => {
          if (!awake || scene.busy.current) return;
          void scene.play(atWindow.play(props.current), true);
        }}
      />

      {/* everyone on the floor; whoever is closer to you stands in front */}
      <View pointerEvents="box-none" style={styles.actors}>
        {away ? (
          <Note stage={stage} name={cat.name} />
        ) : (
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: near ? 3 : 1 }]}>
            <Kitten
              stage={stage}
              stroll={stroll}
              label={`Pet ${cat.name}`}
              mood={mood}
              moodKey={reaction?.key ?? 0}
              scarf={cat.scarf}
              light={catLight}
              sick={sick}
              bandage={bandage}
              active={focused}
              look={look}
              night={night}
              onStrokeStart={strokeStart}
              onStrokeEnd={strokeEnd}
            />
          </View>
        )}
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 2 }]}>
          <Bowl stage={stage} food={live.food} night={night} />
          {parcel ? (
            <Parcel
              kind={parcel}
              stage={stage}
              night={night}
              onPress={() => {
                if (parcel === 'gift') setGift(true);
                else if (partner?.note) {
                  setLetter({ from: partner.display_name, text: partner.note });
                  setPrefs({ readNote: partner.note_at ?? '' });
                }
              }}
            />
          ) : null}
          {away ? null : <Toy stage={stage} toy={toy} night={night} active={focused} onThrow={() => throwYarn(true)} />}
        </View>
      </View>

      <LinearGradient pointerEvents="none" colors={['rgba(96,52,20,0)', `rgba(${night > 0.5 ? '30,18,40' : '120,66,28'},0.34)`]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: under + big * 1.15 }} />
      <Visitor v={visitor} stage={stage} night={night} active={focused} />
      <Particles list={list} drop={drop} k={k} />
      {paw && !away ? <PawTarget x={stage.sx(243)} y={stage.sy(470)} size={78 * k} onPress={highFive} /> : null}

      {need ? <Thought art={need} {...cloudAt} night={night} label={needLabel[need]} onPress={grant[need]} /> : null}
      {showWish ? (
        <Thought
          art={wish.art}
          {...cloudAt}
          night={night}
          label={`Her wish: ${wish.text}`}
          onPress={() => {
            setCloud(false);
            speak(wish.text, 3600);
          }}
        />
      ) : null}
      {say && !away ? <Speech text={say} stage={stage} stroll={stroll} minTop={talkTop} hudEnd={ribbonTop} menuLeft={width - 12 - ribbonSize(full).w} /> : null}

      <Hud cat={cat} mood={moodText} streak={streak} keptToday={keptToday} tilt={tilt} width={width} top={hudTop} />
      <Ribbon charms={charms} tilt={tilt} top={ribbonTop} height={full} active={focused} />

      <View style={[styles.dock, { bottom: under, height: big }]} pointerEvents="box-none">
        {away ? (
          <View style={{ flex: 1, paddingHorizontal: 22, justifyContent: 'center' }}>
            <FeltButton label={`Look for ${cat.name}`} color={wool.blueDeep} icon={<Image source={ART.paw} style={{ width: 30, height: 30 }} contentFit="contain" />} onPress={() => router.push('/search')} />
          </View>
        ) : (
          <>
            <CareButton label="Feed" art="treat" cloth="#FCE3C4" thread={wool.orange} meter={live.food} price={FEED_COST} low={!sick && live.food < 30} size={small} night={night} onPress={feed} />
            {sick ? (
              <CareButton label="Medicine" art="med" cloth="#F9D2CB" thread={wool.coral} price={MEDICINE_COST} low size={big} night={night} onPress={medicine} />
            ) : (
              <CareButton label="Play" art="yball" cloth="#FAD6CE" thread={wool.coral} meter={live.joy} low={live.joy < 30} size={big} night={night} onPress={openToys} />
            )}
            <CareButton label={asleep ? 'Wake' : 'Sleep'} art={asleep ? 'sun' : 'moonp'} cloth="#D3E3EA" thread={wool.blueDeep} meter={live.energy} low={!asleep && live.energy < 25} size={small} night={night} onPress={sleepOrWake} />
          </>
        )}
      </View>

      <ToyBox
        visible={toys}
        onClose={() => {
          setToys(false);
          if (getPrefs().tip === 3) nextTip(3, 'Quests hang on the ribbon. They bring us fish!', 5000);
        }}
        onYarn={() => {
          setToys(false);
          if (asleep) speak('Zzz…', 1400);
          else throwYarn(false);
        }}
        onTrick={trick}
      />
      <GiftDialog visible={gift} onClose={() => setGift(false)} onOpened={() => {}} />
      <NoteDialog
        note={letter}
        onClose={() => setLetter(null)}
        onReply={() => {
          setLetter(null);
          router.push({ pathname: '/us', params: { write: '1' } });
        }}
      />
    </View>
  );
}

/** Where to tap for a high five. */
function PawTarget({ x, y, size, onPress }: { x: number; y: number; size: number; onPress: () => void }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withSequence(withTiming(1, { duration: 420 }), withTiming(0, { duration: 420 })), -1);
  }, [t]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.55 + t.value * 0.45, transform: [{ scale: 0.86 + t.value * 0.22 }] }));
  return (
    <Animated.View entering={ZoomIn.duration(160)} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2 }}>
      <Squish onPress={onPress} accessibilityLabel="High five" hitSlop={14} style={{ width: size, height: size }} sound={false}>
        <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 4, borderColor: '#FFF6E6', borderStyle: 'dashed' }, ring]} />
      </Squish>
    </Animated.View>
  );
}

/** What she leaves behind when nobody looked after her. */
function Note({ stage, name }: { stage: ReturnType<typeof makeStage>; name: string }) {
  const { k } = stage;
  const s = useSkin();
  const w = 128 * k;
  return (
    <Animated.View entering={FadeIn.duration(500)} style={{ position: 'absolute', left: 0, right: 0, top: stage.sy(404), alignItems: 'center' }}>
      <Felt color={s.night ? '#5F4F6D' : '#FFFBF3'} radius={14} inset={6} outer={{ transform: [{ rotate: '-2.5deg' }] }} style={{ paddingHorizontal: 22, paddingVertical: 14, maxWidth: 250 * k }}>
        <Text style={{ fontFamily: fonts.hand, fontSize: 15, lineHeight: 22, color: s.ink, textAlign: 'center' }} maxFontSizeMultiplier={1.1}>
          I got lonely, so I went exploring. Come find me? Both of you!
        </Text>
        <Text style={{ fontFamily: fonts.hand, fontSize: 14, lineHeight: 20, color: s.thread, textAlign: 'right', marginTop: 4 }} maxFontSizeMultiplier={1.1}>
          love, {name}
        </Text>
      </Felt>
      <Image source={ART.note} style={{ width: w, height: w, marginTop: -8 * k }} contentFit="contain" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#C99B72', overflow: 'hidden' },
  actors: { ...StyleSheet.absoluteFill, zIndex: 0 },
  dock: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-end', paddingHorizontal: 14 },
});
