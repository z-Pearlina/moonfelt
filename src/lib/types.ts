export type Scarf = 'sunset' | 'ocean' | 'berry' | 'mint' | 'lavender' | 'honey' | 'cherry' | 'lagoon' | 'midnight';
export type RoomTheme = 'peach' | 'mint' | 'lavender' | 'sky';
export type CatStatus = 'ok' | 'sick' | 'away';

export type Home = {
  id: string;
  code: string;
  timezone: string;
  created_by: string | null;
  created_at: string;
};

export type Member = {
  home_id: string;
  user_id: string;
  display_name: string;
  search_tokens: number;
  tokens_day: string | null;
  searches: number;
  last_seen: string;
  joined_at: string;
  /** day the last present was unwrapped */
  gift_day?: string | null;
  /** the note they left for the other partner */
  note?: string | null;
  note_at?: string | null;
};

export type Cat = {
  home_id: string;
  name: string;
  scarf: Scarf;
  room: RoomTheme;
  food: number;
  joy: number;
  energy: number;
  asleep: boolean;
  stats_at: string;
  fish: number;
  xp: number;
  status: CatStatus;
  neglect_since: string | null;
  sick_since: string | null;
  away_since: string | null;
  spotted_by: string | null;
  found_at: string | null;
  last_pet_at: string | null;
  streak: number;
  streak_day: string | null;
  bonus_day: string | null;
  /** day the last wish came true */
  wish_day?: string | null;
  created_at: string;
};

export type Quest = {
  id: string;
  home_id: string;
  owner_id: string;
  title: string;
  reward: 2 | 4 | 6;
  repeat: 'once' | 'daily';
  created_by: string;
  created_at: string;
};

export type Completion = {
  quest_id: string;
  home_id: string;
  user_id: string;
  day: string;
  reward: number;
  completed_at: string;
};

export type Activity = {
  id: number;
  home_id: string;
  user_id: string | null;
  kind: string;
  detail: Record<string, unknown>;
  created_at: string;
};

export type HomePreview = {
  cat_name: string;
  scarf: Scarf;
  full: boolean;
  members: { user_id: string; display_name: string; can_reclaim: boolean }[];
};

export type CatAction = 'feed' | 'play' | 'pet' | 'sleep' | 'wake' | 'medicine';

export type SearchResult = {
  result: 'miss' | 'spotted' | 'found';
  hint: 'high' | 'green' | 'shop' | 'street' | null;
  tokens: number;
};

export type GameId = 'tower' | 'snacks' | 'peek' | 'stitch';

/** Best result of one partner in one game. For `stitch` it is seconds, so lower is better. */
export type Score = {
  home_id: string;
  user_id: string;
  game: GameId;
  best: number;
  best_at: string;
  day: string;
  day_score: number;
  record_day: string | null;
  plays: number;
};

export type Treasure = { home_id: string; treasure: number; found_by: string | null; found_at: string };

export type GameResult = { fish: number; record: boolean; first: boolean; best: number };
export type GiftResult = { treasure: number | null; fish: number; item: string | null };
