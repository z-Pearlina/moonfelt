-- =============================================================================
-- Database schema, row level security and game logic
--
-- Run this whole file once in the Supabase SQL editor (or with `supabase db push`).
-- Every game rule lives here so both phones always agree on the cat's state:
-- the app never writes cat stats directly, it calls the functions below.
-- =============================================================================

create schema if not exists private;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

create table public.homes (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  timezone    text not null default 'UTC',
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.home_members (
  home_id       uuid not null references public.homes (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(btrim(display_name)) between 1 and 20),
  search_tokens int  not null default 0 check (search_tokens >= 0),
  tokens_day    date,
  searches      int  not null default 0,
  last_seen     timestamptz not null default now(),
  joined_at     timestamptz not null default now(),
  primary key (home_id, user_id)
);
-- a person belongs to one home at a time
create unique index home_members_one_home_per_user on public.home_members (user_id);

create table public.cats (
  home_id       uuid primary key references public.homes (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 16),
  scarf         text not null default 'sunset',
  room          text not null default 'peach',
  food          real not null default 80 check (food between 0 and 100),
  joy           real not null default 80 check (joy between 0 and 100),
  energy        real not null default 80 check (energy between 0 and 100),
  asleep        boolean not null default false,
  stats_at      timestamptz not null default now(),
  fish          int  not null default 20 check (fish >= 0),
  xp            int  not null default 0 check (xp >= 0),
  status        text not null default 'ok' check (status in ('ok', 'sick', 'away')),
  neglect_since timestamptz,
  sick_since    timestamptz,
  away_since    timestamptz,
  spotted_by    uuid,
  found_at      timestamptz,
  last_pet_at   timestamptz,
  streak        int  not null default 0,
  streak_day    date,
  bonus_day     date,
  created_at    timestamptz not null default now()
);

-- where the runaway cat is hiding; never readable by the app
create table private.cat_secrets (
  home_id     uuid primary key references public.homes (id) on delete cascade,
  hiding_spot int not null check (hiding_spot between 1 and 6)
);

create table public.quests (
  id          uuid primary key default gen_random_uuid(),
  home_id     uuid not null references public.homes (id) on delete cascade,
  owner_id    uuid not null references auth.users (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 60),
  reward      int  not null check (reward in (2, 4, 6)),
  repeat      text not null default 'once' check (repeat in ('once', 'daily')),
  created_by  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index quests_home_idx on public.quests (home_id);

create table public.quest_completions (
  quest_id     uuid not null references public.quests (id) on delete cascade,
  home_id      uuid not null references public.homes (id) on delete cascade,
  user_id      uuid not null,
  day          date not null,
  reward       int  not null default 0,
  completed_at timestamptz not null default now(),
  primary key (quest_id, day)
);
create index quest_completions_home_day_idx on public.quest_completions (home_id, day);

create table public.inventory (
  home_id    uuid not null references public.homes (id) on delete cascade,
  item       text not null,
  bought_by  uuid,
  bought_at  timestamptz not null default now(),
  primary key (home_id, item)
);

create table public.activity (
  id          bigint generated always as identity primary key,
  home_id     uuid not null references public.homes (id) on delete cascade,
  user_id     uuid,
  kind        text not null,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index activity_home_created_idx on public.activity (home_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Private helpers (not reachable through the API)
-- -----------------------------------------------------------------------------

create or replace function private.is_member(p_home uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from public.home_members m
    where m.home_id = p_home and m.user_id = (select auth.uid())
  );
end;
$$;

create or replace function private.assert_member(p_home uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated';
  end if;
  if not private.is_member(p_home) then
    raise exception 'not_member';
  end if;
end;
$$;

create or replace function private.today(p_home uuid, p_now timestamptz)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (p_now at time zone h.timezone)::date from public.homes h where h.id = p_home;
$$;

create or replace function private.log(p_home uuid, p_user uuid, p_kind text, p_detail jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity (home_id, user_id, kind, detail) values (p_home, p_user, p_kind, p_detail);
$$;

create or replace function private.item_price(p_item text)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_item
    when 'scarf:sunset'   then 0
    when 'scarf:ocean'    then 40
    when 'scarf:berry'    then 40
    when 'scarf:mint'     then 40
    when 'scarf:lavender' then 40
    when 'room:peach'     then 0
    when 'room:mint'      then 60
    when 'room:lavender'  then 60
    when 'room:sky'       then 60
    else null
  end;
$$;

-- Game clock. Rates are per hour; keep in sync with src/lib/game.ts.
--   awake:  food -4, joy -3, energy -3
--   asleep: food -2, joy  0, energy +12 (wakes up by itself when energy is full)
-- Neglect starts when food or joy reaches 0. After 12 h of neglect the cat gets
-- sick; after 36 h of being sick it runs away.
create or replace function private.advance(c public.cats, t timestamptz)
returns public.cats
language plpgsql
stable
set search_path = ''
as $$
declare
  h   double precision;
  seg double precision;
  t0  timestamptz;
  hz  double precision;
begin
  if c.status = 'away' or t <= c.stats_at then
    return c;
  end if;

  t0 := c.stats_at;
  h := extract(epoch from (t - t0)) / 3600.0;

  if c.asleep then
    seg := least(h, greatest(0, (100 - c.energy) / 12.0));
    if c.neglect_since is null then
      if c.food <= 0 or c.joy <= 0 then
        c.neglect_since := t0;
      elsif c.food - 2 * seg <= 0 then
        c.neglect_since := t0 + make_interval(secs => (c.food / 2.0) * 3600);
      end if;
    end if;
    c.food := greatest(0, c.food - 2 * seg);
    c.energy := least(100, c.energy + 12 * seg);
    t0 := t0 + make_interval(secs => seg * 3600);
    h := h - seg;
    if c.energy >= 100 then
      c.asleep := false;
    end if;
  end if;

  if h > 0 and not c.asleep then
    if c.neglect_since is null then
      if c.food <= 0 or c.joy <= 0 then
        c.neglect_since := t0;
      else
        hz := least(c.food / 4.0, c.joy / 3.0);
        if hz <= h then
          c.neglect_since := t0 + make_interval(secs => hz * 3600);
        end if;
      end if;
    end if;
    c.food := greatest(0, c.food - 4 * h);
    c.joy := greatest(0, c.joy - 3 * h);
    c.energy := greatest(0, c.energy - 3 * h);
  end if;

  c.stats_at := t;

  if c.status = 'ok' and c.neglect_since is not null and t >= c.neglect_since + interval '12 hours' then
    c.status := 'sick';
    c.sick_since := c.neglect_since + interval '12 hours';
  end if;
  if c.status = 'sick' and c.sick_since is not null and t >= c.sick_since + interval '36 hours' then
    c.status := 'away';
    c.away_since := c.sick_since + interval '36 hours';
    c.asleep := false;
  end if;

  return c;
end;
$$;

create or replace function private.save(c public.cats)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cats set
    name = c.name, scarf = c.scarf, room = c.room,
    food = c.food, joy = c.joy, energy = c.energy, asleep = c.asleep, stats_at = c.stats_at,
    fish = c.fish, xp = c.xp, status = c.status,
    neglect_since = c.neglect_since, sick_since = c.sick_since, away_since = c.away_since,
    spotted_by = c.spotted_by, found_at = c.found_at, last_pet_at = c.last_pet_at,
    streak = c.streak, streak_day = c.streak_day, bonus_day = c.bonus_day
  where home_id = c.home_id;
end;
$$;

-- Locks the cat row, brings it up to date and records sick / runaway events.
create or replace function private.refresh(p_home uuid, p_now timestamptz)
returns public.cats
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cats;
  n public.cats;
begin
  select * into c from public.cats where home_id = p_home for update;
  if not found then
    raise exception 'cat_not_found';
  end if;

  n := private.advance(c, p_now);

  if n.status = 'sick' and c.status = 'ok' then
    perform private.log(p_home, null, 'got_sick');
  end if;
  if n.status = 'away' and c.status <> 'away' then
    insert into private.cat_secrets (home_id, hiding_spot)
      values (p_home, 1 + floor(random() * 6)::int)
      on conflict (home_id) do update set hiding_spot = excluded.hiding_spot;
    update public.home_members set searches = 0 where home_id = p_home;
    n.spotted_by := null;
    perform private.log(p_home, null, 'ran_away');
  end if;

  if n is distinct from c then
    perform private.save(n);
  end if;
  return n;
end;
$$;

create or replace function private.new_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text;
begin
  loop
    result := '';
    for i in 1..6 loop
      result := result || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (select 1 from public.homes where code = result);
  end loop;
  return result;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public functions (called by the app with supabase.rpc)
-- -----------------------------------------------------------------------------

create or replace function public.create_home(p_display_name text, p_cat_name text, p_scarf text, p_timezone text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  hid uuid;
  tz  text := coalesce(p_timezone, 'UTC');
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.home_members where user_id = uid) then
    raise exception 'already_in_home';
  end if;
  if p_scarf not in ('sunset', 'ocean', 'berry', 'mint', 'lavender') then
    raise exception 'bad_item';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    tz := 'UTC';
  end if;

  insert into public.homes (code, timezone, created_by)
    values (private.new_code(), tz, uid)
    returning id into hid;
  insert into public.home_members (home_id, user_id, display_name)
    values (hid, uid, btrim(p_display_name));
  insert into public.cats (home_id, name, scarf)
    values (hid, btrim(p_cat_name), p_scarf);
  insert into public.inventory (home_id, item, bought_by) values
    (hid, 'scarf:sunset', uid), (hid, 'room:peach', uid)
    on conflict do nothing;
  insert into public.inventory (home_id, item, bought_by)
    values (hid, 'scarf:' || p_scarf, uid)
    on conflict do nothing;
  perform private.log(hid, uid, 'created', jsonb_build_object('cat', btrim(p_cat_name)));
  return hid;
end;
$$;

-- What someone holding an invite code may see before joining.
create or replace function public.home_preview(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  h public.homes;
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  select * into h from public.homes where code = upper(btrim(p_code));
  if not found then raise exception 'invalid_code'; end if;
  return jsonb_build_object(
    'cat_name', (select name from public.cats where home_id = h.id),
    'scarf', (select scarf from public.cats where home_id = h.id),
    'full', (select count(*) >= 2 from public.home_members where home_id = h.id),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', m.user_id,
        'display_name', m.display_name,
        'can_reclaim', m.last_seen < now() - interval '30 minutes'
      ) order by m.joined_at)
      from public.home_members m where m.home_id = h.id), '[]'::jsonb)
  );
end;
$$;

create or replace function public.join_home(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  h   public.homes;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.home_members where user_id = uid) then
    raise exception 'already_in_home';
  end if;
  select * into h from public.homes where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'invalid_code'; end if;
  if (select count(*) from public.home_members where home_id = h.id) >= 2 then
    raise exception 'home_full';
  end if;
  insert into public.home_members (home_id, user_id, display_name)
    values (h.id, uid, btrim(p_display_name));
  perform private.log(h.id, uid, 'joined');
  return h.id;
end;
$$;

-- Lets someone who reinstalled the app take back their old place in a full home.
-- Only possible when that place has been inactive for 30 minutes.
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
  perform private.log(h.id, uid, 'reclaimed');
  return h.id;
end;
$$;

create or replace function public.refresh_cat(p_home uuid)
returns public.cats
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cats;
begin
  perform private.assert_member(p_home);
  update public.home_members set last_seen = now()
    where home_id = p_home and user_id = (select auth.uid());
  c := private.refresh(p_home, now());
  return c;
end;
$$;

create or replace function public.cat_action(p_home uuid, p_action text)
returns public.cats
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  c   public.cats;
  logged boolean := true;
begin
  perform private.assert_member(p_home);
  c := private.refresh(p_home, now());

  if c.status = 'away' then
    raise exception 'cat_away';
  end if;

  case p_action
    when 'feed' then
      if c.fish < 3 then raise exception 'no_fish'; end if;
      c.fish := c.fish - 3;
      c.food := least(100, c.food + 25);
      c.asleep := false;
      c.xp := c.xp + 2;
    when 'play' then
      if c.status = 'sick' then raise exception 'cat_sick'; end if;
      if c.energy < 10 then raise exception 'too_tired'; end if;
      c.asleep := false;
      c.joy := least(100, c.joy + 20);
      c.energy := greatest(0, c.energy - 10);
      c.food := greatest(0, c.food - 5);
      c.xp := c.xp + 2;
    when 'pet' then
      if c.last_pet_at is null or c.last_pet_at < now() - interval '10 minutes' then
        c.joy := least(100, c.joy + 5);
        c.xp := c.xp + 1;
        c.last_pet_at := now();
      else
        logged := false;
      end if;
    when 'sleep' then
      if c.energy >= 95 then raise exception 'not_sleepy'; end if;
      c.asleep := true;
    when 'wake' then
      c.asleep := false;
    when 'medicine' then
      if c.status <> 'sick' then raise exception 'not_sick'; end if;
      if c.fish < 15 then raise exception 'no_fish'; end if;
      c.fish := c.fish - 15;
      c.status := 'ok';
      c.sick_since := null;
      c.neglect_since := null;
      c.food := greatest(c.food, 30);
      c.joy := greatest(c.joy, 30);
    else
      raise exception 'bad_action';
  end case;

  if c.food > 0 and c.joy > 0 then
    c.neglect_since := null;
  end if;

  perform private.save(c);
  if logged then
    perform private.log(p_home, uid, p_action);
  end if;
  return c;
end;
$$;

create or replace function public.complete_quest(p_quest uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid      uuid := (select auth.uid());
  q        public.quests;
  c        public.cats;
  d        date;
  v_reward int;
  members  int;
  finished int;
  bonus    int := 0;
begin
  select * into q from public.quests where id = p_quest;
  if not found then raise exception 'quest_not_found'; end if;
  perform private.assert_member(q.home_id);
  if q.owner_id <> uid then raise exception 'not_your_quest'; end if;

  -- lock the cat first so two completions never race on fish or streaks
  c := private.refresh(q.home_id, now());
  d := private.today(q.home_id, now());

  if exists (select 1 from public.quest_completions where quest_id = q.id and day = d)
     or (q.repeat = 'once' and exists (select 1 from public.quest_completions where quest_id = q.id)) then
    raise exception 'already_done';
  end if;

  -- up to 8 rewarded quests per person per day
  v_reward := case
    when (select count(*) from public.quest_completions qc
          where qc.home_id = q.home_id and qc.user_id = uid and qc.day = d and qc.reward > 0) >= 8 then 0
    else q.reward
  end;

  insert into public.quest_completions (quest_id, home_id, user_id, day, reward)
    values (q.id, q.home_id, uid, d, v_reward);

  c.fish := c.fish + v_reward;
  c.xp := c.xp + 10;

  if c.status = 'away' then
    update public.home_members set search_tokens = search_tokens + 1
      where home_id = q.home_id and user_id = uid;
  end if;

  select count(*) into members from public.home_members where home_id = q.home_id;
  select count(distinct user_id) into finished from public.quest_completions where home_id = q.home_id and day = d;
  if finished >= members and c.streak_day is distinct from d then
    c.streak := case when c.streak_day = d - 1 then c.streak + 1 else 1 end;
    c.streak_day := d;
    if c.bonus_day is distinct from d then
      bonus := 10;
      c.fish := c.fish + bonus;
      c.bonus_day := d;
    end if;
  end if;

  perform private.save(c);
  perform private.log(q.home_id, uid, 'quest', jsonb_build_object('title', q.title, 'reward', v_reward));
  if bonus > 0 then
    perform private.log(q.home_id, null, 'streak', jsonb_build_object('streak', c.streak, 'bonus', bonus));
  end if;

  return jsonb_build_object('reward', v_reward, 'bonus', bonus, 'streak', c.streak);
end;
$$;

create or replace function public.undo_quest(p_quest uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  q   public.quests;
  qc  public.quest_completions;
  c   public.cats;
  d   date;
begin
  select * into q from public.quests where id = p_quest;
  if not found then raise exception 'quest_not_found'; end if;
  perform private.assert_member(q.home_id);
  if q.owner_id <> uid then raise exception 'not_your_quest'; end if;

  c := private.refresh(q.home_id, now());
  d := private.today(q.home_id, now());
  delete from public.quest_completions where quest_id = q.id and day = d returning * into qc;
  if not found then raise exception 'not_done_today'; end if;

  c.fish := greatest(0, c.fish - qc.reward);
  c.xp := greatest(0, c.xp - 10);
  perform private.save(c);
end;
$$;

create or replace function public.buy_item(p_home uuid, p_item text)
returns public.cats
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid   uuid := (select auth.uid());
  c     public.cats;
  price int := private.item_price(p_item);
begin
  perform private.assert_member(p_home);
  if price is null then raise exception 'bad_item'; end if;
  c := private.refresh(p_home, now());
  if exists (select 1 from public.inventory where home_id = p_home and item = p_item) then
    raise exception 'already_owned';
  end if;
  if c.fish < price then raise exception 'no_fish'; end if;

  c.fish := c.fish - price;
  insert into public.inventory (home_id, item, bought_by) values (p_home, p_item, uid);
  if p_item like 'scarf:%' then c.scarf := substr(p_item, 7); end if;
  if p_item like 'room:%' then c.room := substr(p_item, 6); end if;
  perform private.save(c);
  perform private.log(p_home, uid, 'bought', jsonb_build_object('item', p_item));
  return c;
end;
$$;

create or replace function public.equip_item(p_home uuid, p_item text)
returns public.cats
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cats;
begin
  perform private.assert_member(p_home);
  if not exists (select 1 from public.inventory where home_id = p_home and item = p_item) then
    raise exception 'not_owned';
  end if;
  c := private.refresh(p_home, now());
  if p_item like 'scarf:%' then c.scarf := substr(p_item, 7);
  elsif p_item like 'room:%' then c.room := substr(p_item, 6);
  else raise exception 'bad_item';
  end if;
  perform private.save(c);
  return c;
end;
$$;

create or replace function public.rename_cat(p_home uuid, p_name text)
returns public.cats
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cats;
begin
  perform private.assert_member(p_home);
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 16 then
    raise exception 'bad_name';
  end if;
  c := private.refresh(p_home, now());
  c.name := btrim(p_name);
  perform private.save(c);
  perform private.log(p_home, (select auth.uid()), 'renamed', jsonb_build_object('name', c.name));
  return c;
end;
$$;

create or replace function public.set_display_name(p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_authenticated'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 20 then
    raise exception 'bad_name';
  end if;
  update public.home_members set display_name = btrim(p_name) where user_id = (select auth.uid());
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
  delete from public.home_members where home_id = hid and user_id = uid;
  if not exists (select 1 from public.home_members where home_id = hid) then
    delete from public.homes where id = hid;
  else
    perform private.log(hid, uid, 'left');
  end if;
end;
$$;

-- Spots: 1 rooftop, 2 garden, 3 bakery, 4 park, 5 library, 6 parked car.
-- Each person gets 2 free searches a day plus 1 per quest done while the cat is away.
-- The cat comes home only once everyone in the home has helped search.
create or replace function public.search_spot(p_home uuid, p_spot int)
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
  spot   int;
  result text;
begin
  perform private.assert_member(p_home);
  if p_spot not between 1 and 6 then raise exception 'bad_spot'; end if;
  c := private.refresh(p_home, now());
  if c.status <> 'away' then raise exception 'cat_not_away'; end if;
  d := private.today(p_home, now());

  select * into m from public.home_members where home_id = p_home and user_id = uid for update;
  if m.tokens_day is distinct from d then
    m.search_tokens := m.search_tokens + 2;
    m.tokens_day := d;
  end if;
  if m.search_tokens <= 0 then raise exception 'no_searches'; end if;
  m.search_tokens := m.search_tokens - 1;
  m.searches := m.searches + 1;
  update public.home_members set search_tokens = m.search_tokens, tokens_day = m.tokens_day, searches = m.searches
    where home_id = p_home and user_id = uid;

  select hiding_spot into spot from private.cat_secrets where home_id = p_home;
  if spot is null then
    spot := 1 + floor(random() * 6)::int;
    insert into private.cat_secrets (home_id, hiding_spot) values (p_home, spot);
  end if;

  if p_spot = spot then
    if exists (select 1 from public.home_members where home_id = p_home and searches = 0) then
      result := 'spotted';
      c.spotted_by := uid;
      perform private.log(p_home, uid, 'spotted', jsonb_build_object('spot', p_spot));
    else
      result := 'found';
      c.status := 'ok';
      c.away_since := null;
      c.sick_since := null;
      c.neglect_since := null;
      c.spotted_by := null;
      c.found_at := now();
      c.food := 40;
      c.joy := 25;
      c.energy := 60;
      c.asleep := false;
      c.stats_at := now();
      update public.home_members set searches = 0 where home_id = p_home;
      delete from private.cat_secrets where home_id = p_home;
      perform private.log(p_home, uid, 'found', jsonb_build_object('spot', p_spot));
    end if;
  else
    result := 'miss';
    perform private.log(p_home, uid, 'searched', jsonb_build_object('spot', p_spot));
  end if;

  perform private.save(c);
  return jsonb_build_object(
    'result', result,
    'hint', case when result = 'miss' then
      case spot when 1 then 'high' when 5 then 'high' when 2 then 'green' when 4 then 'green'
                when 3 then 'shop' else 'street' end
    end,
    'tokens', m.search_tokens
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_member(uuid) to authenticated;

revoke execute on function
  public.create_home(text, text, text, text), public.home_preview(text), public.join_home(text, text),
  public.reclaim_spot(text, uuid, text), public.refresh_cat(uuid), public.cat_action(uuid, text),
  public.complete_quest(uuid), public.undo_quest(uuid), public.buy_item(uuid, text),
  public.equip_item(uuid, text), public.rename_cat(uuid, text), public.set_display_name(text),
  public.leave_home(), public.search_spot(uuid, int)
from public, anon;
grant execute on function
  public.create_home(text, text, text, text), public.home_preview(text), public.join_home(text, text),
  public.reclaim_spot(text, uuid, text), public.refresh_cat(uuid), public.cat_action(uuid, text),
  public.complete_quest(uuid), public.undo_quest(uuid), public.buy_item(uuid, text),
  public.equip_item(uuid, text), public.rename_cat(uuid, text), public.set_display_name(text),
  public.leave_home(), public.search_spot(uuid, int)
to authenticated;

-- -----------------------------------------------------------------------------
-- Row level security: members read their own home; writes go through functions
-- -----------------------------------------------------------------------------

alter table public.homes enable row level security;
alter table public.home_members enable row level security;
alter table public.cats enable row level security;
alter table public.quests enable row level security;
alter table public.quest_completions enable row level security;
alter table public.inventory enable row level security;
alter table public.activity enable row level security;
alter table private.cat_secrets enable row level security;

revoke all on public.homes, public.home_members, public.cats, public.quest_completions,
  public.inventory, public.activity from anon;
revoke insert, update, delete on public.homes, public.home_members, public.cats,
  public.quest_completions, public.inventory, public.activity from authenticated;
revoke all on public.quests from anon;
revoke update on public.quests from authenticated;

-- explicit grants, so the app works whatever the project's default privileges are
grant usage on schema public to authenticated;
grant select on public.homes, public.home_members, public.cats, public.quest_completions,
  public.inventory, public.activity to authenticated;
grant select, insert, delete on public.quests to authenticated;

create policy "members read their home" on public.homes
  for select to authenticated using (private.is_member(id));

create policy "members read members" on public.home_members
  for select to authenticated using (private.is_member(home_id));

create policy "members read the cat" on public.cats
  for select to authenticated using (private.is_member(home_id));

create policy "members read quests" on public.quests
  for select to authenticated using (private.is_member(home_id));

create policy "members add quests" on public.quests
  for insert to authenticated with check (
    private.is_member(home_id)
    and created_by = (select auth.uid())
    and exists (select 1 from public.home_members m where m.home_id = quests.home_id and m.user_id = quests.owner_id)
  );

create policy "members delete quests" on public.quests
  for delete to authenticated using (private.is_member(home_id));

create policy "members read completions" on public.quest_completions
  for select to authenticated using (private.is_member(home_id));

create policy "members read inventory" on public.inventory
  for select to authenticated using (private.is_member(home_id));

create policy "members read activity" on public.activity
  for select to authenticated using (private.is_member(home_id));

-- -----------------------------------------------------------------------------
-- Realtime: both phones update live
-- -----------------------------------------------------------------------------

alter table public.quests replica identity full;
alter table public.quest_completions replica identity full;
alter table public.home_members replica identity full;

alter publication supabase_realtime add table
  public.cats, public.quests, public.quest_completions, public.home_members,
  public.inventory, public.activity;
