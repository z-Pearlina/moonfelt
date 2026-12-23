/**
 * The app's clock. Phones always use the real time; the browser preview can travel in time to show
 * mornings, nights and what happens when nobody visits.
 */
let offset = 0;
let hour: number | null = null;
const listeners = new Set<() => void>();

export const now = () => Date.now() + offset;
export const nowIso = () => new Date(now()).toISOString();

export function travel(ms: number) {
  offset += ms;
  listeners.forEach((l) => l());
}

/** Runs `fn` as if it were `t`. Used to fill in what happened while the app was closed. */
export function asIfAt<T>(t: number, fn: () => T): T {
  const before = offset;
  offset = t - Date.now();
  try {
    return fn();
  } finally {
    offset = before;
  }
}

/** Preview only: pin the light in the room to an hour (null = follow the clock). */
export function pinHour(h: number | null) {
  hour = h;
  listeners.forEach((l) => l());
}

export const pinnedHour = () => hour;

/** Decimal hour used for light, sky and the clock on the wall. */
export function lightHour() {
  if (hour !== null) return hour;
  const d = new Date(now());
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

export function onTravel(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
