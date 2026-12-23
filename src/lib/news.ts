import { english } from './bidi';
import { TheirName, theirName } from './people';
import type { Activity, Member } from './types';

/** What she tells you first: the best things your partner did since you were last here (at most two). */
export function newsLines(activity: readonly Activity[], members: readonly Member[], userId: string | null, since: number): string[] {
  const out: { rank: number; line: string }[] = [];
  const told = new Set<string>();
  for (const a of activity) {
    if (Date.parse(a.created_at) <= since) break; // newest first
    if (!a.user_id || a.user_id === userId || told.has(a.kind)) continue;
    const member = members.find((m) => m.user_id === a.user_id);
    if (!member) continue;
    const who = TheirName(member.display_name);
    const them = theirName(member.display_name);
    const n = Number(a.detail.score ?? 0);
    const game = String(a.detail.game ?? '');
    const line =
      a.kind === 'game'
        ? game === 'tower' ? `I climbed ${n} cushions with ${them}!` : game === 'snacks' ? `${who} and I caught ${n} snacks!` : game === 'peek' ? `${who} found me ${n} times!` : `${who} sewed today’s pattern already!`
        : a.kind === 'treasure' ? `I found a treasure for ${them}!`
        : a.kind === 'quest' ? `${who} finished “${String(a.detail.title ?? 'a quest')}”!`
        : a.kind === 'feed' ? `${who} brought me fish earlier.`
        : a.kind === 'play' ? `${who} threw the yarn for me!`
        : a.kind === 'pet' ? `${who} came by for a cuddle.`
        : null;
    if (!line) continue;
    told.add(a.kind);
    out.push({ rank: ['game', 'treasure', 'quest', 'play', 'feed', 'pet'].indexOf(a.kind), line: english(line) });
  }
  return out.sort((x, y) => x.rank - y.rank).slice(0, 2).map((x) => x.line);
}
