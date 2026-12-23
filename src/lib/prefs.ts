import 'expo-sqlite/localStorage/install';
import { Platform } from 'react-native';
import { create } from 'zustand';

const KEY = 'kitten.prefs.v1';

export type Prefs = {
  notifications: boolean;
  dailyReminder: boolean;
  askedNotifications: boolean;
  sound: boolean;
  /** tiny taps in games and big moments; never while you stroke her */
  buzz: boolean;
  /** hide the phone's own buttons, so her room fills the screen (Android) */
  fullscreen: boolean;
  /** how many first-day hints she has given */
  tip: number;
  /** the partner's note that was opened last */
  readNote: string;
  /** thread puzzles solved, beyond the daily one */
  puzzles: number;
  /** when you were last in her room (ms) */
  visited: number;
};

const DEFAULTS: Prefs = {
  notifications: true,
  dailyReminder: true,
  askedNotifications: false,
  sound: true,
  buzz: Platform.OS === 'ios',
  fullscreen: true,
  tip: 0,
  readNote: '',
  puzzles: 0,
  visited: 0,
};

function read(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

/** This phone's own settings, kept on the phone. */
export const usePrefs = create<Prefs>()(() => read());
export const getPrefs = (): Prefs => usePrefs.getState();

export function setPrefs(patch: Partial<Prefs>): Prefs {
  usePrefs.setState(patch);
  const next = getPrefs();
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: keep the choice for this session
  }
  return next;
}
