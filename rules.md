# Project rules

## Chosen accounts
- GitHub: h (gh-h, github-h)

## Offline rule (global guideline)
- This project is a web app packaged as a Windows app window (START_EVENT.bat). It MUST work fully offline: no CDN assets, bundle everything locally. Online features (e-mail) must queue and retry, never block.

## Workflow
- Stage and commit all changes after each user prompt, on branch `build/mission-impossible`; push to the remote (git@github-h:Hazza14Zz/Mission-Impossible-Kids-Website.git).
- Never commit data/, .env, PINs, API keys or screenshots containing credentials.
