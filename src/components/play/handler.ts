import { useCallback, useEffect, useRef } from 'react';

/** A function that never changes but always calls the newest version: safe to hand to a worklet. */
export function useHandler<A extends unknown[]>(fn: (...args: A) => void): (...args: A) => void {
  const last = useRef(fn);
  useEffect(() => {
    last.current = fn;
  });
  return useCallback((...args: A) => last.current(...args), []);
}

/** Timers that stop when the screen closes or a new round starts. */
export function useTimers() {
  const all = useRef(new Set<ReturnType<typeof setTimeout>>());
  const clear = useCallback(() => {
    all.current.forEach(clearTimeout);
    all.current.clear();
  }, []);
  const after = useCallback((ms: number, fn: () => void) => {
    const id = setTimeout(() => {
      all.current.delete(id);
      fn();
    }, ms);
    all.current.add(id);
  }, []);
  useEffect(() => clear, [clear]);
  return { after, clear };
}
