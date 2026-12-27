# Handoff

Any tool and any model reads this first and rewrites "Resume point" before it stops.
Keep it short: it is a pointer to the work, not a copy of it.

## Resume point

- Last updated: 2026-12-28 by Claude Code / Opus 5.6
- Working on: version 1.0.5, from the owner's test of 1.0.4 on a real phone. Branch `feedback-1.0.5` (local, not pushed, not built)
- Done and proven: only what unit tests can show. `npm test` 12/12, `backend` pytest 5/5
- Done but NOT proven: every item marked "coded" below. None has been run in the app
- Next step: agree the design for items 1, 4, 5, 10, 11, 12 with the owner, before building them
- Waiting on the owner: the "Owner" list below
- Coding kit: set up and committed on local branch `lint-cleanup` (from `feedback-1.0.5`, not pushed, not merged). Hooks not yet seen firing inside Claude Code: start a new session to check
- Lint cleanup, same branch: biome, ruff and the rule checker pass; the Android bundle builds; not run on a phone. 78 `useExhaustiveDependencies` and 18 `noArrayIndexKey` findings were turned into warnings, because changing hook dependencies can cause reload loops: fix them when working on each screen
- Branch `dependency-fixes` (on top of `lint-cleanup`, pushed up to 8afd8ce; the setup commits after it are local): `npm audit fix` without --force. 32 findings down to 13, no critical left. Tests, lint, Expo version check and Android bundle pass; not run on a phone. Expo and expo-file-system changed, so it needs a new APK build
- The owner approved the remaining high npm advisories (domutils, image-size, postcss, tar; css-select only through domutils) as known exceptions: `_config/audit-exceptions.json`, by advisory, checked by `tools/npm-audit.mjs`. Any other high or critical one still blocks. None is in the app bundle. Remove them with the Expo upgrade, planned after 1.0.5
- Semgrep now scans the whole project. Before, on Windows, it scanned only the kit scripts, because the shell expanded `tools/*.mjs`; the first real scan was in CI and found the server container running as root. Fixed in `backend/Dockerfile`; the image was built and run with Docker on Linux (Python 3.12, 90 MB of 512 MB)
- Pull request 1 (`fix/flashcard-grading` into `main`) holds all the branches above. Merge and deploy wait for the owner
- Over 1000 lines, allowed by a comment at the top of each: `backend/main.py`, `components/HandoutsList.js`, `components/LessonPath.js`. Splitting them is the owner's decision
- `keep-awake.yml` was invalid YAML, so the Supabase ping could not run. Fixed on this branch; it only takes effect once on the default branch
- Coding kit: `setup` is done. `app-tests` and `server-tests` are in `_config/checks.json` (so also in the pre-push hook) and in CI. Both were seen passing and failing on a broken test. The new CI steps have not run on GitHub yet
- Python audit now reads `backend/requirements.txt` in the checks and in CI. Branch `fix/python-security-updates` (on top of `dependency-fixes`, local) updates pypdf to 7.2.0 and FastAPI to 0.169.0, which brings starlette 1.11.2: no known advisories left. Compared old and new side by side: same answers on 49 route checks, same PDF letters with better spacing on 4 papers, Sentry and background jobs work. Runs in Docker on Linux, not deployed
- Branch `fix/flashcard-grading` (on top of `fix/python-security-updates`, pushed), two bugs fixed with tests, not run on a phone, needs a new APK. (1) Typed flashcard answers were refused by the server, because the request was not labelled JSON: `lib/requestHeaders.js` now labels every text body. (2) With no internet at start the app showed the first-time setup again: `setupDone` in `lib/account.js` now lets the student in
- The owner's PC now has the package versions of `backend/requirements.txt`
- Git: this repo uses `maintenance.strategy=gc` and `gc.cruftPacks=false` (local settings), because the default cleanup failed on the exFAT drive

## The owner's 12 points, and where each stands

| # | What he asked | State |
|---|---------------|-------|
| 1 | Lessons are a short block of text; quiz answers are not in the lesson. Interactive like Duolingo, also for handouts | Not started. Cause below |
| 2 | Speed change does not load properly; some common English words are mispronounced | Speed coded (changes at once, also mid-sentence). Words: open, ask him which ones. A PC test of about 230 common words (voice "Expressive", judged by a speech recogniser, not by ear) flagged only "width", "receipt" and "choir". Fixes go in `SOUNDS_LIKE` in `lib/speechText.js` |
| 3 | Hold to delete: 2 seconds, not 3 | Coded |
| 4 | Tutorial for new accounts to make the first subject, can be skipped | Not started |
| 5 | First-time loading page that installs what is needed (Kit's voice, 145 MB) and is fun, showing what the app is for | Not started |
| 6 | A handout shows as the reference on chapters that do not use it | Coded, app side |
| 7 | Red delete fill shows on a light tap | Coded (nothing shows before 0.45 s) |
| 8 | Google sign-in reuses the last account | Coded (always asks which account) |
| 9 | "Create an account" let him in with no email or password | Coded in app and server. Live setting still open, see Owner |
| 10 | New accounts always get the setup page and loading screen | Not started, goes with 4 and 5 |
| 11 | Toggle on Start lesson: interactive (default) or transcript with Kit's voice. Each covers the whole module | Not started |
| 12 | The app should feel like Duolingo, built on the student's own handouts and lesson plans, elementary to university | Not started, the goal behind 1 and 11 |

## Causes found

- 1: lessons are asked for at "180-220 words" (`_teach_from_text`, `_teach_from_topic` in `backend/main.py`). For topics without handouts the quiz is written from the topic NAME only (`_questions_from_topic`) and never sees the lesson. For handouts it is written from the raw handout text, which can hold more than the lesson taught.
- 6: `build_path` gives AI-made lessons the first handout's id (`rep_doc`), and the path screen showed it. The id stays, because it links the lesson to its exam.
- 9: a blank email sent to Supabase sign-up makes a guest account while "anonymous sign-ins" is on.
- App start: a failed profile check (no internet) showed the setup again. Fixed on `fix/flashcard-grading`.

## Proposed for 1, 11 and 12 (not approved yet)

One stored lesson per module: small teaching cards, each followed by an exercise on that card (pick, fill in, match, put in order, true or false). Missed ones come back at the end. The transcript is the same cards as reading text for Kit's voice. The quiz uses only what the cards taught.

## Owner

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
<!-- state dependency-fixes|8afd8ce Refresh the lessons list| -->
## Auto resume point (written when the session ended, 2026-12-27 19:50 UTC)

If this is newer than the Resume point above, the last session ended without a handoff: check these first.
- Branch: dependency-fixes
- Last commit: 8afd8ce Refresh the lessons list
- Not committed: nothing
<!-- auto-resume:end -->
