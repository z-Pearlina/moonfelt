import type { ArtName } from '@/art';

import type { Scarf, Treasure } from './types';

export type TreasureInfo = { id: number; art: ArtName; name: string; line: string };

/** Things she drags home. Same order as in the database: four sets of six. */
export const TREASURES: readonly TreasureInfo[] = [
  { id: 1, art: 't_acorn', name: 'Acorn', line: 'I buried it. Then I forgot where. Then I found it! Best day.' },
  { id: 2, art: 't_ladybird', name: 'Ladybird', line: 'She walked on my nose. We are friends now.' },
  { id: 3, art: 't_mushroom', name: 'Smiling mushroom', line: 'It smiled first.' },
  { id: 4, art: 't_clover', name: 'Four-leaf clover', line: 'For luck. I licked it, so it’s extra lucky.' },
  { id: 5, art: 't_snail', name: 'Snail', line: 'We had a race. It was very close.' },
  { id: 6, art: 't_leaf', name: 'Autumn leaf', line: 'It fell off a tree. I tried to put it back.' },
  { id: 7, art: 't_thimble', name: 'Thimble', line: 'A tiny hat! Or a tiny bath. You choose.' },
  { id: 8, art: 't_bow', name: 'Ribbon bow', line: 'I wore it for one whole minute. Very fancy.' },
  { id: 9, art: 't_heartbutton', name: 'Heart button', line: 'It fell off a coat. The coat looked sad.' },
  { id: 10, art: 't_scissors', name: 'Golden scissors', line: 'I carried them with the points down. Very safe.' },
  { id: 11, art: 't_pompom', name: 'Pompom', line: 'I hunted it for an hour. It never even ran.' },
  { id: 12, art: 't_safetypin', name: 'Beaded pin', line: 'Three beads: you, me and your partner.' },
  { id: 13, art: 't_shell', name: 'Seashell', line: 'If you listen closely, it says “fish”.' },
  { id: 14, art: 't_starfish', name: 'Starfish', line: 'A star that fell in the water and liked it.' },
  { id: 15, art: 't_boat', name: 'Paper boat', line: 'Captain Whiskers, reporting for duty.' },
  { id: 16, art: 't_whale', name: 'Tiny whale', line: 'The biggest fish in the world, in a handy size.' },
  { id: 17, art: 't_pearl', name: 'Pearl', line: 'The shell opened when I said please.' },
  { id: 18, art: 't_anchor', name: 'Anchor', line: 'So that naps don’t float away.' },
  { id: 19, art: 't_planet', name: 'Planet with a ring', line: 'Somebody up there is getting married.' },
  { id: 20, art: 't_comet', name: 'Comet', line: 'I made a wish. It was about fish.' },
  { id: 21, art: 't_lantern', name: 'Little lantern', line: 'I’m not scared of the dark. It’s for you.' },
  { id: 22, art: 't_owl', name: 'Owl', line: 'She asked “who?” all night. I said “me!”' },
  { id: 23, art: 't_feather', name: 'Blue feather', line: 'A bird dropped it. I promise I only watched.' },
  { id: 24, art: 't_dream', name: 'Sleepy dream', line: 'It got tangled in my fur this morning.' },
];

export const SETS: readonly { name: string; scarf: Scarf; color: string }[] = [
  { name: 'From the garden', scarf: 'honey', color: '#93AC87' },
  { name: 'From the sewing box', scarf: 'cherry', color: '#E8776B' },
  { name: 'From the sea', scarf: 'lagoon', color: '#7FA5BD' },
  { name: 'From the night', scarf: 'midnight', color: '#A996C8' },
];

export const setOf = (id: number) => Math.floor((id - 1) / 6);
export const treasureOf = (id: number) => TREASURES[id - 1];
export const countIn = (found: readonly Treasure[], set: number) => found.filter((t) => setOf(t.treasure) === set).length;
