import type { SharedValue } from 'react-native-reanimated';

import type { Look } from '@/components/cat/CatView';
import { MOVE_MS } from '@/components/cat/director';
import type { Weather } from '@/lib/weather';
import { windowLine } from '@/lib/weather';

import type { ParticleKind } from './Particles';
import type { Crew, Script } from './scene';
import { SPOTS } from './stroll';
import type { useVisitor } from './Visitor';

/** What the little scenes may use. */
export type Set = {
  say: (text: string | null, ms?: number) => void;
  sound: (name: 'pop' | 'chime' | 'boop' | 'yarn' | 'mew' | 'tune') => void;
  /** particles at her head (or `low`, at her paws) */
  puff: (kind: ParticleKind, n?: number, low?: boolean) => void;
  visitor: ReturnType<typeof useVisitor>;
  look: SharedValue<Look>;
  weather: Weather;
  night: boolean;
  food: number;
  bulbs: boolean;
};

const ms = (m: keyof typeof MOVE_MS) => MOVE_MS[m] ?? 1000;
const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

type Act = { id: string; weight: (s: Set) => number; play: (s: Set) => Script };

/** Things she does on her own while you watch. Nothing here needs you, and any touch interrupts it. */
export const LIFE: readonly Act[] = [
  { id: 'yawn', weight: (s) => (s.night ? 3 : 1), play: (s) => async (c) => { s.sound('mew'); await c.act('yawn', ms('yawn')); } },
  { id: 'stretch', weight: () => 1, play: () => async (c) => { await c.act('wake', ms('wake')); } },
  { id: 'wash', weight: () => 3, play: (s) => async (c) => { await c.act('wash', ms('wash')); if (Math.random() < 0.3) s.say(any(['All clean!', 'I taste like wool.', 'Behind the ears, too.']), 2200); } },
  { id: 'knead', weight: () => 2, play: (s) => async (c) => { await c.act('knead', ms('knead')); if (Math.random() < 0.4) s.say(any(['Making biscuits.', 'Knead, knead, knead.']), 2000); } },
  { id: 'sneeze', weight: () => 1, play: (s) => async (c) => { await c.act('sneeze', 740); s.puff('fluff', 5); s.sound('boop'); await c.wait(ms('sneeze') - 740); s.say(any(['Achoo! Sorry.', 'Bless me!']), 1900); } },
  { id: 'pat', weight: () => 1, play: () => async (c) => { await c.act('pat', ms('pat')); } },
  { id: 'loaf', weight: () => 2, play: () => async (c) => { await c.act('loaf', 9000 + Math.random() * 7000); await c.act('wake', 1100); } },
  { id: 'tail', weight: () => 1, play: (s) => async (c) => { s.say('Who’s behind me?!', 1300); await c.act('watch', 700); await c.act('twirl', ms('twirl')); await c.act('twirl', ms('twirl')); await c.act('dizzy', ms('dizzy')); } },
  {
    id: 'window',
    weight: () => 3,
    play: (s) => async (c) => {
      await c.go(SPOTS.window);
      s.look.value = { on: 2, x: 118, y: 210 };
      await c.act('idle', 1100);
      s.say(windowLine(s.weather, s.night, Math.floor(Math.random() * 8)), 3400);
      await c.wait(4600);
      s.look.value = { on: 0, x: 0, y: 0 };
      await c.go(SPOTS.rug);
    },
  },
  {
    id: 'close',
    weight: () => 2,
    play: (s) => async (c) => {
      // she comes right up to the glass to see who is in there
      await c.go(SPOTS.close);
      await c.act('idle', 700);
      s.say(any(['Hello in there!', 'Is that you? You look warm.', '*sniff sniff*', 'I can see your nose!']), 2600);
      await c.act('pat', ms('pat'));
      await c.act('idle', 1700);
      if (Math.random() < 0.4) { await c.act('sneeze', 740); s.puff('fluff', 5); await c.wait(ms('sneeze') - 740); }
      await c.go(SPOTS.rug);
    },
  },
  {
    id: 'basket',
    weight: () => 1,
    play: (s) => async (c) => {
      await c.go(SPOTS.basket);
      s.look.value = { on: 2, x: 30, y: 520 };
      await c.act('watch', 1500);
      s.sound('yarn');
      await c.act('jump', 640);
      await c.act('yum', 900);
      s.look.value = { on: 0, x: 0, y: 0 };
      s.say(any(['That yarn looked at me.', 'I showed it.']), 2000);
      await c.go(SPOTS.rug);
    },
  },
  {
    id: 'bowl',
    weight: (s) => (s.food < 45 ? 4 : 0),
    play: (s) => async (c) => {
      await c.go(SPOTS.bowl);
      s.look.value = { on: 2, x: 58, y: 630 };
      await c.act('idle', 1200);
      s.look.value = { on: 0, x: 0, y: 0 };
      s.sound('mew');
      s.say(any(['I can see the bottom of the bowl.', 'Is this… it?', 'Just checking. Still not full.']), 2800);
      await c.act('meow', ms('meow'));
      await c.act('idle', 1500);
      await c.go(SPOTS.rug);
    },
  },
  {
    id: 'visitor',
    weight: () => 3,
    play: (s) => async (c) => {
      const { visitor: v } = s;
      try {
        v.enter();
        v.flyTo(250, 300, 1900);
        await c.act('idle', 1900);
        v.flyTo(96, 330, 1700);
        await c.wait(1700);
        v.flyTo(268, 420, 1700);
        await c.act('watch', 1500);
        await c.act('jump', 620);
        await c.act('idle', 200);
        // …and it lands on her nose
        v.flyTo(176, 446, 1300);
        await c.wait(1350);
        v.rest();
        s.say('…don’t move.', 1700);
        await c.wait(1900);
        await c.act('sneeze', 740);
        s.puff('fluff', 5);
        v.flyTo(118, 214, 1500);
        await c.wait(ms('sneeze') - 740);
        await c.act('idle', 700);
      } finally {
        v.leave();
      }
      s.say(any(['Come back soon!', 'It tickled!']), 2000);
    },
  },
  {
    id: 'dance',
    weight: (s) => (s.bulbs ? 3 : 1),
    play: (s) => async (c) => {
      s.sound('tune');
      await c.act('dance');
      for (let i = 0; i < 4; i++) {
        s.puff('note', 1);
        await c.wait(1000);
      }
    },
  },
];

/** Picks what she does next, never the same thing twice in a row. */
export function nextAct(s: Set, last: string): Act {
  const list = LIFE.filter((a) => a.id !== last);
  const w = list.map((a) => a.weight(s));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) {
    r -= w[i];
    if (r <= 0) return list[i];
  }
  return list[0];
}

/** Tricks from the toy box. */
export function trickScript(id: string, s: Set): Script {
  const big = (n = 6) => {
    s.puff('star', n);
    s.sound('chime');
  };
  const scripts: Record<string, Script> = {
    wave: async (c) => { s.say('Hi! Hi! Hiii!', 2000); await c.act('wave', ms('wave')); },
    twirl: async (c) => { await c.act('crouch', 180); await c.act('twirl', ms('twirl')); big(4); await c.act('yum', 900); },
    sing: async (c) => { s.sound('tune'); await c.act('sing'); for (let i = 0; i < 4; i++) { s.puff('note', 1); await c.wait(850); } s.say('Thank you, thank you.', 1900); await c.act('yum', 900); },
    dance: async (c) => { s.sound('tune'); await c.act('dance'); for (let i = 0; i < 4; i++) { s.puff('note', 1); await c.wait(1000); } big(4); await c.act('hooray', 1200); },
    roll: async (c) => { await c.act('crouch', 180); await c.act('tickle', 2300); s.puff('heart', 3); await c.act('giggle', 900); },
    flip: async (c) => { await c.act('watch', 500); await c.act('crouch', 260); await c.act('flip', 900); big(7); await c.act('hooray', 1300); },
    encore: async (c) => show(c, s, big),
  };
  return scripts[id] ?? scripts.wave;
}

async function show(c: Crew, s: Set, big: (n?: number) => void) {
  s.say('Ladies and gentlecats…', 1700);
  await c.act('wave', 1700);
  s.sound('tune');
  await c.act('dance', 2400);
  await c.act('twirl', ms('twirl'));
  await c.act('crouch', 220);
  await c.act('flip', 900);
  big(9);
  await c.act('hooray', 1500);
  s.puff('heart', 5);
  s.say('…me!', 1800);
  await c.act('yum', 1000);
}
