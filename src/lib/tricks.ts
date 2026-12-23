import type { ArtName } from '@/art';

export type TrickId = 'wave' | 'five' | 'twirl' | 'sing' | 'dance' | 'roll' | 'flip' | 'encore';

/** She learns a new trick every level. */
export const TRICKS: readonly { id: TrickId; name: string; level: number; art: ArtName }[] = [
  { id: 'wave', name: 'Wave', level: 1, art: 'heart' },
  { id: 'five', name: 'High five', level: 1, art: 'paw' },
  { id: 'twirl', name: 'Twirl', level: 2, art: 'btn_sage' },
  { id: 'sing', name: 'Sing', level: 3, art: 'mnote0' },
  { id: 'dance', name: 'Dance', level: 4, art: 'mnote1' },
  { id: 'roll', name: 'Roll over', level: 5, art: 'yball' },
  { id: 'flip', name: 'Backflip', level: 6, art: 'star' },
  { id: 'encore', name: 'The big show', level: 8, art: 'rosette' },
];

export const trickAt = (level: number) => TRICKS.find((t) => t.level === level && t.level > 1);
