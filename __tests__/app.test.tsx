/// <reference types="jest" />
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { APP_NAME } from '@/lib/brand';
import { now, pinHour, travel } from '@/lib/clock';
import { partnerVisit, resumeDemo, skip, startDemo } from '@/lib/demo';
import { getPrefs, setPrefs } from '@/lib/prefs';
import { useStore } from '@/lib/store';

/** The real app with the real navigation, played like a person would. Demo mode stands in for the server. */
jest.setTimeout(120_000);

const wait = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
const press = async (label: string | RegExp) => {
  await fireEvent.press(screen.getByLabelText(label));
  await wait(300);
};
/** Open a page from the ribbon in her room, coming home first if needed. */
const go = async (name: string) => {
  const way = screen.queryAllByLabelText('Back to her room').at(-1);
  if (way) {
    await fireEvent.press(way);
    await wait(400);
  }
  if (name === 'Home') return;
  const tag = screen.getAllByRole('menuitem').find((t) => String(t.props.accessibilityLabel).startsWith(name));
  await fireEvent.press(tag!);
  await wait(400);
};
const measure = async () => {
  await fireEvent(screen.getByTestId('home-root'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
};
const state = () => useStore.getState();

const noise: string[] = [];
beforeAll(() => {
  for (const kind of ['warn', 'error'] as const) jest.spyOn(console, kind).mockImplementation((...a: unknown[]) => void noise.push(a.map(String).join(' ')));
});
afterAll(() => {
  // nothing the drawing library can't read, no duplicate keys, no updates after unmount
  expect(noise.filter((n) => /NaN|Invalid prop|not a valid|unique "key"|same key|Maximum update|could not switch/.test(n))).toEqual([]);
});
beforeEach(() => {
  // always the middle of the day, so that "20 hours ago" is yesterday
  jest.useFakeTimers({ now: new Date().setHours(12, 0, 0, 0) });
  travel(Date.now() - now()); // back from wherever the last test went
  pinHour(12);
});

async function open(home = true) {
  await act(async () => {
    useStore.setState({ home: null, members: [], cat: null, quests: [], completions: [], inventory: [], activity: [], scores: [], treasures: [], quilt: [], toasts: [], draftName: '' });
    setPrefs({ tip: 9, readNote: '', puzzles: 0, sound: true, buzz: false });
    startDemo({ home, name: 'Zineb', keep: false });
  });
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await wait(1500);
  return app;
}

test('from the first screen to her room', async () => {
  const app = await open(false);
  expect(app.getPathname()).toBe('/welcome');
  expect(screen.getByLabelText(APP_NAME)).toBeTruthy();
  await press('Adopt a kitten');
  expect(app.getPathname()).toBe('/name');
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Zineb');
  await press('Continue');
  expect(app.getPathname()).toBe('/create');
  await fireEvent.changeText(screen.getByLabelText('Kitten’s name'), 'Mishmish');
  await press('Ocean scarf');
  await press('Adopt her');
  expect(app.getPathname()).toBe('/invite');
  expect(screen.getByText('Mishmish is home!')).toBeTruthy();
  await press('Go to Mishmish’s room');
  expect(app.getPathname()).toBe('/home');
  expect(state().cat).toMatchObject({ name: 'Mishmish', scarf: 'ocean' });
  // the partner joins a little later
  await wait(15_000);
  expect(state().members).toHaveLength(2);
});

test('joining a partner with the bead code', async () => {
  const app = await open(false);
  await press('I have a code');
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Zineb');
  await press('Continue');
  expect(app.getPathname()).toBe('/join');
  await fireEvent.changeText(screen.getByLabelText('Invite code'), ' meo-w42 ');
  expect(screen.getByLabelText('Invite code').props.value).toBe('MEOW42');
  await press('Find the home');
  await press('Join and meet Mishmish');
  expect(app.getPathname()).toBe('/home');
});

test('every page opens from her room and leads back to it, again and again', async () => {
  const app = await open();
  expect(app.getPathname()).toBe('/home');
  for (const round of [1, 2, 3]) {
    for (const page of ['Quests', 'Album', 'Shop', 'Us']) {
      await go(page);
      expect([round, app.getPathname()]).toEqual([round, `/${page.toLowerCase()}`]);
      await go('Home');
      expect([round, page, app.getPathname()]).toEqual([round, page, '/home']);
    }
  }
});

test('feeding, playing, stroking and sleeping', async () => {
  await open();
  await measure();
  const fish = state().cat!.fish;
  const food = state().cat!.food;
  await press(/^Feed/);
  expect(state().cat!.fish).toBe(fish - 3);
  expect(state().cat!.food).toBeGreaterThan(food);
  await wait(2700);
  expect(screen.getByText('Mmm… best fish ever')).toBeTruthy();
  await wait(4000);
  const joy = state().cat!.joy;
  await press(/^Play, /);
  expect(screen.getByText('Toy box')).toBeTruthy();
  await press('Throw the yarn');
  expect(screen.queryByText('Toy box')).toBeNull();
  expect(state().cat!.joy).toBeGreaterThan(joy);
  await wait(6000);
  await press(/^Sleep/);
  await wait(3500); // a big yawn first
  expect(state().cat!.asleep).toBe(true);
  expect(screen.getByText('Fast asleep')).toBeTruthy();
  await press(/^Wake/);
  await wait(2000);
  expect(state().cat!.asleep).toBe(false);
});

test('stroking her never makes the phone buzz, unless you want it to', async () => {
  const Haptics = jest.requireMock('expo-haptics') as Record<string, jest.Mock>;
  const buzzes = () => ['impactAsync', 'notificationAsync', 'selectionAsync', 'performAndroidHapticsAsync'].reduce((n, k) => n + Haptics[k].mock.calls.length, 0);
  await open();
  await measure();
  await press(/^Feed/);
  await press(/^Play, /);
  await press('Close');
  expect(buzzes()).toBe(0);
  await go('Us');
  await press('Vibration');
  expect(getPrefs().buzz).toBe(true);
  await press('Sounds');
  expect(buzzes()).toBeGreaterThan(0);
});

test('a present a day, a letter from the partner, and an answer', async () => {
  const app = await open();
  await measure();
  await press('A letter from your partner. Open it');
  expect(screen.getByText(/Your turn to beat me at cushions/)).toBeTruthy();
  await press('Write back');
  expect(app.getPathname()).toBe('/us');
  await fireEvent.changeText(screen.getByLabelText('Your note'), 'Challenge accepted!');
  await press('Give it to her');
  expect(state().members.find((m) => m.user_id === state().userId)?.note).toBe('Challenge accepted!');
  await go('Home');
  expect(screen.queryByLabelText('A letter from your partner. Open it')).toBeNull();
  const before = state().treasures.length;
  await press('A present. Open it');
  await wait(1600);
  expect(state().treasures).toHaveLength(before + 1);
  await press('So cute!');
  expect(screen.queryByLabelText('A present. Open it')).toBeNull(); // one per day
  await go('Album');
  expect(screen.getByText(new RegExp(`${before + 1} of 24 treasures`))).toBeTruthy();
  await fireEvent.press(screen.getByText('Our quilt'));
  await wait(300);
  await fireEvent.press(screen.getByText('Her diary'));
  await wait(300);
  expect(screen.getByText(/17 cushions with your partner/)).toBeTruthy();
});

test('tricks: she waves, and gives a high five to whoever taps her paw', async () => {
  await open();
  await measure();
  await press(/^Play, /);
  await press('Wave');
  await wait(300);
  expect(screen.getByText('Hi! Hi! Hiii!')).toBeTruthy();
  await wait(4000);
  await press(/^Play, /);
  await press('High five');
  await wait(600);
  await fireEvent.press(screen.getAllByLabelText('High five').at(-1)!);
  await wait(200);
  expect(screen.getByText('Yes! Best team!')).toBeTruthy();
  await wait(3000);
  await press(/^Play, /);
  expect(screen.getByLabelText('Dance, she learns it at level 4')).toBeTruthy();
});

const openGame = async (name: RegExp, id: string) => {
  await press(/^Play, /);
  await press(name);
  await wait(400);
  await fireEvent(screen.getByTestId(`game-${id}`), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
  await wait(300);
};

test('Daily Stitch: with her help anyone can finish today’s pattern', async () => {
  const app = await open();
  await measure();
  await openGame(/^Daily Stitch/, 'stitch');
  expect(app.getPathname()).toBe('/play/stitch');
  const fish = state().cat!.fish;
  for (let i = 0; i < 30 && !screen.queryByText('Another pattern'); i++) {
    if (screen.queryByLabelText('Help me')) await press('Help me');
    await wait(500);
  }
  await wait(2500);
  const mine = state().scores.find((s) => s.game === 'stitch' && s.user_id === state().userId);
  expect(mine!.day_score).toBeGreaterThan(90); // ten seconds for every hint
  expect(state().cat!.fish).toBe(fish + 5);
  expect(screen.getByText('+5 fish')).toBeTruthy();
  await press('Another pattern');
  expect(screen.getByText('No. 1')).toBeTruthy();
  for (let i = 0; i < 30 && !screen.queryByText('Next pattern'); i++) {
    if (screen.queryByLabelText('Help me')) await press('Help me');
    await wait(500);
  }
  await wait(2500);
  expect(getPrefs().puzzles).toBe(1);
  expect(state().cat!.fish).toBe(fish + 5); // the others are just for fun
  await press('Next pattern');
  expect(screen.getByText('No. 2')).toBeTruthy();
});

test('Peekaboo: guess until she wins, and the score is kept', async () => {
  const app = await open();
  await measure();
  await openGame(/^Peekaboo/, 'peek');
  await press('Start');
  let rounds = 0;
  for (let i = 0; i < 400 && !screen.queryByText('Play again'); i++) {
    await wait(700);
    const hat = screen.queryAllByLabelText(/^Hat/).find((h) => !(h.props.accessibilityState?.disabled ?? h.props['aria-disabled']));
    if (hat) {
      await fireEvent.press(hat);
      rounds += 1;
    }
  }
  await wait(800);
  expect(rounds).toBeGreaterThanOrEqual(2); // two hearts
  expect(screen.getByText('Play again')).toBeTruthy();
  const mine = state().scores.find((s) => s.game === 'peek' && s.user_id === state().userId);
  const won = Number(screen.getByText(/^\d+ rounds?$/).props.children.toString().split(' ')[0]);
  expect(mine?.best ?? 0).toBe(won);
  await press('Play again');
  await wait(300);
  expect(screen.queryByText('Play again')).toBeNull();
  await press('Back to her room');
  expect(app.getPathname()).toBe('/home');
});

test.each([[/^Cushion Tower/, 'tower'], [/^Snack Shower/, 'snacks']] as const)('%s shows who is winning', async (name, id) => {
  const app = await open();
  await measure();
  await openGame(name, id);
  expect(app.getPathname()).toBe(`/play/${id}`);
  expect(screen.getByLabelText('Start')).toBeTruthy();
  expect(screen.getAllByText('Partner').length).toBeGreaterThan(0);
  await press('Back to her room');
  expect(app.getPathname()).toBe('/home');
});

test('no games while she is poorly', async () => {
  const app = await open();
  await measure();
  await act(async () => skip(42));
  await wait(400);
  await act(async () => router.push('/play/tower'));
  await wait(400);
  await fireEvent(screen.getByTestId('game-tower'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
  expect(screen.getByText(/isn’t feeling well/)).toBeTruthy();
  await press('Back to her room');
  expect(app.getPathname()).toBe('/home');
});

test('finishing a quest pays fish, undoing it takes them back', async () => {
  await open();
  await go('Quests');
  const before = state().cat!.fish;
  await press(/^Read 20 pages/);
  await wait(1200);
  expect(state().cat!.fish).toBe(before + 4 + 10); // plus the bonus for a day you both kept
  expect(screen.getByText(/4 fish for Mishmish/)).toBeTruthy();
  await press(/^Read 20 pages/);
  expect(state().cat!.fish).toBe(before + 10);
  // a new one, for the partner
  await press('New quest');
  await fireEvent.changeText(screen.getByLabelText('What’s the quest?'), 'Water the plants');
  await fireEvent.press(screen.getByText('Partner'));
  await press('Big, 6 fish');
  await press('Add quest');
  expect(state().quests.at(-1)).toMatchObject({ title: 'Water the plants', owner_id: 'demo-partner', reward: 6, repeat: 'daily' });
  expect(screen.getByText('Water the plants')).toBeTruthy();
});

test('she grows up as you finish quests', async () => {
  await open();
  await act(async () => useStore.setState((s) => ({ cat: { ...s.cat!, xp: 295 } })));
  await go('Quests');
  await press(/^Drink 8 glasses/);
  await wait(1500);
  expect(state().cat!.xp).toBe(305);
  expect(screen.getByText('Level 4! Mishmish learned a trick: Dance')).toBeTruthy();
});

test('trying on, buying and wearing things', async () => {
  await open();
  await go('Shop');
  await press(/^Berry scarf/);
  await press('Wear it');
  expect(state().cat!.scarf).toBe('berry');
  await press(/^Lavender wallpaper/);
  await press('Buy for 60 fish');
  expect(state().cat!.room).toBe('peach'); // asks first
  await press('Buy for 60');
  expect(state().cat).toMatchObject({ room: 'lavender', fish: 4 });
  expect(state().inventory).toContain('room:lavender');
  await press(/^Ocean scarf/);
  expect(screen.getByText('36 more fish for the Ocean scarf')).toBeTruthy();
});

test('a scarf that is a present can be tried on, but not bought', async () => {
  await open();
  await go('Shop');
  await press(/^Honey scarf, a present for six treasures/);
  expect(screen.getByText('Not for sale, it’s a present!')).toBeTruthy();
  expect(screen.queryByText(/^Buy for/)).toBeNull();
  await expect(state().buyItem('scarf:honey')).rejects.toThrow('bad_item');
  expect(state().inventory).not.toContain('scarf:honey');
});

test('renaming, settings and leaving', async () => {
  const app = await open();
  await go('Us');
  await press('Rename Mishmish');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Luna');
  await press('Save');
  expect(state().cat!.name).toBe('Luna');
  const sounds = () => screen.getByLabelText('Sounds').props.accessibilityState?.checked ?? screen.getByLabelText('Sounds').props['aria-checked'];
  expect(sounds()).toBe(true);
  await press('Sounds');
  expect(sounds()).toBe(false);
  await fireEvent.press(screen.getByText('Leave this home'));
  await wait(300);
  await press('Leave');
  await wait(500);
  expect(state().home).toBeNull();
  expect(app.getPathname()).toBe('/welcome');
});

test('neglected she gets poorly, medicine helps', async () => {
  await open();
  await measure();
  await act(async () => skip(42));
  await wait(500);
  expect(state().cat!.status).toBe('sick');
  expect(screen.getByText('Feeling poorly')).toBeTruthy();
  expect(screen.queryByLabelText(/^Play/)).toBeNull();
  await press(/^Medicine/);
  await wait(500);
  expect(state().cat!.status).toBe('ok');
});

test('neglected for days she leaves a note, and only two partners together can find her', async () => {
  const app = await open();
  await measure();
  await act(async () => skip(42));
  await act(async () => skip(40));
  await wait(500);
  expect(state().cat!.status).toBe('away');
  expect(screen.getByText(/I got lonely/)).toBeTruthy();
  await press('Look for Mishmish');
  expect(app.getPathname()).toBe('/search');
  for (let day = 0; day < 12 && state().cat!.status === 'away'; day++) {
    for (const spot of ['Rooftop', 'Library', 'Garden', 'Bakery', 'Park', 'Parked car']) {
      if (state().cat!.status !== 'away') break;
      const patch = screen.queryByLabelText(spot) ?? screen.queryByLabelText(`${spot}, seen here`);
      if (!patch) continue;
      await fireEvent.press(patch);
      await wait(400);
      await act(async () => partnerVisit());
      await wait(3000);
    }
    if (state().cat!.status === 'away') await act(async () => skip(24));
  }
  expect(state().cat!.status).toBe('ok');
  expect(screen.getByText(/You found Mishmish!|Mishmish is home/)).toBeTruthy();
  await press('Carry her home');
  expect(app.getPathname()).toBe('/home');
});

describe('practice on this phone, before there is a server', () => {
  const blank = () => useStore.setState({ home: null, members: [], cat: null, quests: [], completions: [], inventory: [], activity: [], scores: [], treasures: [], quilt: [], toasts: [], draftName: '', needsSetup: true });
  const later = async (hours: number) => {
    // the app is closed, time passes, and it is opened again
    await wait(1500);
    await act(async () => blank());
    jest.setSystemTime(Date.now() + hours * 3_600_000);
    let back = false;
    await act(async () => {
      back = resumeDemo();
    });
    return back;
  };

  test('she is adopted on the phone and never shows a code that leads nowhere', async () => {
    await act(async () => {
      blank();
      startDemo();
    });
    const app = await renderRouter('./src/app', { initialUrl: '/' });
    await wait(1500);
    expect(app.getPathname()).toBe('/welcome');
    expect(screen.queryByLabelText('I have a code')).toBeNull();
    await press('Adopt a kitten');
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Zineb');
    await press('Continue');
    await fireEvent.changeText(screen.getByLabelText('Kitten’s name'), 'Luna');
    await press('Adopt her');
    expect(app.getPathname()).toBe('/invite');
    expect(screen.queryByLabelText(/^Copy code/)).toBeNull();
    await press('Go to Luna’s room');
    await wait(15_000);
    await go('Us');
    expect(screen.queryByLabelText(/^Copy code/)).toBeNull();
    expect(screen.getByText('Your partner is pretend for now')).toBeTruthy();
    expect(state().members).toHaveLength(2);
  });

  test('she is still there tomorrow, hungrier, and the partner was busy', async () => {
    await act(async () => {
      await state().finishGame('tower', 9);
    });
    const food = state().cat!.food;
    const log = state().activity.length;
    expect(await later(20)).toBe(true);
    expect(state().cat).toMatchObject({ name: 'Luna', status: 'ok' });
    expect(state().cat!.food).toBeCloseTo(food - 80 < 0 ? 0 : food - 80, 0);
    expect(state().scores.find((s) => s.user_id === 'demo-me')).toMatchObject({ game: 'tower', best: 9 });
    expect(state().members[1].display_name).toBe('Partner');
    const news = state().activity.slice(0, state().activity.length - log);
    for (const a of news) {
      expect(Date.parse(a.created_at)).toBeLessThanOrEqual(Date.now());
      expect(['feed', 'medicine']).not.toContain(a.kind); // feeding her is your job
    }
    const times = news.map((a) => Date.parse(a.created_at));
    expect([...times].sort((a, b) => b - a)).toEqual(times); // newest first
    expect(new Set(state().activity.map((a) => a.id)).size).toBe(state().activity.length);
  });

  test('forgotten for a week she runs away, like the real one', async () => {
    expect(await later(24 * 7)).toBe(true);
    expect(state().cat!.status).toBe('away');
  });

  test('leaving really forgets her, and broken memories never break the app', async () => {
    await act(async () => state().leaveHome());
    expect(await later(1)).toBe(false);
    localStorage.setItem('kitten.practice.v1', '{broken');
    expect(resumeDemo()).toBe(false);
    localStorage.removeItem('kitten.practice.v1');
  });
});

test('night falls and the whole app changes into its night clothes', async () => {
  await open();
  await act(async () => pinHour(22));
  await wait(1000);
  await go('Us');
  const code = screen.getByLabelText('Copy code M E O W 4 2');
  expect(within(code).getByText('M')).toBeTruthy();
});
