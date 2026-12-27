# Lessons

Written by `node tools/lessons.mjs mine` from `_meta/lessons/events.jsonl`. Do not edit by hand.
Every agent reads this at the start of a session. A lesson is any confirmed miss, from its first time.

| Status | Key | Times | Last | What to do |
|--------|-----|-------|------|------------|
| guarded | `check-rules:no-god-files` | 5 | 2026-12-27 | A check already blocks `no-god-files`: write it right the first time. |
| guarded | `check-rules:no-secrets` | 2 | 2026-12-27 | A check already blocks `no-secrets`: write it right the first time. |
| guarded | `checks:biome` | 1 | 2026-12-27 | A check already blocks `biome`: write it right the first time. |

3 closed lesson(s) are kept in `_meta/lessons/events.jsonl`.
