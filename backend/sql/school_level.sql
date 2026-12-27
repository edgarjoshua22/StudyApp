-- ============================================================
-- Release 1.0.5: the student's school level, asked in the first-time setup.
-- It shapes how lessons are written. Run once in Supabase -> SQL Editor,
-- before the 1.0.5 app is shared. Safe to run twice.
-- RLS already covers profiles via auth.uid() = id (audited).
-- ============================================================
alter table public.profiles
  add column if not exists school_level text
    check (school_level in ('junior_high', 'senior_high', 'university'));
