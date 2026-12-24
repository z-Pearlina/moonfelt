import { isAuthRetryableFetchError, type RealtimeChannel } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { english } from './bidi';
import { friendlyError, NO_CONNECTION } from './errors';
import { gameOf, scoreText } from './games';
import { ROOMS, SCARVES, SPOTS } from './game';
import { cancelAllCatNotifications, scheduleCatNotifications } from './notifications';
import { TheirName, theirName } from './people';
import { isConfigured, supabase } from './supabase';
import { addDays, dayIn, deviceTimeZone } from './time';
import { treasureOf } from './treasures';
import type { Activity, Cat, CatAction, Completion, GameId, GameResult, GiftResult, Home, HomePreview, Member, Quest, Scarf, Score, SearchResult, Treasure } from './types';

export type Toast = { id: number; text: string; tone: 'info' | 'good' | 'bad' | 'fish' | 'star' };

type State = {
  phase: 'booting' | 'ready' | 'error';
  bootError: string | null;
  needsSetup: boolean;
  userId: string | null;
  home: Home | null;
  members: Member[];
  cat: Cat | null;
  quests: Quest[];
  completions: Completion[];
  /** finished quests from before `completions` begins */
  doneBefore: number;
  inventory: string[];
  activity: Activity[];
  scores: Score[];
  treasures: Treasure[];
  /** days that earned a square on the quilt, oldest first */
  quilt: string[];
  /** the Supabase project still has the first version of the database */
  oldDatabase: boolean;
  draftName: string;
  toasts: Toast[];
};

type Actions = {
  boot: () => Promise<void>;
  loadHome: (homeId: string) => Promise<void>;
  reload: () => Promise<void>;
  refreshCat: () => Promise<void>;
  setDraftName: (name: string) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  createHome: (catName: string, scarf: Scarf) => Promise<void>;
  previewHome: (code: string) => Promise<HomePreview>;
  joinHome: (code: string) => Promise<void>;
  reclaimSpot: (code: string, oldUser: string) => Promise<void>;
  catAction: (action: CatAction) => Promise<Cat>;
  addQuest: (q: { title: string; ownerId: string; reward: 2 | 4 | 6; repeat: 'once' | 'daily' }) => Promise<void>;
  deleteQuest: (id: string) => Promise<void>;
  completeQuest: (quest: Quest) => Promise<{ reward: number; bonus: number; streak: number } | null>;
  undoQuest: (quest: Quest) => Promise<void>;
  buyItem: (item: string) => Promise<void>;
  equipItem: (item: string) => Promise<void>;
  renameCat: (name: string) => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
  leaveHome: () => Promise<void>;
  search: (spot: number) => Promise<SearchResult>;
  finishGame: (game: GameId, score: number) => Promise<GameResult>;
  openGift: () => Promise<GiftResult>;
  grantWish: () => Promise<void>;
  leaveNote: (text: string) => Promise<void>;
};

const EMPTY = { home: null, members: [], cat: null, quests: [], completions: [], doneBefore: 0, inventory: [], activity: [], scores: [], treasures: [], quilt: [] };
const LOG = 200;

let channel: RealtimeChannel | null = null;
/** the home our channel listens to */
let tuned: string | null = null;
let lookout: ReturnType<typeof setInterval> | null = null;
let starting: Promise<void> | null = null;
let toastId = 0;

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export const useStore = create<State & Actions>()((set, get) => {
  /** Reminders follow every change; tonight's nudge is only for days without a finished quest. */
  const remind = (cat: Cat | null) => {
    const { home, completions, userId } = get();
    const today = dayIn(home?.timezone ?? 'UTC');
    return scheduleCatNotifications(cat, completions.some((c) => c.user_id === userId && c.day === today));
  };

  const toastPartnerActivity = (a: Activity) => {
    const { userId } = get();
    if (!a.user_id || a.user_id === userId) {
      if (a.kind === 'ran_away' || a.kind === 'got_sick') get().toast(describeActivity(a, get()), 'bad');
      // whoever finished the last quest has already heard the good news
      if (a.kind === 'streak' && get().activity.find((x) => x.kind === 'quest')?.user_id !== userId) get().toast(describeActivity(a, get()), 'fish');
      return;
    }
    if (a.kind === 'pet' || a.kind === 'set') return;
    const { home, members } = get();
    if (home && a.kind !== 'left' && !members.some((m) => m.user_id === a.user_id)) {
      // back with a new phone: learn their name first
      fetchHome(home.id).then(() => get().toast(describeActivity(a, get()), 'good')).catch(handleMembershipLoss);
      return;
    }
    get().toast(describeActivity(a, get()), a.kind === 'found' || a.kind === 'note' ? 'good' : a.kind === 'game' || a.kind === 'treasure' ? 'star' : 'info');
  };

  /** Practice mode swaps the actions below. Whatever the server still answers after that is ignored. */
  const online = () => get().loadHome === loadHome;

  /** Everything about a home, fresh from the server. */
  const fetchHome = async (homeId: string) => {
    const since = addDays(dayIn('UTC'), -60);
    const [h, m, q, qc, inv, act, cat, kept, gs, tr, all] = await Promise.all([
      supabase.from('homes').select('*').eq('id', homeId).single(),
      supabase.from('home_members').select('*').eq('home_id', homeId).order('joined_at'),
      supabase.from('quests').select('*').eq('home_id', homeId).order('created_at'),
      supabase.from('quest_completions').select('*').eq('home_id', homeId).gte('day', since),
      supabase.from('inventory').select('item').eq('home_id', homeId),
      supabase.from('activity').select('*').eq('home_id', homeId).order('created_at', { ascending: false }).limit(LOG),
      supabase.rpc('refresh_cat', { p_home: homeId }),
      supabase.from('activity').select('*').eq('home_id', homeId).eq('kind', 'streak').order('created_at').limit(1000),
      supabase.from('game_scores').select('*').eq('home_id', homeId),
      supabase.from('treasures').select('*').eq('home_id', homeId).order('found_at'),
      supabase.from('quest_completions').select('*', { count: 'exact', head: true }).eq('home_id', homeId),
    ]);
    const home = must<Home>(h);
    const catRow = must<Cat>(cat);
    if (!online()) return;
    const recent = must<Completion[]>(qc) ?? [];
    set({
      home,
      members: must<Member[]>(m) ?? [],
      quests: must<Quest[]>(q) ?? [],
      completions: recent,
      doneBefore: Math.max(0, (all.count ?? 0) - recent.length),
      inventory: (must<{ item: string }[]>(inv) ?? []).map((r) => r.item),
      activity: must<Activity[]>(act) ?? [],
      quilt: (must<Activity[]>(kept) ?? []).reduce((days: string[], a) => addPatch(days, a, home.timezone), []),
      // a project that still has the first database simply has no games yet
      scores: gs.error ? [] : ((gs.data as Score[]) ?? []),
      treasures: tr.error ? [] : ((tr.data as Treasure[]) ?? []),
      oldDatabase: !!(gs.error || tr.error),
      cat: catRow,
    });
    void remind(catRow);
  };

  const subscribe = (homeId: string) => {
    if (channel && tuned === homeId && channel.state === 'joined') return;
    if (channel) void supabase.removeChannel(channel);
    tuned = homeId;
    // the live line may be down for longer than a moment. Until it is back, look for news every minute
    lookout ??= setInterval(() => {
      if (channel && channel.state !== 'joined' && AppState.currentState !== 'background') void get().reload();
    }, 60_000);
    const f = `home_id=eq.${homeId}`;
    channel = supabase
      .channel(`home:${homeId}:${Date.now()}`)
      .on('system', {}, (p: { extension?: string; status?: string }) => {
        // from now on we hear everything. Whatever happened before that, or while the line was down, is fetched once
        if (p.extension !== 'postgres_changes' || p.status !== 'ok' || get().home?.id !== homeId) return;
        fetchHome(homeId).catch(handleMembershipLoss);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'cats', filter: f }, (p) => {
        const cat = p.new as Cat;
        set({ cat });
        void remind(cat);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'quests', filter: f }, (p) => {
        const q = p.new as Quest;
        set((s) => (s.quests.some((x) => x.id === q.id) ? s : { quests: [...s.quests, q] }));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'quests' }, (p) => {
        const id = (p.old as Partial<Quest>).id;
        if (id) set((s) => ({ quests: s.quests.filter((x) => x.id !== id) }));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'quest_completions', filter: f }, (p) => {
        const c = p.new as Completion;
        set((s) => (s.completions.some((x) => x.quest_id === c.quest_id && x.day === c.day) ? s : { completions: [...s.completions, c] }));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'quest_completions' }, (p) => {
        const o = p.old as Partial<Completion>;
        if (o.quest_id && o.day) set((s) => ({ completions: s.completions.filter((c) => !(c.quest_id === o.quest_id && c.day === o.day)) }));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'home_members', filter: f }, (p) => {
        const m = p.new as Member;
        set((s) => ({ members: [...s.members.filter((x) => x.user_id !== m.user_id), m] }));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'home_members', filter: f }, (p) => {
        const m = p.new as Member;
        if (get().members.some((x) => x.user_id === m.user_id)) {
          set((s) => ({ members: s.members.map((x) => (x.user_id === m.user_id ? m : x)) }));
        } else {
          void get().reload(); // someone took back their place after reinstalling
        }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'home_members' }, (p) => {
        const o = p.old as Partial<Member>;
        if (o.home_id !== get().home?.id) return;
        if (o.user_id === get().userId) {
          clearHome();
          return;
        }
        set((s) => ({ members: s.members.filter((x) => x.user_id !== o.user_id) }));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inventory', filter: f }, (p) => {
        const item = (p.new as { item: string }).item;
        set((s) => (s.inventory.includes(item) ? s : { inventory: [...s.inventory, item] }));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity', filter: f }, (p) => {
        const a = p.new as Activity;
        if (get().activity.some((x) => x.id === a.id)) return;
        set((s) => ({ activity: [a, ...s.activity].slice(0, LOG), quilt: a.kind === 'streak' ? addPatch(s.quilt, a, s.home?.timezone) : s.quilt }));
        toastPartnerActivity(a);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_scores', filter: f }, (p) => {
        const g = p.new as Score;
        if (g?.game) set((s) => ({ scores: [...s.scores.filter((x) => !(x.user_id === g.user_id && x.game === g.game)), g] }));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'treasures', filter: f }, (p) => {
        const t = p.new as Treasure;
        set((s) => (s.treasures.some((x) => x.treasure === t.treasure) ? s : { treasures: [...s.treasures, t] }));
      })
      .subscribe();
  };

  const clearHome = () => {
    if (channel) void supabase.removeChannel(channel);
    channel = null;
    tuned = null;
    if (lookout) clearInterval(lookout);
    lookout = null;
    void cancelAllCatNotifications();
    set({ ...EMPTY });
  };

  const withHome = () => {
    const home = get().home;
    if (!home) throw new Error('not_member');
    return home;
  };

  const handleMembershipLoss = (e: unknown) => {
    if (e instanceof Error && /not_member/.test(e.message)) clearHome();
  };

  const loadHome = async (homeId: string) => {
    await fetchHome(homeId);
    if (!online()) return;
    subscribe(homeId);
    // tidy up one-off quests finished more than three days ago
    const today = dayIn(get().home?.timezone ?? 'UTC');
    const stale = get().quests.filter(
      (x) => x.repeat === 'once' && get().completions.some((c) => c.quest_id === x.id && c.day < addDays(today, -3)),
    );
    if (stale.length) {
      void supabase.from('quests').delete().in('id', stale.map((x) => x.id)).then(() => {
        set((s) => ({ quests: s.quests.filter((x) => !stale.some((y) => y.id === x.id)) }));
      });
    }
  };

  return {
    phase: 'booting',
    bootError: null,
    needsSetup: !isConfigured,
    userId: null,
    ...EMPTY,
    oldDatabase: false,
    draftName: '',
    toasts: [],

    async boot() {
      if (!isConfigured) {
        // the welcome screen offers the demo until .env is filled in
        set({ phase: 'ready', needsSetup: true, bootError: null });
        return;
      }
      // a second try happens behind the "no internet" page, not behind an empty screen
      if (get().phase !== 'error') set({ phase: 'booting', bootError: null });
      const start = async () => {
        try {
          const signIn = async () => {
            const { data, error } = await supabase.auth.signInAnonymously();
            if (error) throw error;
            return data.user?.id ?? null;
          };
          const { data, error: stale } = await supabase.auth.getSession();
          // the sign-in is still there and only couldn't be renewed right now: never swap it for a new person
          if (stale && isAuthRetryableFetchError(stale)) throw stale;
          let uid = data.session?.user?.id ?? null;
          if (!uid) uid = await signIn();
          if (!uid) throw new Error('not_authenticated');

          let res = await supabase.from('home_members').select('home_id').eq('user_id', uid).maybeSingle();
          if (res.error && /jwt|token|auth/i.test(res.error.message)) {
            // the key is out of date: renew it, and only start over if that is impossible (the invite code brings you back)
            const renewed = await supabase.auth.refreshSession();
            if (renewed.error && isAuthRetryableFetchError(renewed.error)) throw renewed.error;
            uid = renewed.data.session?.user?.id ?? null;
            if (!uid) {
              await supabase.auth.signOut();
              uid = await signIn();
            }
            res = await supabase.from('home_members').select('home_id').eq('user_id', uid ?? '').maybeSingle();
          }
          if (res.error) throw new Error(res.error.message);
          if (!online()) return;
          set({ userId: uid });
          if (res.data?.home_id) await loadHome(res.data.home_id);
          else clearHome();
          if (online()) set({ phase: 'ready', bootError: null });
        } catch (e) {
          if (online()) set({ phase: 'error', bootError: friendlyError(e) });
        }
      };
      starting ??= start().finally(() => {
        starting = null;
      });
      // nobody should stare at the splash screen forever. If the answer still comes later, the app simply opens
      const late = new Promise<void>((done) => {
        setTimeout(() => {
          if (get().phase === 'booting') set({ phase: 'error', bootError: NO_CONNECTION });
          done();
        }, 12_000);
      });
      await Promise.race([starting, late]);
    },

    loadHome,

    async reload() {
      const home = get().home;
      if (!home) return;
      try {
        await loadHome(home.id);
      } catch (e) {
        handleMembershipLoss(e);
      }
    },

    async refreshCat() {
      const home = get().home;
      if (!home) return;
      try {
        const cat = must<Cat>(await supabase.rpc('refresh_cat', { p_home: home.id }));
        set({ cat });
        void remind(cat);
      } catch (e) {
        handleMembershipLoss(e);
      }
    },

    setDraftName: (draftName) => set({ draftName }),

    toast(text, tone = 'info') {
      const id = ++toastId;
      set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text: english(text), tone }] }));
      setTimeout(() => get().dismissToast(id), 3400);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    async createHome(catName, scarf) {
      const id = must<string>(
        await supabase.rpc('create_home', {
          p_display_name: get().draftName.trim(),
          p_cat_name: catName.trim(),
          p_scarf: scarf,
          p_timezone: deviceTimeZone(),
        }),
      );
      await loadHome(id);
    },

    async previewHome(code) {
      return must<HomePreview>(await supabase.rpc('home_preview', { p_code: code.trim().toUpperCase() }));
    },

    async joinHome(code) {
      const id = must<string>(await supabase.rpc('join_home', { p_code: code.trim().toUpperCase(), p_display_name: get().draftName.trim() }));
      await loadHome(id);
    },

    async reclaimSpot(code, oldUser) {
      const id = must<string>(
        await supabase.rpc('reclaim_spot', { p_code: code.trim().toUpperCase(), p_old_user: oldUser, p_display_name: get().draftName.trim() }),
      );
      await loadHome(id);
    },

    async catAction(action) {
      const home = withHome();
      try {
        const cat = must<Cat>(await supabase.rpc('cat_action', { p_home: home.id, p_action: action }));
        set({ cat });
        void remind(cat);
        return cat;
      } catch (e) {
        handleMembershipLoss(e);
        if (e instanceof Error && /cat_away|cat_sick/.test(e.message)) void get().refreshCat();
        throw e;
      }
    },

    async addQuest({ title, ownerId, reward, repeat }) {
      const home = withHome();
      const row = must<Quest>(
        await supabase
          .from('quests')
          .insert({ home_id: home.id, owner_id: ownerId, title: title.trim(), reward, repeat, created_by: get().userId })
          .select()
          .single(),
      );
      set((s) => (s.quests.some((x) => x.id === row.id) ? s : { quests: [...s.quests, row] }));
    },

    async deleteQuest(id) {
      const prev = get().quests;
      set({ quests: prev.filter((q) => q.id !== id) });
      const { error } = await supabase.from('quests').delete().eq('id', id);
      if (error) {
        set({ quests: prev });
        throw new Error(error.message);
      }
    },

    async completeQuest(quest) {
      const home = withHome();
      const day = dayIn(home.timezone);
      const optimistic: Completion = {
        quest_id: quest.id,
        home_id: home.id,
        user_id: get().userId ?? '',
        day,
        reward: quest.reward,
        completed_at: new Date().toISOString(),
      };
      set((s) => ({ completions: [...s.completions, optimistic] }));
      try {
        const res = must<{ reward: number; bonus: number; streak: number }>(await supabase.rpc('complete_quest', { p_quest: quest.id }));
        void get().refreshCat();
        return res;
      } catch (e) {
        set((s) => ({ completions: s.completions.filter((c) => !(c.quest_id === quest.id && c.day === day && c === optimistic)) }));
        handleMembershipLoss(e);
        if (e instanceof Error && /already_done/.test(e.message)) void get().reload();
        throw e;
      }
    },

    async undoQuest(quest) {
      const home = withHome();
      const day = dayIn(home.timezone);
      const prev = get().completions;
      set({ completions: prev.filter((c) => !(c.quest_id === quest.id && c.day === day)) });
      try {
        must(await supabase.rpc('undo_quest', { p_quest: quest.id }));
        void get().refreshCat();
      } catch (e) {
        set({ completions: prev });
        throw e;
      }
    },

    async buyItem(item) {
      const home = withHome();
      const cat = must<Cat>(await supabase.rpc('buy_item', { p_home: home.id, p_item: item }));
      set((s) => ({ cat, inventory: s.inventory.includes(item) ? s.inventory : [...s.inventory, item] }));
    },

    async equipItem(item) {
      const home = withHome();
      const cat = must<Cat>(await supabase.rpc('equip_item', { p_home: home.id, p_item: item }));
      set({ cat });
    },

    async renameCat(name) {
      const home = withHome();
      const cat = must<Cat>(await supabase.rpc('rename_cat', { p_home: home.id, p_name: name.trim() }));
      set({ cat });
      void remind(cat);
    },

    async setDisplayName(name) {
      must(await supabase.rpc('set_display_name', { p_name: name.trim() }));
      const uid = get().userId;
      set((s) => ({ members: s.members.map((m) => (m.user_id === uid ? { ...m, display_name: name.trim() } : m)) }));
    },

    async leaveHome() {
      must(await supabase.rpc('leave_home'));
      clearHome();
    },

    async search(spot) {
      const home = withHome();
      const res = must<SearchResult>(await supabase.rpc('search_spot', { p_home: home.id, p_spot: spot }));
      await get().reload();
      return res;
    },

    async finishGame(game, score) {
      const home = withHome();
      const res = must<GameResult>(await supabase.rpc('finish_game', { p_home: home.id, p_game: game, p_score: Math.round(score) }));
      void get().refreshCat();
      const { data } = await supabase.from('game_scores').select('*').eq('home_id', home.id);
      if (data) set({ scores: data as Score[] });
      return res;
    },

    async openGift() {
      const home = withHome();
      const res = must<GiftResult>(await supabase.rpc('open_gift', { p_home: home.id }));
      const { userId } = get();
      const day = dayIn(home.timezone);
      set((s) => ({
        members: s.members.map((m) => (m.user_id === userId ? { ...m, gift_day: day } : m)),
        treasures: res.treasure && !s.treasures.some((t) => t.treasure === res.treasure) ? [...s.treasures, { home_id: home.id, treasure: res.treasure, found_by: userId, found_at: new Date().toISOString() }] : s.treasures,
        inventory: res.item && !s.inventory.includes(res.item) ? [...s.inventory, res.item] : s.inventory,
      }));
      if (res.fish) void get().refreshCat();
      return res;
    },

    async grantWish() {
      const home = withHome();
      set({ cat: must<Cat>(await supabase.rpc('grant_wish', { p_home: home.id })) });
    },

    async leaveNote(text) {
      must(await supabase.rpc('leave_note', { p_text: text.trim() }));
      const uid = get().userId;
      set((s) => ({ members: s.members.map((m) => (m.user_id === uid ? { ...m, note: text.trim(), note_at: new Date().toISOString() } : m)) }));
    },
  };
});

/** Each day can only earn one square. */
function addPatch(days: string[], a: Activity, tz = 'UTC'): string[] {
  const day = dayIn(tz, new Date(a.created_at));
  return days.includes(day) ? days : [...days, day];
}

// keep things fresh when the app comes back to the foreground
let lastReload = 0;
AppState.addEventListener('change', (state) => {
  if (state !== 'active') return;
  const s = useStore.getState();
  if (!s.home) return;
  if (Date.now() - lastReload < 15_000) return;
  lastReload = Date.now();
  void s.reload();
});

// ---------------------------------------------------------------- helpers

export function memberName(s: Pick<State, 'members' | 'userId'>, userId: string | null, you = 'You') {
  if (!userId) return 'Someone';
  if (userId === s.userId) return you;
  const m = s.members.find((x) => x.user_id === userId);
  return m ? TheirName(m.display_name) : 'Someone';
}

function itemName(item: string) {
  const [kind, id] = item.split(':');
  if (kind === 'scarf') return `${SCARVES.find((x) => x.id === id)?.name ?? id} scarf`;
  return `${ROOMS.find((x) => x.id === id)?.name ?? id} wallpaper`;
}

export function describeActivity(a: Activity, s: Pick<State, 'members' | 'userId' | 'cat'>): string {
  const who = memberName(s, a.user_id);
  const cat = s.cat?.name ?? 'the cat';
  const d = a.detail ?? {};
  const spot = SPOTS.find((x) => x.id === Number(d.spot))?.name.toLowerCase() ?? 'neighborhood';
  switch (a.kind) {
    case 'created':
      return `${who} adopted ${String(d.cat ?? cat)}`;
    case 'joined':
      return `${who} joined the home`;
    case 'left':
      return `${d.name ? TheirName(String(d.name)) : who} moved out`;
    case 'reclaimed':
      return `${who} came back`;
    case 'feed':
      return `${who} fed ${cat}`;
    case 'play':
      return `${who} played with ${cat}`;
    case 'pet':
      return `${who} gave ${cat} cuddles`;
    case 'sleep':
      return `${who} tucked ${cat} into bed`;
    case 'wake':
      return `${who} woke ${cat} up`;
    case 'medicine':
      return `${who} gave ${cat} medicine`;
    case 'quest': {
      const r = Number(d.reward ?? 0);
      return `${who} finished “${String(d.title ?? 'a quest')}”${r > 0 ? ` (+${r} fish)` : ''}`;
    }
    case 'streak':
      return `${Number(d.streak ?? 1)}-day streak! +${Number(d.bonus ?? 10)} bonus fish`;
    case 'bought':
      return `${who} bought the ${itemName(String(d.item ?? ''))}`;
    case 'renamed':
      return `${who} renamed the cat to ${String(d.name ?? cat)}`;
    case 'game': {
      const id = String(d.game) as GameId;
      const text = `${who} ${id === 'stitch' ? 'solved today’s stitch in' : id === 'tower' ? 'climbed' : id === 'snacks' ? 'caught' : 'played Peekaboo for'} ${scoreText(id, Number(d.score ?? 0))}`;
      return gameOf(id) ? `${text}${d.record ? '. A new best!' : ''}` : `${who} played a game`;
    }
    case 'treasure':
      return `${cat} brought ${who === 'You' ? 'you' : theirName(who === 'Your partner' ? null : who)} a treasure: ${treasureOf(Number(d.treasure))?.name ?? 'something small'}`;
    case 'set':
      return `A full set of treasures! The ${itemName(String(d.item ?? ''))} is yours`;
    case 'wish':
      return `${who} made ${cat}’s wish come true`;
    case 'note':
      return `${who} left a note`;
    case 'got_sick':
      return `${cat} got sick`;
    case 'ran_away':
      return `${cat} ran away!`;
    case 'searched':
      return `${who} searched the ${spot}`;
    case 'spotted':
      return `${who} spotted ${cat} at the ${spot}!`;
    case 'found':
      return `${who} found ${cat}! Welcome home`;
    default:
      return `${who} did something`;
  }
}
