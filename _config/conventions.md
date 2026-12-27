# Conventions

- Names: `lowercase-with-hyphens` for folders and docs, stage folders zero-padded `01-`.
- Python: ruff (lint + format), config in `ruff.toml`.
- JS/TS: Biome (lint + format), config in `biome.json`.
- Branches: `feat/...`, `fix/...`; PR into `main`; CI must pass.
- Commits: plain sentence, owner is the only author.
- Comments: only for a "why" the code cannot say. No TODO without a `_meta/HANDOFF.md` line.
- Secrets: never in the repo; `.env*` is git-ignored and unreadable to Claude Code by settings.
