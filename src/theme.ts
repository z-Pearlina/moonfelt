import { createContext, useContext } from 'react';

/**
 * This app is sewn, not drawn: every surface is felt or linen, every line is thread.
 * There are two skins. The night one comes on by itself after sunset, like the lamp in the room.
 */
export type Skin = {
  night: boolean;
  /** linen behind everything */
  linen: string;
  /** felt patches */
  felt: string;
  feltAlt: string;
  feltEdge: string;
  ink: string;
  ink2: string;
  ink3: string;
  /** default stitching */
  thread: string;
  hole: string;
  bar: string;
  barEdge: string;
};

export const DAY: Skin = {
  night: false,
  linen: '#F2E2CB',
  felt: '#FCF3E7',
  feltAlt: '#F8E5D1',
  feltEdge: '#DDC2A2',
  ink: '#4A2E20',
  ink2: '#7C543C',
  ink3: '#A47C62',
  thread: '#E26D5C',
  hole: 'rgba(120,78,52,0.28)',
  bar: '#FBEFDF',
  barEdge: '#DCC09F',
};

export const NIGHT: Skin = {
  night: true,
  linen: '#3A2F47',
  felt: '#51425F',
  feltAlt: '#5D4D6B',
  feltEdge: '#2C2238',
  ink: '#FCEFDD',
  ink2: '#D8C5CF',
  ink3: '#A696B0',
  thread: '#F5AE7C',
  hole: 'rgba(255,236,214,0.22)',
  bar: '#4A3B58',
  barEdge: '#2A2036',
};

export const SkinContext = createContext<Skin>(DAY);
export const useSkin = () => useContext(SkinContext);

/** Wool colours that stay the same day and night. */
export const wool = {
  orange: '#E9874A',
  orangeDeep: '#B9551F',
  coral: '#E8776B',
  coralDeep: '#B8443A',
  pink: '#EFA39C',
  sage: '#93AC87',
  sageDeep: '#5F7F57',
  blue: '#7FA5BD',
  blueDeep: '#47718C',
  butter: '#F2C364',
  butterDeep: '#8D5F14',
  lavender: '#A996C8',
  cream: '#FBEFDF',
  wood: '#D9B07C',
  white: '#FFFBF4',
} as const;

/** One colour per partner: buttons, names and stitches use it everywhere. */
export const MEMBER_WOOL = [
  { base: wool.orange, deep: wool.orangeDeep },
  { base: wool.blue, deep: wool.blueDeep },
] as const;

export const fonts = {
  display: 'PP-Display',
  body: 'PP-Body',
  bold: 'PP-Bold',
  hand: 'PP-Hand',
} as const;

export const fontFiles = {
  [fonts.display]: require('@/assets/fonts/DynaPuff-SemiBold.ttf'),
  [fonts.body]: require('@/assets/fonts/Baloo2-SemiBold.ttf'),
  [fonts.bold]: require('@/assets/fonts/Baloo2-Bold.ttf'),
  [fonts.hand]: require('@/assets/fonts/Mali-Bold.ttf'),
};

/** Mix two hex colours (0 = a, 1 = b). */
export function mixHex(a: string, b: string, t: number) {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(n(a, i) * (1 - t) + n(b, i) * t).toString(16).padStart(2, '0')).join('')}`;
}
