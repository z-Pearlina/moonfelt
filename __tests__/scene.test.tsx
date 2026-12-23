/// <reference types="jest" />
import { act, renderHook } from 'expo-router/testing-library';

import { type Script, useScene } from '@/components/home/scene';
import type { Stroll } from '@/components/home/stroll';

const stroll = { stay: jest.fn(), hop: () => 400, leap: () => 500, arrive: jest.fn() } as unknown as Stroll;

beforeEach(() => jest.useFakeTimers());

/** Starts a scene and reports what happened in it. */
async function start(script: (note: (what: string) => void) => Script, idle = true) {
  const log: string[] = [];
  const hook = await renderHook(() => useScene(stroll));
  await act(async () => {
    void hook.result.current.play(script((what) => log.push(what)), idle).then(() => log.push('over'));
  });
  return { ...hook, log };
}
const visit = (note: (what: string) => void): Script => async (c) => {
  try {
    note('it lands on her nose');
    await c.act('watch', 5000);
    note('it flies on');
  } finally {
    note('it leaves');
  }
};

test('a scene plays to its end and leaves her calm', async () => {
  const { result, log } = await start(visit, false);
  expect(result.current.busy.current).toBe(true);
  expect(result.current.reaction?.mood).toBe('watch');
  await act(async () => jest.advanceTimersByTimeAsync(5000));
  expect(log).toEqual(['it lands on her nose', 'it flies on', 'it leaves', 'over']);
  expect(result.current.busy.current).toBe(false);
  expect(result.current.reaction).toBeNull();
});

test('a scene that is interrupted still tidies up after itself', async () => {
  const { result, log } = await start(visit);
  await act(async () => result.current.cut());
  expect(log).toEqual(['it lands on her nose', 'it leaves', 'over']);
  // and nothing of it is left to happen later
  await act(async () => jest.advanceTimersByTimeAsync(10_000));
  expect(log).toHaveLength(3);
});

test('a new scene takes over at once', async () => {
  const { result, log } = await start(visit);
  await act(async () => {
    void result.current.play(async (c) => {
      await c.act('eat', 1000);
      log.push('yum');
    });
  });
  expect(result.current.reaction?.mood).toBe('eat');
  expect(result.current.busy.current).toBe(true);
  await act(async () => jest.advanceTimersByTimeAsync(1000));
  expect(log).toEqual(['it lands on her nose', 'it leaves', 'over', 'yum']);
  expect(result.current.busy.current).toBe(false);
});

test('leaving the room ends the scene', async () => {
  const { log, unmount } = await start(visit);
  await act(async () => unmount());
  expect(log).toEqual(['it lands on her nose', 'it leaves', 'over']);
});
