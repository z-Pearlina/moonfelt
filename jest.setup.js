/* global jest */
// Test doubles for native modules, so the real screens can run in Node.
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// The GPU canvas becomes a plain view that remembers what it was asked to draw.
jest.mock('@/components/gl/ShaderView', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { ShaderView: ({ def, layers, width, height }) => React.createElement(View, { testID: `gl-${def.id}`, layers, def, style: { width, height } }) };
});
jest.mock('@/components/gl/images', () => ({ preloadTextures: async () => undefined, useTextures: () => null }));

jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { Image: (props) => React.createElement(View, { style: props.style, testID: props.testID }) };
});
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null], isLoaded: () => true, loadAsync: async () => undefined }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: async () => true, hideAsync: async () => true, hide: () => undefined }));

jest.mock('expo-audio', () => {
  const player = () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => undefined), volume: 1, loop: false });
  return { createAudioPlayer: jest.fn(player), setAudioModeAsync: jest.fn(async () => undefined) };
});

jest.mock('expo-sqlite/localStorage/install', () => {
  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  return {};
});

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  AndroidImportance: { DEFAULT: 3 },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  performAndroidHapticsAsync: jest.fn(async () => undefined),
  AndroidHaptics: { Clock_Tick: 'clock-tick', Virtual_Key: 'virtual-key', Confirm: 'confirm', Reject: 'reject' },
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

jest.mock('expo-navigation-bar', () => ({ NavigationBar: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-localization', () => ({ getCalendars: () => [{ timeZone: 'Africa/Algiers' }], getLocales: () => [{ languageTag: 'en-US' }] }));

// No server in tests: every call answers "nothing".
jest.mock('@/lib/supabase', () => {
  const chain = () => {
    const q = {};
    ['select', 'eq', 'order', 'gte', 'limit', 'insert', 'delete', 'in', 'single', 'maybeSingle'].forEach((m) => {
      q[m] = () => q;
    });
    q.then = (resolve) => resolve({ data: null, error: null });
    return q;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    isConfigured: true,
    supabase: {
      auth: { getSession: async () => ({ data: { session: null } }), signInAnonymously: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
      from: () => chain(),
      rpc: jest.fn(async () => ({ data: null, error: null })),
      channel: () => channel,
      removeChannel: async () => undefined,
    },
  };
});
