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
- Coding kit: its rules, hooks and permissions are merged into `AGENTS.md`, `.claude/settings.json` and `.gitignore`. Not committed, and neither are the kit's own new files. Hooks not yet seen firing inside Claude Code: start a new session to check
- Coding kit, open: a push is blocked until `node tools/run-checks.mjs` passes. Known failures: 4 rule findings (`backend/main.py` over 1000 lines, 3 false alarms), biome 548 errors, ruff 172 errors and 6 files to format. Commits that touch a flagged file are blocked too, and the Claude Code hooks complain on every edit to one. Splitting `backend/main.py` is the owner's decision: do not start it just to satisfy a hook. CI will fail on the same findings once `ci.yml` is pushed
- Coding kit, open: the `setup` step (`_config/stack.md` placeholders, the `tests` check in `_config/checks.json` and CI, and the Python dependency audit, which looks for `requirements.txt` in the root while this project has `backend/requirements.txt`)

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
- App start: if the profile check fails (no internet), `App.js` treats the student as new and shows the setup again. Fix it together with 10.

## Proposed for 1, 11 and 12 (not approved yet)

One stored lesson per module: small teaching cards, each followed by an exercise on that card (pick, fill in, match, put in order, true or false). Missed ones come back at the end. The transcript is the same cards as reading text for Kit's voice. The quiz uses only what the cards taught.

## Owner

- Supabase > Authentication > Sign In / Providers: turn "Allow anonymous sign-ins" OFF. This closes item 9 for the live project; old app versions can still make guest accounts until then.
- Three guest accounts with no subjects or files are left (checked 2026-12-28). Deleting them needs his yes.
- Email sign-up needs a mail service (custom SMTP). Supabase's built-in one only sends to the project's own team: https://supabase.com/docs/guides/auth/auth-smtp . Google sign-in works without it.

## Facts that save time

- Render deploys from branch `render-hosting`, not `main`, and did not start by itself after a push: the deploy was started by hand. Push, deploy and live changes need the owner's OK each time.
- Build scripts (outside the repo): `D:\DevCache\tmp\build-studyapp.ps1`, then `package-studyapp.sh <version>`. Set `SENTRY_DISABLE_AUTO_UPLOAD=true`. APKs go to `D:\StudyApp-builds`. Raise version and versionCode in `app.json` first.
- `android/` is generated and git-ignored. No eas submit, no Expo sign-in.
- The key in `eas.json` and `.github/workflows/keep-awake.yml` is Supabase's public (anon) key, meant to ship in the app. The coding kit's rule checker flags it, and `new-password` in `components/Auth.js`; both are false alarms.
- Older project notes: `D:\Obsidian\StudyApp`.

## Open bugs that came back

| Bug | First reported | Times reported | Root cause found? | Test that guards it |
|-----|----------------|----------------|-------------------|---------------------|
