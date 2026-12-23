import { hash } from './seed';
import { wishFor } from './wishes';

/** One friendly line per evening, never the same two evenings in a row. */
export function nudgeFor(day: string, name: string): { title: string; body: string } {
  const lines = [
    { title: `${name} made a wish`, body: `“${wishFor(day).text}”` },
    { title: `${name} found something`, body: 'There is a little present next to her paws.' },
    { title: 'Today’s pattern is ready', body: 'The same one for both of you. Who sews it faster?' },
    { title: 'One quest before bed?', body: `${name} is cheering for you, and counting the fish.` },
  ];
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  // go round the list, with a different start every round
  const round = Math.floor(n / lines.length);
  return lines[(n + (hash(`nudge:${round}`) % 2) * 2) % lines.length];
}
