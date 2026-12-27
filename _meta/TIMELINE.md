# Timeline

One line per event, newest last: `YYYY-MM-DD | kind | what happened | files`.
Kinds: decision, ticket, bug, release, handoff, session. Search it with `node tools/recall.mjs "<words>"`.

2026-12-28 | decision | Known npm advisories in build tools allowed until the Expo upgrade after 1.0.5 | _config/audit-exceptions.json
2026-12-27 | session | 5 commit(s): Refresh the lessons list; Allow the known npm advisories in build tools, fix checks that print a lot; Update packages with known security problems, no major versions (to 8afd8ce) | _meta/LESSONS.md
2026-12-28 | ticket | Coding kit setup finished: app and server tests run in run-checks and CI | _config/checks.json, _config/stack.md
2026-12-28 | decision | Release the server by merging main into render-hosting, only when the owner approves; APKs are shared directly, Google Play maybe later | _config/stack.md
2026-12-28 | ticket | pypdf and FastAPI updated, 75 known security problems closed | backend/requirements.txt, backend/tests/test_pdf_and_http.py
2026-12-28 | bug | Typed flashcard answers were never graded by the AI, and the setup came back without internet: both fixed | lib/requestHeaders.js, lib/account.js
