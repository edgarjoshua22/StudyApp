# Session log

One line per session, newest last. Format:
`YYYY-MM-DD HH:MM | tool / model | what changed | unverified | next`
2026-12-28 03:19 | Claude Code / Opus 5.6 | merged the coding kit into AGENTS.md, .claude/settings.json and .gitignore | hooks not seen firing in a live session | owner reviews the diff, then the setup step
2026-12-28 03:28 | Claude Code / Opus 5.6 | branch lint-cleanup: kit committed, code formatted, lint and rule errors fixed, keep-awake workflow fixed | not run on a phone, hooks not seen firing | npm audit ticket, then the 1.0.5 design
2026-12-28 03:36 | Claude Code / Opus 5.6 | branch dependency-fixes: npm audit fix without --force, 32 findings to 13, no critical left | not run on a phone | owner decides on the 5 high findings that need an Expo upgrade
2026-12-28 03:43 | Claude Code / Opus 5.6 | branch dependency-fixes: npm audit exceptions by advisory, run-checks no longer cuts off loud checks | CI, semgrep and the Python audit never run yet | design for 1.0.5 items 1, 4, 5, 10, 11, 12
2026-12-27 19:50 | auto (session end) | 0 file(s) not committed, last commit 8afd8ce | not checked | read the Auto resume point in _meta/HANDOFF.md
2026-12-28 03:58 | Claude Code / Opus 5.6 | branch dependency-fixes pushed at 8afd8ce; setup done: test checks, stack.md, feature map, CI test steps | CI steps not run on GitHub, feature map not checked on a phone | pull request into main, then the 1.0.5 design
2026-12-28 04:12 | Claude Code / Opus 5.6 | Python audit pointed at backend/requirements.txt, APK build scripts copied into scripts/, git cleanup fixed for exFAT | copied scripts not run as a full build, CI not run | owner decides on the pypdf and starlette updates
2026-12-28 04:22 | Claude Code / Opus 5.6 | branch fix/python-security-updates: pypdf 7.2.0, FastAPI 0.169.0, 6 new server tests | not run in Docker, not deployed | fix the flashcard answer grading request, then the 1.0.5 design
2026-12-28 04:30 | Claude Code / Opus 5.6 | branch fix/flashcard-grading: AI grading of typed answers, no repeated setup without internet; PC packages updated | not run on a phone | the 1.0.5 design
2026-12-28 04:49 | Claude Code / Opus 5.6 | pull request 1: Semgrep command fixed for Windows, server container no longer runs as root, .env kept out of local images | not run on a phone, not deployed | owner merges, then the 1.0.5 design
2026-12-27 20:50 | auto (session end) | 0 file(s) not committed, last commit 4abb925 | not checked | read the Auto resume point in _meta/HANDOFF.md
2026-12-28 06:04 | Claude Code / Opus 5.6 | 1.0.5 T1-T8 on feat/guided-lessons, not pushed | no lesson from the real AI, no real phone, SQL not run | T9: owner makes one real lesson with backend/try_lesson.py
2026-12-28 06:37 | Claude Code / Opus 5.6 | 1.0.5 released: SQL, merge, server deploy, APK | no real AI lesson read, no real phone | owner tests the APK
