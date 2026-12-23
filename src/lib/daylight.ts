import { useEffect, useMemo, useState } from 'react';

import { type Light, lightAt } from '@/components/room/lighting';

import { lightHour, now, onTravel } from './clock';

/** The light right now, refreshed every half minute (and at once when the preview travels in time). */
export function useDaylight(asleep = false): { light: Light; hour: number } {
  const [hour, setHour] = useState(lightHour);
  useEffect(() => {
    const tick = () => setHour(lightHour());
    const id = setInterval(tick, 30_000);
    const off = onTravel(tick);
    return () => {
      clearInterval(id);
      off();
    };
  }, []);
  const light = useMemo(() => lightAt(hour, asleep, new Date(now())), [hour, asleep]);
  return { light, hour };
}
