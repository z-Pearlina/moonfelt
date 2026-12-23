import { useCallback, useEffect, useMemo, useRef } from 'react';

class Cut extends Error {}

/** Runs one little story at a time. A new one (or leaving the screen) ends the old one at its next pause. */
export function useScript() {
  const take = useRef(0);
  const stop = useCallback(() => {
    take.current += 1;
  }, []);
  const run = useCallback(async (story: (wait: (ms: number) => Promise<void>) => Promise<void>) => {
    take.current += 1;
    const mine = take.current;
    const wait = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        setTimeout(() => (take.current === mine ? resolve() : reject(new Cut())), ms);
      });
    try {
      await story(wait);
    } catch (e) {
      if (!(e instanceof Cut)) throw e;
    }
  }, []);
  useEffect(() => stop, [stop]);
  return useMemo(() => ({ run, stop }), [run, stop]);
}
