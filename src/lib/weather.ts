import { hash, random } from './seed';

export type Weather = 'clear' | 'cloudy' | 'rain' | 'snow' | 'breeze';

/** The weather outside her window: made up, but the same for both partners and right for the season. */
export function weatherFor(day: string, south = false): Weather {
  const month = Number(day.slice(5, 7));
  const m = south ? ((month + 5) % 12) + 1 : month;
  const r = random(hash(`sky:${day}`))();
  if (m === 12 || m <= 2) return r < 0.3 ? 'snow' : r < 0.5 ? 'rain' : r < 0.68 ? 'cloudy' : 'clear';
  if (m <= 5) return r < 0.24 ? 'rain' : r < 0.42 ? 'breeze' : r < 0.55 ? 'cloudy' : 'clear';
  if (m <= 8) return r < 0.06 ? 'rain' : r < 0.16 ? 'cloudy' : r < 0.3 ? 'breeze' : 'clear';
  return r < 0.3 ? 'rain' : r < 0.58 ? 'breeze' : r < 0.72 ? 'cloudy' : 'clear';
}

/** What she says when she sits under the window. */
export function windowLine(w: Weather, night: boolean, seed: number): string {
  const lines: Record<Weather, string[]> = {
    clear: night ? ['So many stars. I counted two.', 'The moon looks like my forehead!'] : ['The sun came just for us.', 'I can see the little house from here!'],
    cloudy: night ? ['The moon is under the blanket.', 'Shh, the clouds are asleep.'] : ['That cloud looks like a fish.', 'Soft sky today.'],
    rain: ['Plip, plop. I’m staying in with you.', 'The sky is having a bath.'],
    snow: ['Snow! Tiny cold pompoms!', 'Everything outside is made of wool now.'],
    breeze: ['The wind is telling the leaves a secret.', 'Hold on to your whiskers!'],
  };
  return lines[w][seed % lines[w].length];
}
