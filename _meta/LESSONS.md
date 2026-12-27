# Lessons

Written by `node tools/lessons.mjs mine` from `_meta/lessons/events.jsonl`. Do not edit by hand.
Every agent reads this at the start of a session. A lesson is any confirmed miss, from its first time.

| Status | Key | Times | Last | What to do |
|--------|-----|-------|------|------------|
| open | `agent:incomplete-check` | 1 | 2026-12-27 | Repeated agent finding `incomplete-check`. Write a check that fails on it (a rule in tools/check-rules.mjs whose message names the fix, or a test), prove it fails on one of the examples below, then run `node tools/lessons.mjs resolve agent:incomplete-check "<what now stops it>"`. |
| open | `owner:asks-too-often` | 1 | 2026-12-27 | You (the owner) had to step in (`asks-too-often`). One time is enough to act. Read the examples in proposed-checks.md, find the shared cause, and encode it (rule, test, banned.json entry or AGENTS.md gotcha) with correct-the-pattern. |
| guarded | `check-rules:no-god-files` | 3 | 2026-12-27 | A check already blocks `no-god-files`: write it right the first time. |
| guarded | `check-rules:no-secrets` | 2 | 2026-12-27 | A check already blocks `no-secrets`: write it right the first time. |
| guarded | `checks:biome` | 1 | 2026-12-27 | A check already blocks `biome`: write it right the first time. |

1 closed lesson(s) are kept in `_meta/lessons/events.jsonl`.
