# Session log

One line per session, newest last. Format:
`YYYY-MM-DD HH:MM | tool / model | what changed | unverified | next`
2026-12-28 03:19 | Claude Code / Opus 5.6 | merged the coding kit into AGENTS.md, .claude/settings.json and .gitignore | hooks not seen firing in a live session | owner reviews the diff, then the setup step
2026-12-28 03:28 | Claude Code / Opus 5.6 | branch lint-cleanup: kit committed, code formatted, lint and rule errors fixed, keep-awake workflow fixed | not run on a phone, hooks not seen firing | npm audit ticket, then the 1.0.5 design
2026-12-28 03:36 | Claude Code / Opus 5.6 | branch dependency-fixes: npm audit fix without --force, 32 findings to 13, no critical left | not run on a phone | owner decides on the 5 high findings that need an Expo upgrade
