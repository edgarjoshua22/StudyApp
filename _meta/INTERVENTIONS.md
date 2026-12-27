# Interventions

Each time the owner has to correct, redirect, repeat an instruction, or report something broken after "done", add a row.
When the same class shows up twice, run the `correct-the-pattern` skill and fill "Encoded as".

| Date | Tool / model | Class | What the owner said (verbatim) | Root cause | Encoded as (lint / test / hook / AGENTS.md line) |
|------|--------------|-------|-------------------------------|------------|-----------------------------------------------|
| 2026-12-28 | Claude Code / Opus 5.6 | asks too often | "dont ask for me every single time, just do it" | Ended turns with a question before reversible work on a local branch | Already a rule in AGENTS.md ("Keep going through reversible work"); it was not followed |
| 2026-12-28 | Claude Code / Opus 5.6 | asks too often | "dont ask me again for things you have high recommendation for" | Asked 14 design questions because the spec skill says to ask every open question, although most had one clear answer | AGENTS.md line "Take the recommended answer yourself", which also covers skills |
| 2026-12-28 | Claude Code / Opus 5.6 | leaves work open | "why are you leaving things open, do it, dont wait for me" | Reported that students could edit their own XP and only recommended fixing it | Fixed live; AGENTS.md line "Do not end with a list of problems you could fix" |
