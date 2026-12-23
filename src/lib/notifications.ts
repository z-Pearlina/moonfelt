import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { english } from './bidi';
import { forecast } from './game';
import { nudgeFor } from './nudges';
import { getPrefs, setPrefs } from './prefs';
import { addDays, dayIn, deviceTimeZone } from './time';
import type { Cat } from './types';

const CHANNEL = 'cat';
/** Evenings planned ahead. Every visit plans them anew. */
const EVENINGS = [0, 1, 2, 3, 4, 5].map((n) => `evening-${n}`);
// `daily-quests` is the old nudge that said the same thing every evening: always taken down
const IDS = ['cat-hungry', 'cat-sick', 'cat-away', 'daily-quests', ...EVENINGS];

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Cat reminders',
    importance: AndroidImportance.DEFAULT,
    lightColor: '#E9874A',
  });
}

export async function notificationsAllowed(): Promise<boolean> {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL;
  } catch {
    return false;
  }
}

/** Asks once (or again when the user flips the switch on). */
export async function requestNotifications(): Promise<boolean> {
  try {
    await ensureChannel();
    setPrefs({ askedNotifications: true });
    if (await notificationsAllowed()) return true;
    const res = await Notifications.requestPermissionsAsync();
    return res.granted || res.ios?.status === IosAuthorizationStatus.PROVISIONAL;
  } catch {
    return false;
  }
}

async function at(id: string, title: string, body: string, when: number) {
  if (when < Date.now() + 60_000) {
    await Notifications.cancelScheduledNotificationAsync(id);
    return;
  }
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: english(title), body: english(body) },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(when), channelId: CHANNEL },
  });
}

export async function cancelAllCatNotifications() {
  try {
    await Promise.all(IDS.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  } catch {
    // nothing scheduled
  }
}

/** Plans this phone's reminders from where the cat's stats are heading. `done` = you already did something for her today. */
export async function scheduleCatNotifications(cat: Cat | null, done = false) {
  try {
    const prefs = getPrefs();
    if (!cat || !prefs.notifications || !(await notificationsAllowed())) {
      await cancelAllCatNotifications();
      return;
    }
    await ensureChannel();
    const f = forecast(cat, Date.now());
    const name = cat.name;
    if (f.hungryAt) await at('cat-hungry', `${name} is getting hungry`, 'A little fish would make a big difference.', f.hungryAt);
    else await Notifications.cancelScheduledNotificationAsync('cat-hungry');
    if (f.sickAt) await at('cat-sick', `${name} doesn’t feel so good`, `${name} has been hungry or lonely for a long time. Come say hi!`, f.sickAt);
    else await Notifications.cancelScheduledNotificationAsync('cat-sick');
    if (f.awayWarnAt) await at('cat-away', `${name} might run away soon!`, `${name} is sick. Some medicine will help, before it’s too late.`, f.awayWarnAt);
    else await Notifications.cancelScheduledNotificationAsync('cat-away');

    await Notifications.cancelScheduledNotificationAsync('daily-quests');
    const today = dayIn(deviceTimeZone());
    for (const [n, id] of EVENINGS.entries()) {
      if (!prefs.dailyReminder || (n === 0 && done)) {
        await Notifications.cancelScheduledNotificationAsync(id);
        continue;
      }
      const evening = new Date();
      evening.setDate(evening.getDate() + n);
      evening.setHours(20, 0, 0, 0);
      const { title, body } = nudgeFor(addDays(today, n), name);
      await at(id, title, body, evening.getTime());
    }
  } catch {
    // reminders are a nice-to-have; never break the app over them
  }
}
