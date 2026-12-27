# Handoff

Any tool and any model reads this first and rewrites "Resume point" before it stops.
Keep it short: it is a pointer to the work, not a copy of it.

## Resume point

- Last updated: 2026-12-28 by Claude Code / Opus 5.6
- Working on: release 1.0.5, branch `feat/guided-lessons` (pull requests 1 and 2 are merged into `main` at 97f7499). Spec: `stages/01-spec/output/release-1-0-5-spec.md`, tickets: `stages/02-plan/output/release-1-0-5-tickets.md`
- Done and proven by tests and a browser build at 360 px width: T1 to T8 (guided lessons, transcript, topic quizzes and exams from taught cards, school level, voice page, first-subject guide, pronunciation)
- Released on 2026-12-28 with the owner's yes: `school_level` column added in Supabase, `main` merged, server deployed from `render-hosting` at 97f7499 (deploy dep-dcop4rjtqb8s738i2o30, /health ok; roll back to dep-dcokueqvcj2c738reaf0), APK in `D:\StudyApp-builds\StudyApp-1.0.5-arm64.apk`
- NOT proven: no lesson from the real AI has been read (T9), and the signed-in app has not run on a real phone
- Proven on the Android emulator on 2026-12-28 with a debug build: the app starts, and the voice page downloads the real voice, offers "Try again" 5 seconds after the internet is cut, continues, and ends with every file whole. The emulator is signed out, so the rest of the app was not seen there
- Next step: the owner tests the APK on a phone, starting with one guided lesson; then fix what they find
- Waiting on the owner: the "Owner" list below
- Students can no longer change their own XP, streak or goal in the database: `backend/sql/lock_profile_scores.sql`, run live on 2026-12-28 and rehearsed first (setup, school level and award_xp still work). A new `profiles` column the app writes needs a grant there. What is left: the app itself reports how much XP was earned (at most 105 a call), so a modified app could still add XP bit by bit
- Exams made before 1.0.5 keep a list of at most 80 handout pieces, so a very long one can still miss late topics until its path is rebuilt
- `pipx` is installed on the owner's PC (`python -m pipx`; `D:\Python\Scripts` is not on PATH, so run-checks still skips the two scans there and says so; run by hand on 2026-12-28 they found nothing)
- Lint cleanup, same branch: biome, ruff and the rule checker pass; the Android bundle builds; not run on a phone. 78 `useExhaustiveDependencies` and 18 `noArrayIndexKey` findings were turned into warnings, because changing hook dependencies can cause reload loops: fix them when working on each screen
- The owner approved the remaining high npm advisories (domutils, image-size, postcss, tar; css-select only through domutils) as known exceptions: `_config/audit-exceptions.json`, by advisory, checked by `tools/npm-audit.mjs`. Any other high or critical one still blocks. None is in the app bundle. Remove them with the Expo upgrade, planned after 1.0.5
- Over 1000 lines, allowed by a comment at the top of each: `backend/main.py`, `components/HandoutsList.js`, `components/LessonPath.js`. Splitting them is the owner's decision
- `keep-awake.yml` was invalid YAML, so the Supabase ping could not run. Fixed on this branch; it only takes effect once on the default branch
- The owner's PC now has the package versions of `backend/requirements.txt`
- Git: this repo uses `maintenance.strategy=gc` and `gc.cruftPacks=false` (local settings), because the default cleanup failed on the exFAT drive

## The owner's 12 points, and where each stands

| # | What he asked | State |
|---|---------------|-------|
| 1 | Lessons are a short block of text; quiz answers are not in the lesson. Interactive like Duolingo, also for handouts | Coded: guided cards, exercises after each idea. Real AI output not read yet |
| 2 | Speed change does not load properly; some common English words are mispronounced | Speed coded. Words: 18 more respelled, see "Pronunciation" |
| 3 | Hold to delete: 2 seconds, not 3 | Coded |
| 4 | Tutorial for new accounts to make the first subject, can be skipped | Coded, can be skipped, replay in Settings |
| 5 | First-time loading page that installs what is needed (Kit's voice, 145 MB) and is fun, showing what the app is for | Coded: required voice page with small exercises to play while it loads |
| 6 | A handout shows as the reference on chapters that do not use it | Coded, app side |
| 7 | Red delete fill shows on a light tap | Coded (nothing shows before 0.45 s) |
| 8 | Google sign-in reuses the last account | Coded (always asks which account) |
| 9 | "Create an account" let him in with no email or password | Coded in app and server. Live setting still open, see Owner |
| 10 | New accounts always get the setup page and loading screen | Coded, with 4 and 5 |
| 11 | Toggle on Start lesson: interactive (default) or transcript with Kit's voice. Each covers the whole module | Coded: Guided or Transcript, remembered on the phone |
| 12 | The app should feel like Duolingo, built on the student's own handouts and lesson plans, elementary to university | Coded for 13 and up. Under 13 waits for a check of the privacy law |

## Causes found

- 1: lessons are asked for at "180-220 words" (`_teach_from_text`, `_teach_from_topic` in `backend/main.py`). For topics without handouts the quiz is written from the topic NAME only (`_questions_from_topic`) and never sees the lesson. For handouts it is written from the raw handout text, which can hold more than the lesson taught.
- 6: `build_path` gives AI-made lessons the first handout's id (`rep_doc`), and the path screen showed it. The id stays, because it links the lesson to its exam.
- 9: a blank email sent to Supabase sign-up makes a guest account while "anonymous sign-ins" is on.
- App start: a failed profile check (no internet) showed the setup again. Fixed on `fix/flashcard-grading`.

## Pronunciation

Kit said each word in two sentences and a speech recogniser wrote down what it heard. A recogniser can correct a bad pronunciation by itself, so these counts are the least that is wrong. Nobody has listened to them yet.

- 400 of the most common English words: 0 clearly wrong, 4 unclear (than, oct, usa, estate).
- 200 hard and school words, picked because they are hard: 16 clearly wrong, 4 unclear. 18 words are now respelled in `lib/speechText.js`.
- Checked again on all four voices: 13 are heard right on all four. width, isosceles and leicester on two or three. Still not right: facade, awry, eukaryote, bourgeoisie.
- "Every English word" cannot be promised; a wrong word is fixed by adding it to that list.

## Owner

- Read the changed privacy policy (`legal/privacy-policy.md`, hosted from `docs/` after a merge): it now says that age or school level goes to Google with the lesson request, which the server already did for age, and names Render instead of Railway.
- T9: make one real lesson with `backend/try_lesson.py` and read it.
- Supabase > Authentication > Sign In / Providers: turn "Allow anonymous sign-ins" OFF. This closes item 9 for the live project; old app versions can still make guest accounts until then.
- Three guest accounts with no subjects or files are left (checked 2026-12-28). Deleting them needs his yes.
- Email sign-up needs a mail service (custom SMTP). Supabase's built-in one only sends to the project's own team: https://supabase.com/docs/guides/auth/auth-smtp . Google sign-in works without it.

## Facts that save time

- Render deploys from branch `render-hosting`, not `main`, and did not start by itself after a push: the deploy was started by hand. Push, deploy and live changes need the owner's OK each time.
- Build scripts: `scripts/build-studyapp.ps1`, then `scripts/package-studyapp.sh <version>` (Git Bash). Set `SENTRY_DISABLE_AUTO_UPLOAD=true`. APKs go to `D:\StudyApp-builds`. Raise version and versionCode in `app.json` first.
- `android/` is generated and git-ignored. No eas submit, no Expo sign-in.
- The key in `eas.json` and `.github/workflows/keep-awake.yml` is Supabase's public (anon) key, meant to ship in the app. The coding kit's rule checker knows this and lets anon keys through; a service_role key is still blocked.
- Older project notes: `D:\Obsidian\StudyApp`.

## Open bugs that came back

| Bug | First reported | Times reported | Root cause found? | Test that guards it |
|-----|----------------|----------------|-------------------|---------------------|

<!-- auto-resume:start -->
<!-- state fix/flashcard-grading|4abb925 Run the server container without root, and make the Semgrep scan cover the whole project on Windows| -->
## Auto resume point (written when the session ended, 2026-12-27 20:50 UTC)

If this is newer than the Resume point above, the last session ended without a handoff: check these first.
- Branch: fix/flashcard-grading
- Last commit: 4abb925 Run the server container without root, and make the Semgrep scan cover the whole project on Windows
- Not committed: nothing
<!-- auto-resume:end -->
