# Stack

- Languages: JavaScript (app), Python 3.12 (server, from `backend/Dockerfile`; the owner's machine has 3.13), Kotlin (`modules/kit-voice`), SQL (`backend/sql/`)
- Frameworks: Expo 54, React Native 0.81, React 19.1 and React Navigation 7 (app); FastAPI with gunicorn and uvicorn (server)
- Data: Supabase (sign-in, Postgres, file storage in the `handouts` bucket). Redis cache is optional: used only when `REDIS_URL` is set, and `render.yaml` does not set it
- AI: Google Gemini through `google-genai`. Model order is in `backend/llm.py`; embeddings use `gemini-embedding-001`. Kit's voice is made on the phone with sherpa-onnx
- Error tracking: Sentry (app and server), each only when its DSN is set
- Automation: `.github/workflows/keep-awake.yml` pings Supabase every 3 days. It runs only from the default branch
- Hosting / deploy: Render free plan, Docker, Singapore (`render.yaml`, service `studyapp-api`)
- CI: GitHub Actions (`.github/workflows/ci.yml`), on pull requests and on pushes to `main`
- Owner's machine: Windows 11, PowerShell, projects on D:

## Deploy

Every step here is stop-and-ask.

- Server: Render deploys from branch `render-hosting`, not `main`. A push did not start a deploy by itself: the last one was started by hand. Health check: `/health`
- Android app: raise `version` and `versionCode` in `app.json`, then run the two build scripts, which are on the owner's machine and not in the repo:
  1. `powershell -ExecutionPolicy Bypass -File D:\DevCache\tmp\build-studyapp.ps1` (release build, with the settings of the `preview` profile in `eas.json`)
  2. `package-studyapp.sh <version>` in the same folder, run with Git Bash. APKs go to `D:\StudyApp-builds`
- Database: SQL files are in `backend/sql/`. No migration tool is set up in the repo

## Autonomy

From `AGENTS.md`: agents work alone on reversible steps (edits, tests, branches, local commits) and stop before the steps below.

## Stop-and-ask

Push, merge, deploy, service restarts, live data or live settings changes, deleting anything, spending money, messaging anyone.
