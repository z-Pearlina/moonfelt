-- =============================================================================
-- Moonfelt: memories stay, even when a quest or a partner goes.
-- Run after 20261223000000_games_and_keepsakes.sql.
-- =============================================================================

-- Removing a quest used to remove every day it was ever finished, and with it the flags of the week
-- and the number of quests you did together. The days now stay when the quest goes.
alter table public.quest_completions drop constraint quest_completions_quest_id_fkey;

-- The log remembers the name of whoever moves out.
create or replace function public.leave_home()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  m   public.home_members;
begin
  select * into m from public.home_members where user_id = uid;
  if not found then return; end if;
  delete from public.quests where home_id = m.home_id and owner_id = uid;
  delete from public.game_scores where home_id = m.home_id and user_id = uid;
  delete from public.home_members where home_id = m.home_id and user_id = uid;
  if not exists (select 1 from public.home_members where home_id = m.home_id) then
    delete from public.homes where id = m.home_id;
  else
    perform private.log(m.home_id, uid, 'left', jsonb_build_object('name', m.display_name));
  end if;
end;
$$;
