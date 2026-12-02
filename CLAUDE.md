@rules.md

# Guidelines for this project
- After EVERY user prompt: stage and commit all changes (git add -A; commit message ends with "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"), then push. Work happens on branch `build/mission-impossible`; main is the stable base.
- Push only after `git remote -v` shows the alias `github-h` (SSH only, never https). Never commit data/, .env, PINs or API keys.
- Keep docs/PROGRESS.md current at each commit so another model can take over. The original prompt is in docs/ORIGINAL_PROMPT.md.
- The app must work fully offline (see rules.md). It is a web app run in a standalone window via START_EVENT.bat.
- Honesty: never claim real Brevo delivery or physical-controller tests unless actually performed; never fabricate test results.
