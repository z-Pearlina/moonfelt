import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** False until the .env file (or EAS env) has the Supabase URL and key. */
export const isConfigured = /^https?:\/\//.test(url) && key.length > 20;

/** On a bad line a request can hang for minutes. This one gives up after a while, so the app can say so. */
const patientFetch: typeof fetch = async (input, init) => {
  const stop = new AbortController();
  const giveUp = setTimeout(() => stop.abort(), 12_000);
  init?.signal?.addEventListener('abort', () => stop.abort());
  try {
    const res = await fetch(input, { ...init, signal: stop.signal });
    // free projects fall asleep after a quiet week. That is a pause, not a reason to forget who you are
    if (res.status >= 530) throw new TypeError('server_asleep');
    return res;
  } finally {
    clearTimeout(giveUp);
  }
};

export const supabase = createClient(isConfigured ? url : 'https://not-configured.supabase.co', isConfigured ? key : 'not-configured', {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: { fetch: patientFetch },
});

AppState.addEventListener('change', (state) => {
  if (!isConfigured) return;
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
