import { router } from 'expo-router';

/** Opens the home screen and drops the onboarding screens from the back stack. */
export function enterHome() {
  try {
    if (router.canDismiss()) router.dismissAll();
  } catch {
    // nothing to dismiss
  }
  router.replace('/home');
}
