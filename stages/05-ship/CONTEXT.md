# Stage 05: Ship

Release only what stage 04 proved.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|---------------|---------------|-----|
| Stage 04 | `../04-verify/output/[topic-slug]-verify.md` | Full file | The only claims we may make |
| Config | `../../_config/stack.md` | "Deploy" | How to release |

## Process

1. Open a pull request; CI must be green (lint, tests, `check-rules`).
2. **[Checkpoint]** Owner approves the merge and the deploy. Deploys, merges and service restarts are stop-and-ask unless `_config/stack.md` says otherwise.
3. After deploy, check the live URL or service yourself and quote what you saw.
4. If a client gets an update, write it with `chat-ready-report`.
5. Update `_meta/HANDOFF.md` with live state only.
6. Delete or archive the finished spec and tickets for this topic, so later sessions are not misled by stale plans. Keep decisions in `_meta/decisions/`.
7. End of a phase: run the `intervention-miner` agent (or `correct-the-pattern`) on `_meta/lessons/proposed-checks.md`.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|----------------|---------------|
| 1 | PR link, CI result, verify summary | Merge and deploy, or wait |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Release note | `output/[topic-slug]-release.md` | Markdown |
