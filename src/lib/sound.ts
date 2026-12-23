import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

import { getPrefs } from './prefs';

const SOURCES = {
  pop: require('@/assets/sound/pop.mp3'),
  munch: require('@/assets/sound/munch.mp3'),
  chime: require('@/assets/sound/chime.mp3'),
  coin: require('@/assets/sound/coin.mp3'),
  boop: require('@/assets/sound/boop.mp3'),
  yarn: require('@/assets/sound/yarn.mp3'),
  sew: require('@/assets/sound/sew.mp3'),
  purr: require('@/assets/sound/purr.mp3'),
  mew: require('@/assets/sound/mew.mp3'),
  tune: require('@/assets/sound/tune.mp3'),
  thud: require('@/assets/sound/thud.mp3'),
  swish: require('@/assets/sound/swish.mp3'),
  win: require('@/assets/sound/win.mp3'),
  lose: require('@/assets/sound/lose.mp3'),
  nom: require('@/assets/sound/nom.mp3'),
  tick: require('@/assets/sound/tick.mp3'),
  n0: require('@/assets/sound/n0.mp3'),
  n1: require('@/assets/sound/n1.mp3'),
  n2: require('@/assets/sound/n2.mp3'),
  n3: require('@/assets/sound/n3.mp3'),
  n4: require('@/assets/sound/n4.mp3'),
  n5: require('@/assets/sound/n5.mp3'),
  n6: require('@/assets/sound/n6.mp3'),
  n7: require('@/assets/sound/n7.mp3'),
} as const;

export type SoundName = keyof typeof SOURCES;
const LEVEL: Record<SoundName, number> = { pop: 0.35, munch: 0.6, chime: 0.5, coin: 0.45, boop: 0.5, yarn: 0.5, sew: 0.5, purr: 0.7, mew: 0.4, tune: 0.45, thud: 0.6, swish: 0.4, win: 0.55, lose: 0.4, nom: 0.55, tick: 0.35, n0: 0.45, n1: 0.45, n2: 0.45, n3: 0.45, n4: 0.45, n5: 0.45, n6: 0.45, n7: 0.45 };

const players: Partial<Record<SoundName, AudioPlayer>> = {};
let modeSet = false;

function player(name: SoundName) {
  if (!modeSet) {
    modeSet = true;
    // never interrupts music and stays quiet when the phone is on silent
    void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }
  const p = (players[name] ??= createAudioPlayer(SOURCES[name]));
  p.volume = LEVEL[name];
  return p;
}

export function play(name: SoundName) {
  if (!getPrefs().sound) return;
  try {
    const p = player(name);
    void Promise.resolve(p.seekTo(0)).catch(() => {});
    p.play();
  } catch {
    // no audio on this device: the app is just as cute in silence
  }
}

/** A little scale: every good move in a row sounds one note higher. */
export const note = (i: number) => play(`n${Math.min(7, Math.max(0, i))}` as SoundName);

/** Purring loops for as long as she's being stroked. */
export function purr(on: boolean) {
  if (on && !getPrefs().sound) return;
  try {
    const p = player('purr');
    p.loop = true;
    if (on) p.play();
    else p.pause();
  } catch {
    // see above
  }
}
