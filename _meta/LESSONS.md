# Lessons

Written by `node tools/lessons.mjs mine` from `_meta/lessons/events.jsonl`. Do not edit by hand.
Every agent reads this at the start of a session. A lesson is any confirmed miss, from its first time.

| Status | Key | Times | Last | What to do |
|--------|-----|-------|------|------------|
| open | `agent:incomplete-check` | 1 | 2026-12-27 | Repeated agent finding `incomplete-check`. Write a check that fails on it (a rule in tools/check-rules.mjs whose message names the fix, or a test), prove it fails on one of the examples below, then run `node tools/lessons.mjs resolve agent:incomplete-check "<what now stops it>"`. |
| guarded | `check-rules:no-god-files` | 3 | 2026-12-27 | A check already blocks `no-god-files`: write it right the first time. |
| guarded | `check-rules:no-secrets` | 2 | 2026-12-27 | A check already blocks `no-secrets`: write it right the first time. |
| guarded | `checks:biome` | 1 | 2026-12-27 | A check already blocks `biome`: write it right the first time. |
