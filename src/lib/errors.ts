const MESSAGES: Record<string, string> = {
  no_fish: 'Not enough fish yet. Finish a quest to earn some.',
  too_tired: 'Too sleepy to play. A nap first, maybe?',
  cat_sick: 'She feels poorly. Medicine first, please.',
  cat_away: 'She went exploring. Search the neighborhood to bring her home.',
  not_sleepy: 'Not sleepy yet, full of energy!',
  not_sick: 'She isn’t sick.',
  invalid_code: 'No home found with that code. Check the letters and try again.',
  home_full: 'Two people already live in this home.',
  already_in_home: 'You already belong to a home.',
  member_active: 'That person was active in the last 30 minutes, so their place can not be taken.',
  member_not_found: 'That person is no longer in this home.',
  not_your_quest: 'Only the person this quest is for can sew it on.',
  already_done: 'This quest is already done.',
  not_done_today: 'This quest was not done today.',
  quest_not_found: 'This quest was deleted.',
  already_owned: 'You already own this.',
  not_owned: 'Buy this first.',
  bad_item: 'That item is not available.',
  bad_name: 'Names need 1 to 16 characters.',
  no_searches: 'No searches left today. Finish a quest to get another search.',
  cat_not_away: 'She’s already home!',
  not_member: 'You are not part of this home anymore.',
  not_authenticated: 'Your session expired. Please restart the app.',
  gift_opened: 'You already opened today’s present. There is a new one tomorrow.',
  wish_done: 'Today’s wish already came true.',
  bad_note: 'Notes can be up to 140 letters long.',
  server_asleep: 'Her online home has fallen asleep. Wake the project up in your Supabase dashboard, then try again.',
};

export const NO_CONNECTION = 'No connection. Check your internet and try again.';

export function friendlyError(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  for (const code of Object.keys(MESSAGES)) {
    if (raw === code || raw.includes(code)) return MESSAGES[code];
  }
  if (/network|fetch|timeout|timed out|offline|abort/i.test(raw)) return NO_CONNECTION;
  if (/could not find the (function|table)|PGRST20[25]|schema cache/i.test(raw)) {
    return 'Your Supabase project needs the newest database file. The README shows how to add it.';
  }
  if (/anonymous/i.test(raw) && /disabled|not enabled/i.test(raw)) {
    return 'Anonymous sign-ins are turned off in Supabase. Turn them on in Authentication > Sign In / Providers.';
  }
  return 'Something went wrong. Please try again.';
}

export class AppError extends Error {}
