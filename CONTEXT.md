# Task routing

Routing only. Rules live in `AGENTS.md` and `_config/`.

| Task | Go to | Load first |
|------|-------|-----------|
| New feature or change of scope | `stages/01-spec/CONTEXT.md` | `_meta/HANDOFF.md` |
| Break a spec into tickets | `stages/02-plan/CONTEXT.md` | `stages/01-spec/output/` |
| Write or fix code | `stages/03-build/CONTEXT.md` | the ticket in `stages/02-plan/output/` |
| Prove it works | `stages/04-verify/CONTEXT.md` | `stages/03-build/output/` |
| Release, deploy, hand to client | `stages/05-ship/CONTEXT.md` | `stages/04-verify/output/` |
| A bug that came back | `same-bug-twice` skill | `_meta/LOG.md` |
| Small, obvious change (one file, no design question) | `stages/03-build/CONTEXT.md`, then 04 | the file |
| Open lessons to encode | `correct-the-pattern` skill | `_meta/lessons/proposed-checks.md` |
| What did we do or decide earlier | `recall` skill | `_meta/TIMELINE.md` via `node tools/recall.mjs` |
| Two or more tickets ready to build | `swarm` skill | `stages/02-plan/output/` |

## Triggers

- `setup`: answer `setup/questionnaire.md`, then fill every double-brace marker in the `.md` files, or delete it if it does not apply yet. Turn on the `tests` check in `_config/checks.json` and add the same command to `.github/workflows/ci.yml`; with no tests planned, delete that check. Done when this prints nothing: `git grep --untracked -nE '\{\{[^ ]' -- '*.md' _config/checks.json ':!stages/*/output'`
- `status`: list each stage and whether its `output/` holds anything besides `.gitkeep`, then print the HANDOFF resume point.

## What to load

| Load these | Do NOT load |
|-----------|-------------|
| The current stage's CONTEXT.md and the files its Inputs table names | Other stages' references, `_meta/decisions/` unless a stage names one, `node_modules/`, build output |
