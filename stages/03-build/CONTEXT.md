# Stage 03: Build

One ticket at a time, test first where a test can exist.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|---------------|---------------|-----|
| Stage 02 | `../02-plan/output/[topic-slug]-tickets.md` | The current ticket only | Scope |
| Config | `../../_config/conventions.md` | Full file | Code style |
| Code | `../../src/`, `../../tests/` | Files the ticket names | The work |

## Process

1. Branch from `main`: `feat/[ticket-slug]` or `fix/[ticket-slug]`.
2. Write the failing test or check first, then the code. Run that one test directly while it is meant to fail; `run-checks` logs every failure as a miss. If the owner wants to review, show the tests before the code.
3. Run `node tools/run-checks.mjs` (lint, tests, rules). Fix, do not silence. Tests go through public interfaces at the agreed seams; no tautological tests that only restate the code.
4. Commit with a plain message. Owner is the only author.
5. Note in `output/[topic-slug]-build-notes.md` what changed and what is still unproven.

## Audit

| Check | Pass Condition |
|-------|----------------|
| Rules clean | `node tools/check-rules.mjs` exits 0 |
| Tests | New behaviour has a test, or the notes say why not |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Code | `../../src/`, `../../tests/` | Source |
| Build notes | `output/[topic-slug]-build-notes.md` | Markdown |
