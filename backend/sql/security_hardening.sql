-- StudyApp: security hardening (from the Supabase security advisor, Dec 27 2026).
-- Run once in Supabase -> SQL Editor. Safe to re-run.

-- 1) Signed-out visitors can't call the XP / progress functions. Signed-in users still can.
revoke execute on function public.award_xp(integer) from public, anon;
revoke execute on function public.complete_lesson(uuid, integer, integer) from public, anon;
revoke execute on function public.complete_lesson_and_award_xp(uuid, integer, integer, integer) from public, anon;
revoke execute on function public.record_concept_results(uuid, jsonb) from public, anon;
grant execute on function public.award_xp(integer) to authenticated;
grant execute on function public.complete_lesson(uuid, integer, integer) to authenticated;
grant execute on function public.complete_lesson_and_award_xp(uuid, integer, integer, integer) to authenticated;
grant execute on function public.record_concept_results(uuid, jsonb) to authenticated;

-- 2) handle_new_user is the sign-up trigger; nobody should call it through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 3) Pin match_chunks' search path so it can't be hijacked.
alter function public.match_chunks(vector, uuid, integer, double precision) set search_path = public;

-- 4) award_xp trusted the app's number, so anyone signed in could give themselves
--    any XP. Clamp it to what one quiz can earn (10 per question + 5 bonus, 10 questions).
create or replace function public.award_xp(amount integer)
 returns json
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'Asia/Manila')::date;
  prof public.profiles;
  bumped boolean := false;
begin
  if uid is null then raise exception 'Not authenticated'; end if;
  amount := least(greatest(coalesce(amount, 0), 0), 105);

  insert into public.profiles (id) values (uid) on conflict (id) do nothing;
  select * into prof from public.profiles where id = uid for update;

  if prof.daily_xp_date is distinct from today then
    prof.daily_xp := 0;
    prof.daily_xp_date := today;
  end if;

  if prof.last_active_date is null then
    prof.current_streak := 1; bumped := true;
  elsif prof.last_active_date = today then
    null;
  elsif prof.last_active_date = today - 1 then
    prof.current_streak := prof.current_streak + 1; bumped := true;
  else
    prof.current_streak := 1; bumped := true;
  end if;

  prof.xp := prof.xp + amount;
  prof.daily_xp := prof.daily_xp + amount;
  prof.last_active_date := today;
  prof.longest_streak := greatest(prof.longest_streak, prof.current_streak);

  update public.profiles p set
    xp = prof.xp, daily_xp = prof.daily_xp, daily_xp_date = prof.daily_xp_date,
    current_streak = prof.current_streak, longest_streak = prof.longest_streak,
    last_active_date = prof.last_active_date
  where p.id = uid;

  return json_build_object(
    'awarded', amount, 'xp', prof.xp, 'daily_xp', prof.daily_xp,
    'daily_goal', prof.daily_goal, 'current_streak', prof.current_streak,
    'longest_streak', prof.longest_streak, 'streak_increased', bumped);
end; $function$;
