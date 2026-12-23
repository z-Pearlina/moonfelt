import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { CatMood } from '@/components/cat/director';

import type { Spot, Stroll } from './stroll';

/** Thrown inside a scene when something else takes over. */
class Cut extends Error {}

export type Crew = {
  wait: (ms: number) => Promise<void>;
  /** play a mood; with `ms`, wait until it has played */
  act: (mood: CatMood | null, ms?: number) => Promise<void>;
  /** hop to a place in the room */
  go: (to: Spot) => Promise<void>;
  /** one big jump to a place in the room */
  leap: (to: Spot) => Promise<void>;
};
export type Script = (crew: Crew) => Promise<void>;

/**
 * Directs the kitten. A scene is a little async story; starting a new one cuts the old one short,
 * so she can always be interrupted. While a scene you asked for is playing she is `busy`.
 */
export function useScene(stroll: Stroll) {
  const [reaction, setReaction] = useState<{ mood: CatMood; key: number } | null>(null);
  const take = useRef(0);
  const keys = useRef(0);
  const busy = useRef(false);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const react = useCallback((mood: CatMood | null) => setReaction(mood ? { mood, key: ++keys.current } : null), []);

  const cut = useCallback(() => {
    take.current += 1;
    busy.current = false;
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    stroll.stay();
  }, [stroll]);

  const play = useCallback(
    async (script: Script, idle = false) => {
      cut();
      const mine = take.current;
      busy.current = !idle;
      const wait = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          const id = setTimeout(() => {
            timers.current.delete(id);
            if (take.current === mine) resolve();
            else reject(new Cut());
          }, ms);
          timers.current.add(id);
        });
      const crew: Crew = {
        wait,
        async act(mood, ms = 0) {
          react(mood);
          if (ms) await wait(ms);
        },
        async go(to) {
          const ms = stroll.hop(to);
          if (!ms) return;
          react('hop');
          await wait(ms);
          stroll.arrive();
        },
        async leap(to) {
          react('jump');
          await wait(stroll.leap(to));
        },
      };
      try {
        await script(crew);
      } catch (e) {
        if (e instanceof Cut) return;
        throw e;
      }
      if (take.current !== mine) return;
      busy.current = false;
      react(null);
    },
    [cut, react, stroll],
  );

  // when the screen goes away the story simply stops
  useEffect(() => {
    const all = timers.current;
    return () => {
      take.current += 1;
      all.forEach(clearTimeout);
      all.clear();
    };
  }, []);

  return useMemo(() => ({ reaction, react, play, cut, busy }), [reaction, react, play, cut]);
}
export type Scene = ReturnType<typeof useScene>;
