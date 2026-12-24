/// <reference types="jest" />
import { AuthRetryableFetchError } from '@supabase/supabase-js';

import { NO_CONNECTION } from '@/lib/errors';
import { useStore } from '@/lib/store';
import type { Activity, Cat, Home, Member } from '@/lib/types';

/** The store with a server on the other side. The server is a stand-in that answers whatever the test puts here. */
type Change = { event: string; table: string; heard: (p: { new?: unknown; old?: unknown }) => void };
const mockRows: Record<string, unknown> = {};
const mockChanges: Change[] = [];
let mockLive: ((p: unknown) => void) | null = null;
let mockLine = 'joined';
const mockAuth = { getSession: jest.fn(), signInAnonymously: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() };

jest.mock('@/lib/supabase', () => {
  const answer = (data: unknown): unknown => {
    const chain: unknown = new Proxy(() => chain, {
      get: (_, key) => (key === 'then' ? (ok: (v: unknown) => unknown) => Promise.resolve({ data, error: null, count: Array.isArray(data) ? data.length : null }).then(ok) : () => chain),
    });
    return chain;
  };
  const channel = {
    get state() {
      return mockLine;
    },
    on(kind: string, filter: { event: string; table: string }, heard: (p: unknown) => void) {
      if (kind === 'system') mockLive = heard;
      else mockChanges.push({ ...filter, heard });
      return channel;
    },
    subscribe: () => channel,
  };
  return {
    isConfigured: true,
    supabase: { get auth() { return mockAuth; }, from: (table: string) => answer(mockRows[table]), rpc: (name: string) => answer(mockRows[name]), channel: () => channel, removeChannel: () => void (mockChanges.length = 0) },
  };
});

const state = () => useStore.getState();
const at = new Date().toISOString();
const member = (user_id: string, display_name: string) => ({ home_id: 'h', user_id, display_name, joined_at: at, last_seen: at }) as Member;
const did = (id: number, user_id: string | null, kind: string, detail: Record<string, unknown> = {}) => ({ id, home_id: 'h', user_id, kind, detail, created_at: at }) as Activity;
const happens = (table: string, event: string, row: unknown) => mockChanges.filter((c) => c.table === table && c.event === event).forEach((c) => c.heard({ new: row }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockLine = 'joined';
  Object.assign(mockRows, {
    homes: { id: 'h', code: 'HZNBJ7', timezone: 'Africa/Algiers', created_by: 'me', created_at: at } as Home,
    home_members: [member('me', 'Zineb'), member('you', 'Amine')],
    quests: [],
    quest_completions: [],
    inventory: [],
    activity: [],
    game_scores: [],
    treasures: [],
    refresh_cat: { home_id: 'h', name: 'Mishmish', scarf: 'mint', room: 'peach', status: 'ok', food: 80, joy: 80, energy: 80, asleep: false, fish: 20, xp: 0, stats_at: at, created_at: at } as Cat,
  });
  useStore.setState({ phase: 'booting', bootError: null, userId: 'me', home: null, members: [], activity: [], toasts: [] });
});

describe('opening the app', () => {
  test('without internet the sign-in is kept, and nobody new is made up', async () => {
    mockAuth.getSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError('Network request failed', 0) });
    await state().boot();
    expect(state()).toMatchObject({ phase: 'error', bootError: NO_CONNECTION });
    expect(mockAuth.signInAnonymously).not.toHaveBeenCalled();
  });

  test('a new phone gets a sign-in of its own', async () => {
    mockAuth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mockAuth.signInAnonymously.mockResolvedValue({ data: { user: { id: 'new' } }, error: null });
    mockRows.home_members = null;
    await state().boot();
    expect(state()).toMatchObject({ phase: 'ready', userId: 'new', home: null });
  });

  test('nobody stares at the splash screen for longer than twelve seconds, and a late answer still counts', async () => {
    let answer = (_: unknown) => {};
    mockAuth.getSession.mockReturnValue(new Promise((ok) => (answer = ok)));
    mockRows.home_members = null;
    void state().boot();
    await jest.advanceTimersByTimeAsync(11_000);
    expect(state().phase).toBe('booting');
    await jest.advanceTimersByTimeAsync(1500);
    expect(state()).toMatchObject({ phase: 'error', bootError: NO_CONNECTION });
    answer({ data: { session: { user: { id: 'me' } } }, error: null });
    await jest.advanceTimersByTimeAsync(20);
    expect(state()).toMatchObject({ phase: 'ready', userId: 'me' });
  });
});

describe('two phones', () => {
  const heard = () => state().toasts.map((t) => t.text.replace(/[\u200e\u200f\u2066-\u2069]/g, ''));

  test('whoever finished a quest first also hears that the streak goes on', async () => {
    await state().loadHome('h');
    happens('activity', 'INSERT', did(1, 'me', 'quest', { title: 'Read', reward: 4 }));
    happens('activity', 'INSERT', did(2, 'you', 'quest', { title: 'Run', reward: 6 }));
    happens('activity', 'INSERT', did(3, null, 'streak', { streak: 2, bonus: 10 }));
    expect(heard()).toEqual(['Amine finished “Run” (+6 fish)', '2-day streak! +10 bonus fish']);
  });

  test('whoever finished last has already heard it', async () => {
    await state().loadHome('h');
    happens('activity', 'INSERT', did(1, 'me', 'quest', { title: 'Read', reward: 4 }));
    happens('activity', 'INSERT', did(2, null, 'streak', { streak: 2, bonus: 10 }));
    expect(heard()).toEqual([]);
  });

  test('what happened while the line was down is fetched as soon as it is back', async () => {
    await state().loadHome('h');
    expect(state().quests).toHaveLength(0);
    mockRows.quests = [{ id: 'q', home_id: 'h', owner_id: 'you', title: 'Run', reward: 6, repeat: 'once', created_by: 'you', created_at: at }];
    mockLive?.({ extension: 'postgres_changes', status: 'ok' });
    await jest.advanceTimersByTimeAsync(20);
    expect(state().quests).toHaveLength(1);
  });

  test('while the live line is broken, the app looks for news every minute', async () => {
    await state().leaveHome();
    await state().loadHome('h');
    mockRows.quests = [{ id: 'q', home_id: 'h', owner_id: 'you', title: 'Run', reward: 6, repeat: 'once', created_by: 'you', created_at: at }];
    await jest.advanceTimersByTimeAsync(61_000);
    expect(state().quests).toHaveLength(0); // the line is fine: nothing to ask for
    mockLine = 'errored';
    await jest.advanceTimersByTimeAsync(61_000);
    expect(state().quests).toHaveLength(1);
  });

  test('somebody back with a new phone is greeted by name', async () => {
    await state().loadHome('h');
    mockRows.home_members = [member('me', 'Zineb'), member('you-again', 'Amine')];
    happens('activity', 'INSERT', did(4, 'you-again', 'reclaimed'));
    await jest.advanceTimersByTimeAsync(20);
    expect(heard()).toEqual(['Amine came back']);
  });

  test('removing a finished quest does not take back that it was done', async () => {
    mockRows.quests = [{ id: 'q', home_id: 'h', owner_id: 'me', title: 'Read', reward: 4, repeat: 'once', created_by: 'me', created_at: at }];
    mockRows.quest_completions = [{ quest_id: 'q', home_id: 'h', user_id: 'me', day: at.slice(0, 10), reward: 4, completed_at: at }];
    await state().loadHome('h');
    await state().deleteQuest('q');
    expect(state().quests).toHaveLength(0);
    expect(state().completions).toHaveLength(1);
  });
});
