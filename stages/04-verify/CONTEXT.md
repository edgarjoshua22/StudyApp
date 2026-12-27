# Stage 04: Verify

Prove it works the way the owner will use it, or find out that it does not.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|---------------|---------------|-----|
| Stage 01 | `../01-spec/output/[topic-slug]-spec.md` | "Success checks" | What to prove |
| Stage 03 | `../03-build/output/[topic-slug]-build-notes.md` | Full file | What changed |
| Reference | `references/feature-map.md` | The features touched | How to reach each feature in the running app |

## Process

1. Run the `prove-it-works` skill against every success check.
2. UI: run `ui-polish-check` at phone, tablet and desktop widths, in Chromium and WebKit if the app is web.
3. Live systems: call the real endpoint or read the real sheet/inbox, not a cached copy.
4. Security: verify every `security-checklist` success check from the spec with quoted output; `node tools/run-checks.mjs` must pass its npm-audit, pip-audit and semgrep scans.
5. Do one "break it" pass: wrong input, empty data, slow network, double clicks, phone width.
6. Log each failure: `node tools/lessons.mjs log verifier <kind> "<what failed>"`. Each problem the owner should fix later becomes a new ticket in `../02-plan/output/`.
7. Have the `reviewer` agent (or a fresh session) review the branch. Fix what it finds, then have it review the fixes.
8. Write the report with failures included.
9. **[Checkpoint]** Owner decides ship, fix or cut.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|----------------|---------------|
| 8 | Pass/fail per check with evidence | Ship, fix or cut |

## Audit

| Check | Pass Condition |
|-------|----------------|
| Evidence | Each "pass" quotes output, a screenshot path or a URL |
| Honest gaps | Anything not tested is listed as not tested |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Verify report | `output/[topic-slug]-verify.md` | Markdown, screenshots beside it |
