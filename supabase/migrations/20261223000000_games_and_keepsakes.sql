-- =============================================================================
-- Mini-games, the daily gift, treasures, wishes and notes
--
-- Run this once, after 20261127000000_home_cat_and_quests.sql. It only adds
-- things: cats, quests and fish stay exactly as they are.
-- =============================================================================

alter table public.home_members
  add column gift_day date,
  add column note     text check (note is null or char_length(note) between 1 and 140),
  add column note_at  timestamptz;

-- the cat has one wish a day; whoever makes it come true sets the day
alter table public.cats add column wish_day date;

-- one row per partner and game. For 'stitch' the score is seconds, so lower is better.
create table public.game_scores (
  home_id     uuid not null references public.homes (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  game        text not null check (game in ('tower', 'snacks', 'peek', 'stitch')),
  best        int  not null check (best >= 0),
  best_at     timestamptz not null default now(),
  day         date not null,
  day_score   int  not null check (day_score >= 0),
  record_day  date,
  plays       int  not null default 1,
  primary key (home_id, user_id, game)
);

-- little things the cat found, numbered 1 to 24 (four sets of six); see src/lib/treasures.ts
create table public.treasures (
  home_id   uuid not null references public.homes (id) on delete cascade,
  treasure  int  not null check (treasure between 1 and 24),
  found_by  uuid,
  found_at  timestamptz not null default now(),
  primary key (home_id, treasure)
);

-- -----------------------------------------------------------------------------
-- Functions
-- -----------------------------------------------------------------------------

-- A finished round. The first round of each game every day brings fish, and so does the
-- first new record of the day. Playing makes her happy, but games never wear her out.
create or replace function public.finish_game(p_home uuid, p_game text, p_score int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid       uuid := (select auth.uid());
  c         public.cats;
  g         public.game_scores;
  d         date;
  is_new    boolean;
  is_first  boolean;
  is_record boolean := false;
  is_bonus  boolean := false;
  v_fish    int := 0;
begin
  perform private.assert_member(p_home);
  if p_game is null or p_game not in ('tower', 'snacks', 'peek', 'stitch') then raise exception 'bad_game'; end if;
  if p_score is null or p_score < 0 or p_score > 100000 then raise exception 'bad_score'; end if;

  c := private.refresh(p_home, now());
  if c.status = 'away' then raise exception 'cat_away'; end if;
  if c.status = 'sick' then raise exception 'cat_sick'; end if;
  d := private.today(p_home, now());

  select * into g from public.game_scores
    where home_id = p_home and user_id = uid and game = p_game for update;
  is_new := not found;
  is_first := is_new or g.day <> d;

  if is_new then
    insert into public.game_scores (home_id, user_id, game, best, day, day_score)
      values (p_home, uid, p_game, p_score, d, p_score);
  else
    is_record := case when p_game = 'stitch' then p_score < g.best else p_score > g.best end;
    is_bonus := is_record and g.record_day is distinct from d;
    update public.game_scores set
      best = case when is_record then p_score else g.best end,
      best_at = case when is_record then now() else g.best_at end,
      day = d,
      day_score = case
        when is_first then p_score
        when p_game = 'stitch' then least(g.day_score, p_score)
        else greatest(g.day_score, p_score) end,
      record_day = case when is_record then d else g.record_day end,
      plays = g.plays + 1
      where home_id = p_home and user_id = uid and game = p_game;
  end if;

  if is_first then v_fish := case when p_game = 'stitch' then 5 else 3 end; end if;
  if is_bonus then v_fish := v_fish + 2; end if;

  if not c.asleep then
    c.joy := least(100, c.joy + 6);
    c.energy := greatest(least(c.energy, 15), c.energy - 3);
  end if;
  c.fish := c.fish + v_fish;
  c.xp := c.xp + (case when is_first then 3 else 0 end) + (case when is_bonus then 2 else 0 end);
  if c.food > 0 and c.joy > 0 then c.neglect_since := null; end if;
  perform private.save(c);

  if is_first or is_bonus then
    perform private.log(p_home, uid, 'game', jsonb_build_object('game', p_game, 'score', p_score, 'record', is_record));
  end if;
  return jsonb_build_object(
    'fish', v_fish, 'record', is_record, 'first', is_first,
    'best', case when is_new or is_record then p_score else g.best end
  );
end;
$$;

-- Each partner may unwrap one present a day. A complete set of six comes with a scarf
-- that can't be bought. Once all 24 are found, the present holds fish.
create or replace function public.open_gift(p_home uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := (select auth.uid());
  c      public.cats;
  m      public.home_members;
  d      date;
  found_ int;
  item_  text;
  v_fish int := 0;
begin
  perform private.assert_member(p_home);
  c := private.refresh(p_home, now());
  if c.status = 'away' then raise exception 'cat_away'; end if;
  d := private.today(p_home, now());
  select * into m from public.home_members where home_id = p_home and user_id = uid for update;
  if m.gift_day is not distinct from d then raise exception 'gift_opened'; end if;
  update public.home_members set gift_day = d where home_id = p_home and user_id = uid;

  select n into found_ from generate_series(1, 24) n
    where not exists (select 1 from public.treasures t where t.home_id = p_home and t.treasure = n)
    order by random() limit 1;
  if found_ is null then
    v_fish := 8;
    c.fish := c.fish + v_fish;
    perform private.save(c);
  else
    insert into public.treasures (home_id, treasure, found_by) values (p_home, found_, uid);
    perform private.log(p_home, uid, 'treasure', jsonb_build_object('treasure', found_));
    if (select count(*) from public.treasures t
        where t.home_id = p_home and (t.treasure - 1) / 6 = (found_ - 1) / 6) = 6 then
      item_ := (array['scarf:honey', 'scarf:cherry', 'scarf:lagoon', 'scarf:midnight'])[(found_ - 1) / 6 + 1];
      insert into public.inventory (home_id, item, bought_by) values (p_home, item_, uid) on conflict do nothing;
      perform private.log(p_home, uid, 'set', jsonb_build_object('item', item_));
    end if;
  end if;
  return jsonb_build_object('treasure', found_, 'fish', v_fish, 'item', item_);
end;
$$;

-- The app decides when today's wish has come true (src/lib/wishes.ts); it counts once a day.
create or replace function public.grant_wish(p_home uuid)
returns public.cats
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cats;
  d date;
begin
  perform private.assert_member(p_home);
  c := private.refresh(p_home, now());
  if c.status = 'away' then raise exception 'cat_away'; end if;
  d := private.today(p_home, now());
  if c.wish_day is not distinct from d then raise exception 'wish_done'; end if;
  c.fish := c.fish + 5;
  c.xp := c.xp + 3;
  c.joy := least(100, c.joy + 10);
  if c.food > 0 and c.joy > 0 then c.neglect_since := null; end if;
  c.wish_day := d;
  perform private.save(c);
  update public.cats set wish_day = d where home_id = p_home;
  perform private.log(p_home, (select auth.uid()), 'wish');
  return c;
end;
$$;

-- A short note for the other partner; the cat keeps it until they read it.
create or replace function public.leave_note(p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  hid uuid;
  t   text := btrim(coalesce(p_text, ''));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select home_id into hid from public.home_members where user_id = uid;
  if hid is null then raise exception 'not_member'; end if;
  if char_length(t) not between 1 and 140 then raise exception 'bad_note'; end if;
  update public.home_members set note = t, note_at = now() where user_id = uid;
  perform private.log(hid, uid, 'note');
end;
$$;

-- Same as before, and the scores move along with the person who comes back.
create or replace function public.reclaim_spot(p_code text, p_old_user uuid, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  h   public.homes;
  m   public.home_members;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.home_members where user_id = uid) then
    raise exception 'already_in_home';
  end if;
  select * into h from public.homes where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'invalid_code'; end if;
  select * into m from public.home_members where home_id = h.id and user_id = p_old_user for update;
  if not found then raise exception 'member_not_found'; end if;
  if m.last_seen >= now() - interval '30 minutes' then
    raise exception 'member_active';
  end if;

  update public.home_members set user_id = uid, display_name = btrim(p_display_name), last_seen = now()
    where home_id = h.id and user_id = p_old_user;
  update public.quests set owner_id = uid where home_id = h.id and owner_id = p_old_user;
  update public.quests set created_by = uid where home_id = h.id and created_by = p_old_user;
  update public.quest_completions set user_id = uid where home_id = h.id and user_id = p_old_user;
  update public.activity set user_id = uid where home_id = h.id and user_id = p_old_user;
  update public.cats set spotted_by = uid where home_id = h.id and spotted_by = p_old_user;
  update public.game_scores set user_id = uid where home_id = h.id and user_id = p_old_user;
  update public.treasures set found_by = uid where home_id = h.id and found_by = p_old_user;
  perform private.log(h.id, uid, 'reclaimed');
  return h.id;
end;
$$;

create or replace function public.leave_home()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  hid uuid;
begin
  select home_id into hid from public.home_members where user_id = uid;
  if hid is null then return; end if;
  delete from public.quests where home_id = hid and owner_id = uid;
  delete from public.game_scores where home_id = hid and user_id = uid;
  delete from public.home_members where home_id = hid and user_id = uid;
  if not exists (select 1 from public.home_members where home_id = hid) then
    delete from public.homes where id = hid;
  else
    perform private.log(hid, uid, 'left');
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges, row level security and realtime for the new things
-- -----------------------------------------------------------------------------

revoke execute on function
  public.finish_game(uuid, text, int), public.open_gift(uuid), public.grant_wish(uuid), public.leave_note(text)
from public, anon;
grant execute on function
  public.finish_game(uuid, text, int), public.open_gift(uuid), public.grant_wish(uuid), public.leave_note(text)
to authenticated;

alter table public.game_scores enable row level security;
alter table public.treasures enable row level security;
revoke all on public.game_scores, public.treasures from anon;
revoke insert, update, delete on public.game_scores, public.treasures from authenticated;
grant select on public.game_scores, public.treasures to authenticated;

create policy "members read scores" on public.game_scores
  for select to authenticated using (private.is_member(home_id));

create policy "members read treasures" on public.treasures
  for select to authenticated using (private.is_member(home_id));

alter publication supabase_realtime add table public.game_scores, public.treasures;
