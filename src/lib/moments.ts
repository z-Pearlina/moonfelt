import { create } from 'zustand';

import { WISH_FISH } from './game';
import { play } from './sound';
import { useStore } from './store';
import { dayIn } from './time';
import { now } from './clock';
import { type Moment, wishFor } from './wishes';

/** What happened today on this phone. Fulfils her wish of the day, wherever in the app it happens. */
const useMoments = create<{ day: string; count: Partial<Record<Moment, number>>; granted: number }>()(() => ({ day: '', count: {}, granted: 0 }));

const today = () => dayIn(useStore.getState().home?.timezone ?? 'UTC', new Date(now()));
let asking = false;

export function happened(what: Moment) {
  const day = today();
  const old = useMoments.getState();
  const count = old.day === day ? { ...old.count } : {};
  count[what] = (count[what] ?? 0) + 1;
  useMoments.setState({ day, count });
  const { cat, grantWish, toast } = useStore.getState();
  const wish = wishFor(day);
  if (!cat || cat.status === 'away' || cat.wish_day === day || wish.on !== what || count[what] < wish.times || asking) return;
  asking = true;
  grantWish()
    .then(() => {
      play('chime');
      toast(`Her wish came true! +${WISH_FISH} fish`, 'star');
      useMoments.setState((s) => ({ granted: s.granted + 1 }));
    })
    .catch(() => {})
    .finally(() => {
      asking = false;
    });
}

/** Goes up every time a wish comes true, so she can cheer about it. */
export const useGranted = () => useMoments((s) => s.granted);
export const timesToday = (what: Moment) => {
  const s = useMoments.getState();
  return s.day === today() ? (s.count[what] ?? 0) : 0;
};
