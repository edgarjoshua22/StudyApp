-- ============================================================
-- A student may write only their own setup answers. XP, streaks and goals change
-- only through award_xp() and complete_lesson_and_award_xp(), which run as the owner.
-- Run once in Supabase -> SQL Editor. Safe to run twice.
-- A new column the app writes to must be added to both grants.
-- ============================================================
revoke insert, update, delete, truncate on public.profiles from anon, authenticated;
grant insert (id, full_name, birthdate, user_type, school_level, onboarding_completed, privacy_accepted_at, legal_version),
      update (id, full_name, birthdate, user_type, school_level, onboarding_completed, privacy_accepted_at, legal_version)
  on public.profiles to authenticated;
