# Setup questionnaire

Answer all at once. The agent fills every double-brace marker from these answers, derives what it can from the code, and does not ask again.

1. Project name and one-line purpose?
2. Client or personal? If client: how do they read updates (WhatsApp, email, dashboard)?
3. Languages and frameworks?
4. Lint, test and run commands (or "use the kit defaults")?
5. Where do secrets live on your machine?
6. Your shell for commands you run yourself (default: Windows PowerShell)?
7. Which steps are stop-and-ask (default: merges, deploys, service restarts, live data writes, deletes)?
8. Anything an agent must never do here?
9. Where do tickets live (markdown in stages/02-plan/output, GitHub issues, Linear, Jira)? Labels to use (default: needs-triage, needs-info, ready-for-agent, ready-for-human)?
10. Default autonomy for agents here (suggest only, edit with review, or unattended)?
