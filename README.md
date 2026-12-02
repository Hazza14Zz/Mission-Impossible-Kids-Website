# Mission Impossible - Kids Edition (مهمة المستحيل — العميل الصغير)

Offline, local-only game booth for World Children's Day (Thu 3 Dec 2026, Jeddah). Arabic (default, RTL) and English.
Runs as a standalone app window on Windows. No internet is needed to play, make reports or export data.

## Start
1. Install Node.js 24+ once.
2. Double-click `START_EVENT.bat`. It starts the local server (127.0.0.1:4173 only), prints the volunteer PIN and opens the game fullscreen.
3. Manual: `npm start`, then open http://localhost:4173

## What is inside
- 10 missions (6 digital, 2 volunteer-verified physical, Dual Control for two players, Sound Detective), wheel, agent sessions (AGENT-0001...), team missions.
- Volunteer panel (PIN), admin dashboard (honest empty states), CSV + event PDF, personalised AR/EN PDF reports with certificate.
- Optional Brevo e-mail with local queue; default mode is **mock** (nothing is sent).
- Data lives in `data/` (SQLite). Delete `data/mission.db*` and `data/reports` for a clean start.

## Tests
- `npm test` — unit and integration tests (games, Dual Control simulation, backend, e-mail with mocked HTTP, static i18n/import checks).
- `node tests/e2e/games.mjs ar easy` — plays every game through the real browser UI (needs the server running; use a throw-away `DATA_DIR`).

See `VOLUNTEER_GUIDE_AR.md`, `VOLUNTEER_GUIDE_EN.md`, `BREVO_SETUP.md`, `PRIVACY.md`, `DESIGN_SYSTEM.md`, `QUALITY_ASSURANCE.md`.
