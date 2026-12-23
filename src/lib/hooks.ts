import { useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { now as clock, onTravel } from './clock';
import { advance, levelOf, toLive } from './game';
import { play } from './sound';
import { useStore } from './store';
import { addDays, dayIn } from './time';
import { trickAt } from './tricks';
import type { Quest } from './types';

/** Re-renders every `ms` milliseconds. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const tick = () => setNow(clock());
    const id = setInterval(tick, ms);
    const off = onTravel(tick);
    return () => {
      clearInterval(id);
      off();
    };
  }, [ms]);
  return now;
}

/** The cat's stats right now, ticking down between server updates. */
export function useLiveCat(intervalMs = 4000) {
  const cat = useStore((s) => s.cat);
  const now = useNow(intervalMs);
  return useMemo(() => (cat ? advance(toLive(cat), now) : null), [cat, now]);
}

export function useToday() {
  const tz = useStore((s) => s.home?.timezone ?? 'UTC');
  const now = useNow(60_000);
  return useMemo(() => dayIn(tz, new Date(now)), [tz, now]);
}

export type QuestView = Quest & { doneToday: boolean; doneBefore: boolean; mine: boolean };

/** Quests to show today: daily ones reset each day, one-offs disappear the day after they're done. */
export function useQuestViews(): QuestView[] {
  const { quests, completions, userId } = useStore(useShallow((s) => ({ quests: s.quests, completions: s.completions, userId: s.userId })));
  const today = useToday();
  return useMemo(() => {
    const views: QuestView[] = [];
    for (const q of quests) {
      const doneToday = completions.some((c) => c.quest_id === q.id && c.day === today);
      const doneBefore = completions.some((c) => c.quest_id === q.id && c.day < today);
      if (q.repeat === 'once' && doneBefore && !doneToday) continue;
      views.push({ ...q, doneToday, doneBefore, mine: q.owner_id === userId });
    }
    return views;
  }, [quests, completions, userId, today]);
}

export function useMyOpenQuests() {
  const views = useQuestViews();
  return views.filter((q) => q.mine && !q.doneToday).length;
}

/** A little fanfare, wherever you are in the app, when she reaches a new level. */
export function useLevelUps() {
  const id = useStore((s) => s.cat?.home_id);
  const level = useStore((s) => (s.cat ? levelOf(s.cat.xp) : 0));
  const last = useRef({ id, level });
  useEffect(() => {
    const before = last.current;
    last.current = { id, level };
    if (!id || before.id !== id || !before.level || level <= before.level) return;
    const t = setTimeout(() => {
      const { cat, toast } = useStore.getState();
      if (!cat) return;
      const trick = trickAt(level);
      toast(trick ? `Level ${level}! ${cat.name} learned a trick: ${trick.name}` : `${cat.name} grew! She is level ${level} now`, 'star');
      play('chime');
    }, 1300);
    return () => clearTimeout(t);
  }, [id, level]);
}

/** Streak still counts if it was kept today or yesterday. */
export function useStreak() {
  const cat = useStore((s) => s.cat);
  const today = useToday();
  if (!cat || !cat.streak_day) return { streak: 0, keptToday: false };
  const keptToday = cat.streak_day === today;
  const alive = keptToday || cat.streak_day === addDays(today, -1);
  return { streak: alive ? cat.streak : 0, keptToday };
}
