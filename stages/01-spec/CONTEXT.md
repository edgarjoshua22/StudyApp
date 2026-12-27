# Stage 01: Spec

Turn an idea into a spec everyone agrees on, before any code.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|---------------|---------------|-----|
| Owner | the request in chat | Full message | What is wanted |
| State | `../../_meta/HANDOFF.md` | "Resume point" | Where things stand |
| Config | `../../_config/stack.md` | Full file | What we build with |

## Process

1. Run the `grill-then-spec` skill: ask the open questions in one numbered round, each with your recommended answer.
2. Look up every fact you can yourself (code, docs, live data) before asking the owner.
3. **[Checkpoint]** Owner confirms the answers.
4. Write the spec: problem, users and user stories, must-haves, out of scope, interfaces and data model the owner decides (including stable identity keys, never names or emails), testing seams, success checks (each one testable). New domain terms go in `_config/glossary.md`. For UI work, offer two or three throwaway prototypes before the spec settles the look. For any app, site or API, apply the `security-checklist` skill: each item that applies becomes a must-have with its check as a success check; each that does not gets one line saying why.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|----------------|---------------|
| 1 | Numbered questions with recommended answers | Answers or "go with yours" |
| 4 | The spec | Approve, change, or cut |

## Audit

| Check | Pass Condition |
|-------|----------------|
| Testable | Every success check names how it will be proven |
| No invented facts | Every number or claim has a source or says "assumed" |
| Security | Every `security-checklist` item is a success check or says why it does not apply |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Spec | `output/[topic-slug]-spec.md` | Markdown |
