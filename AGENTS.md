# StudyApp

Duolingo-inspired mobile learning app: students upload course handouts and get a learning path, an AI tutor grounded in their own materials, and AI-made quizzes.

This file is the one source of project instructions for every AI tool (Claude Code, Codex, Gemini CLI, Copilot, Cursor/Grok Build). Tool-specific files only point here. Keep it under 200 lines.

# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.

## Start of every session (any tool, any model)

1. Run `node tools/session-end.mjs --start`, `node tools/mine-transcripts.mjs --quiet` and `node tools/lessons.mjs status`, and read `_meta/LESSONS.md`. Every miss in it happened at least once already; do not make it again.
2. Read `_meta/HANDOFF.md`. Its "Resume point" is where the last session stopped, whoever ran it; an "Auto resume point" newer than it means the last session ended without a handoff.
3. Read `CONTEXT.md` to find the stage folder for the task, then that stage's `CONTEXT.md`.
4. Load only what the stage's "Inputs" table names. Do not read whole folders "for context". For anything earlier ("when did we", "why did we"), use the `recall` skill: `node tools/recall.mjs "<words>"`, then open only the lines it points to.

## End of a ticket or session (never mid-ticket)

Run the `handoff` skill, or by hand: rewrite the "Resume point" in `_meta/HANDOFF.md`, add one dated line to `_meta/LOG.md` (tool + model, what changed, what is unverified, next step) and a line to `_meta/TIMELINE.md` for any decision or finished ticket (`node tools/recall.mjs add ...`), then run `node tools/lessons.mjs mine` and encode open lessons with `correct-the-pattern`. If you must stop mid-ticket, the `handoff` skill says how (wip commit plus the exact step). In Claude Code a session-end hook records an auto resume point if you forget.

## Learning from misses (automatic)

- The rule checker, the git hooks and `tools/run-checks.mjs` log every block and failure to `_meta/lessons/` by themselves.
- When you catch a mistake yourself, or a verifier, reviewer or the owner points one out, log it: `node tools/lessons.mjs log agent <short-kind> "<what happened>"` (use `verifier`, `reviewer` or `owner` as the source when that is who found it).
- One confirmed miss is enough: it becomes a lesson at once, with a proposed check. Encode it (a `_config/banned.json` or `_config/boundaries.json` entry, a rule in `tools/check-rules.mjs`, a test, or a new skill), prove it fails on a real example, then `node tools/lessons.mjs resolve <key> "<what now stops it>"`.

## Folder map

- `CONTEXT.md` routes tasks to stages. It holds no rules.
- `stages/0N-name/` one stage per job: `CONTEXT.md` contract (Inputs, Process, Outputs), `references/` (stable rules for that stage), `output/` (what the next stage reads).
- `_config/` project-wide facts: `stack.md`, `conventions.md`.
- `_meta/` state that survives sessions and tools: `HANDOFF.md`, `LOG.md`, `TIMELINE.md` (dated index for recall), `LESSONS.md` (generated), `lessons/` (miss log, proposed checks), `INTERVENTIONS.md`, `decisions/`.
- `_config/checks.json` every check `run-checks` runs (lint, tests, security scans); `_config/routing.json` which model tier builds which kind of ticket; `_config/banned.json` and `_config/boundaries.json` project rules agents add without writing code.
- `setup/questionnaire.md` one-time onboarding (trigger word `setup`).
- The code: `App.js` (entry), `components/` (screens; shared pieces in `components/ui/`), `lib/` (client helpers), `backend/` (FastAPI), `modules/kit-voice/` (native speech module). Tests: `tests/` and `backend/tests/`. `src/` is an empty kit folder.
- `tools/check-rules.mjs` the project's own rule checker.
- `.agents/skills/` project skills in the open SKILL.md format. `.claude/skills/` is a copy for Claude Code. Git ignores both here.

## Commands

- Lint + format: `npx --yes @biomejs/biome@2.6.12 ci .` (JS), `ruff check .` and `ruff format --check .` (Python)
- Tests: `npm test` (app); `python -m pytest backend/tests` (server)
- Every check at once: `node tools/run-checks.mjs` (the pre-push hook runs it too). It includes the app and server tests
- Rule check: `node tools/check-rules.mjs` (also runs in the git hooks and in CI)
- Kit tool tests: `node --test "tools/*.test.mjs"`
- Find earlier work: `node tools/recall.mjs "<words>"`
- Model for a ticket: `node tools/route.mjs pick <kind>` (and `escalate` when its check fails)
- Run locally: `npx expo start` (app); `uvicorn main:app --reload` from `backend/` (server)

## Rules that hold in this project

- Done means proven. Before saying done or fixed, run the check that shows it (test, build, live call, screenshot) and quote the result. Say plainly what you could not verify.
- Facts come from the live source or a cited page, never from estimates. If a number is a proxy or a guess, label it.
- If unsure what something is, or what deleting or changing it affects, ask first and say what it is and what is affected.
- Commands written for the owner must run on Windows PowerShell as written, with real paths and real repo names that you checked.
- Do it yourself when you can (restarts, reloads, re-runs). Hand the owner only what needs their login, key or phone.
- No secrets in files, code, logs or commits. Keys live in `.env` and `.env.local` (app) and `backend/.env` (server), all git-ignored.
- Commits list the owner as the only author: no AI co-author or "Generated with" lines.
- No comments that excuse skipped work (skipped tests, "for now", "temporary"). Fix it or log it in `_meta/HANDOFF.md`.
- When a bug comes back a second time, stop patching: run the `same-bug-twice` skill.
- Small diffs: one ticket per branch and PR. Do not edit code outside the ticket.
- Keep going through reversible work without asking the owner to confirm; stop only before push, merge, deploy, delete, spending money or messaging anyone.
- Take the recommended answer yourself when one option is clearly better, and say so afterwards. Ask the owner only when the options are close or only they can know. This also holds inside skills that say to ask every question or wait for approval of a spec.
- Do not end with a list of problems you could fix. When you find one with a clear fix, fix and prove it in the same session. For a live change, bring it ready and rehearsed, and ask one yes/no question.
- Security is part of done: `security-checklist` at spec and verify; the scans in `_config/checks.json` and CI block a push on any finding.
- Screens go in `components/`, client helpers in `lib/`, server code in `backend/`, and there is one way to do each thing. Copy the existing pattern; if the pattern is wrong, fix it everywhere.
- Before each verification, read `stages/04-verify/references/feature-map.md`; update it when a feature is added or moved.

## Gotchas

- Render deploys from branch `render-hosting`, not `main`, and a push did not start a deploy by itself.
- `android/` is generated and git-ignored. Do not edit it by hand.
- The key in `eas.json` and `.github/workflows/keep-awake.yml` is Supabase's public (anon) key. The rule checker lets anon keys through and still blocks a service_role key.
