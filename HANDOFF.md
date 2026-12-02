# HANDOFF - read this first (written 2026-12-02, laptop being turned off)

Event: 3 Dec 2026. User wants a native Windows desktop app (Python + PySide6 + Qt WebEngine) wrapping the existing offline web app. Full requirements: docs/PROMPT_2_NATIVE_DESKTOP.md (and docs/ORIGINAL_PROMPT.md). Repo rules: CLAUDE.md, rules.md (GitHub account h, commit+push after every prompt on branch build/mission-impossible).

## How to continue after the user launches the app
1. User double-clicks `RUN_DESKTOP_DEV.bat` (starts the desktop app windowed with debug port 9333 and a throw-away data dir in %TEMP%\mi_gui_test).
2. Probe it: `node tests/e2e/desktop_probe.mjs` (attaches via raw CDP, not Playwright - Playwright cannot attach to Qt WebEngine).
3. Run game suite inside the real app: `set MI_CDP_PORT=9333 && node tests/e2e/games.mjs ar easy` (also `en`, `medium`, `hard`). tests/e2e/cdp.mjs is a Playwright-like shim.
4. Stop only that app with `sh tests/stop_app.sh <data-dir>` (uses data-dir/app.pid). DO NOT enumerate or broad-kill processes (python.exe/node.exe) - the permission classifier denies it.

## DONE (all committed)
- Backend additions: DPAPI-protected secrets (backend/secrets.js, /api/secrets), sender_name/email_live/volume/default_difficulty settings, backup, export-reports, protected reset (type RESET, auto-backup), DB + reports under DATA_DIR, PDF via Qt service when MI_PDF_SERVICE is set. 53 unit/integration tests pass (`npm test`) + 8 python tests (`python -m unittest discover -s tests/desktop`).
- Desktop app source in desktop/: mi_app/{app,window,backend,pdfservice,xinput,paths}.py, inject/native.js (gamepad merge + QWebChannel bridge `window.miNative`), make_icon.py, build.py (PyInstaller one-folder + ZIP + licences), icon/mission.ico.
- Verified from source: `python desktop/main.py --self-test --data-dir <tmp>` -> backend ready 0.6 s, Qt printToPdf OK (A4, Arabic shaping fine, 200-DPI inspected), no orphan node.exe. Window loads real app, bridge works, native flag true. XInput adapter unit-tested (no hardware).
- Docs written: TROUBLESHOOTING.md, THIRD_PARTY_LICENSES.md, BREVO_SETUP, PRIVACY, volunteer guides AR/EN, README (needs desktop update).

## IN PROGRESS / KNOWN ISSUE
- Desktop-app game run (ar easy): reverse PASS, secret PASS, detective PASS, **glitch FAIL inside desktop app only** (passes in standalone Chromium). Result was status fail with correct-looking driver. Investigate: tests/e2e/games.mjs glitch driver picks the button whose computed background-color equals `.gl-word` color; check whether that mismatches in Qt WebEngine, or real app bug (click position / render). Remaining cases of that run were not seen (log: QA/desktop_games_ar_easy.log if it exists).

## TODO (priority order)
1. Fix glitch desktop issue; finish 17/17 AR+EN easy inside desktop app; then medium+hard AR/EN (standalone and desktop).
2. Build the EXE: `python desktop/build.py` -> dist/MissionImpossible/MissionImpossible.exe + dist/MissionImpossible_Portable.zip. Test the packaged exe (startup time, no terminal, no orphan processes via netstat/pid file, from a path with spaces, offline).
3. Frontend: settings screen additions (volume, fullscreen via miNative, default difficulty, Brevo key/sender/sender name/live toggle via /api/secrets, backup, export reports, reset, data folder, app version, controller diagnostics) ; main.js fullscreen button -> miNative.toggleFullscreen when present; toast on `mi-native-download` event.
4. Dual Control: browser tests with mocked getGamepads (separation, disconnect pause, reconnect, keyboard W/S + arrows), measure FPS, review fun/visuals (crash animations, moving obstacles, gates); desktop test.
5. Other tests: wheel alignment, language switch mid-game, refresh persistence, restart recovery, 50-session soak (memory/timers/duplicates), offline, email queue/duplicates; screenshots 1280x720, 1366x768, 1920x1080, 1920x1200 AR/EN inspected; PDFs at 200 DPI (tests/pdf_render.py).
6. Repo security audit (git history/tracked files for secrets/PII; do NOT change repo visibility), clean production DB (user's old test data backed up at ../MI_test_data_backup/data_pre_desktop; real data dir will be %LOCALAPPDATA%\MissionImpossible), DESIGN_SYSTEM.md, QUALITY_ASSURANCE.md, README update, independent review via ClaudeX/Codex if available.
7. Final report format: see docs/PROMPT_2_NATIVE_DESKTOP.md section 19 (distinguish implemented/tested/visually inspected/physically verified/unverified). Honest limits: real Brevo never called; no physical controllers tested.
