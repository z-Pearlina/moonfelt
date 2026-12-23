import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { getPrefs } from './prefs';

type Kind = 'tap' | 'land' | 'win' | 'oops';

const A = Haptics.AndroidHaptics;
const ANDROID = { tap: A.Clock_Tick, land: A.Virtual_Key, win: A.Confirm, oops: A.Reject } as const;

/**
 * One tiny tick for things that click, land or succeed. Stroking the kitten never buzzes, and nothing
 * does unless "Vibration" is on. Android uses the phone's own soft effects instead of the motor.
 */
export function buzz(kind: Kind = 'tap') {
  if (!getPrefs().buzz) return;
  const quiet = () => {};
  if (Platform.OS === 'android') void Haptics.performAndroidHapticsAsync(ANDROID[kind]).catch(quiet);
  else if (kind === 'win') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(quiet);
  else if (kind === 'oops') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(quiet);
  else void Haptics.impactAsync(kind === 'land' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(quiet);
}
