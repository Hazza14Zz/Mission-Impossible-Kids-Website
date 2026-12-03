# Progress / handoff (update at every commit)

Event: World Children's Day, Thu 3 Dec 2026, Jeddah. Full spec: docs/ORIGINAL_PROMPT.md.
Follow-up user instructions after the first prompt:
1. "I give you all permissions to use any skill."
2. Build it as a computer app; if too deep, a web app is fine but it MUST be offline (saved in the global CLAUDE.md). Decision: web app + START_EVENT.bat standalone window.
3. Commit/push everything to a new public GitHub repo (account h) after each prompt, using a branch; record this workflow in CLAUDE.md; include the original prompt and progress here.

## Done
- Pure game logic (games/*), Dual Control deterministic simulation + solvability bot, inputmap (P1 speed only, P2 steering only).
- Backend (Node http on 127.0.0.1:4173, node:sqlite): agents, sessions, teams, attempts (idempotent), audit, reports (offline PDF via local Chromium), Brevo adapter + mock mode + queue, admin stats, CSV, purge.
- Frontend: all screens (attract, start, wheel, mission shell, 10 games, controllers, team, session, report, volunteer, admin, settings), strings AR/EN, app.css.
- Tests: 48 unit/integration pass (`npm test`); static import/i18n test; Playwright game runner `tests/e2e/games.mjs` — AR easy: 17/17 pass, 0 browser errors. EN easy: 17/17 pass, 0 browser errors.
- START_EVENT.bat, README, volunteer guides AR/EN, BREVO_SETUP, PRIVACY, .env.example.

## Remaining
- Run e2e for EN and medium/hard (use a throw-away DATA_DIR; clean data/ before the event).
- Dual Control browser tests with mocked navigator.getGamepads (separation, disconnect pause, reconnect, keyboard fallback); wheel alignment; language switch mid-game; refresh persistence; duplicate submit; offline report; email mock flow; FPS measurement.
- tests/seed_test_data.mjs; screenshots AR/EN at 1280x720, 1366x768, 1920x1080, 1920x1200 and visual inspection; PDF pages at 200 DPI.
- Docs: DESIGN_SYSTEM.md, QUALITY_ASSURANCE.md. Optional independent review (ClaudeX/Codex) if available.
- Final answer in the format required by the original prompt.

## Honest limits
- Real Brevo never called (mocked HTTP only). Physical controllers never tested (mocked Gamepad data only). Debug handle window.__game exists in game screens for tests.

## 2026-12-02 (late) — fixes after user feedback "controller not working, Home missing"
- Labelled Home + Back buttons in the top bar on every screen; Home in the in-game bar and on the result screen.
- `frontend/js/padnav.js`: controller menu navigation everywhere (D-pad/stick = move focus, A/Start = press, B = back/close). Off while Dual Control is driving, on the controller-setup screen, and in games that read the pad themselves.
- Dual Control auto-assigns connected pads (`pads.autoAssign`); a stale assignment falls back to keyboard instead of blocking; A/Start on any pad starts the race.
- Backend static cache changed max-age=3600 -> no-cache (old JS was being served after updates).
- Tests: tests/e2e/padnav_desktop.mjs 11/11 AR+EN, dual_desktop ar medium 19/19, unit 53/53. All pads SIMULATED via the native bridge; no physical controller tested.

## 2026-12-02 (night) — Reverse Brain redesigned, live e-mail tested
- Reverse Brain is now "do the opposite" (games/reverse.js): arrow/word shown, press the OPPOSITE; hard adds a GREEN card = same way (rule switching). Old reversed-maze kept in games/maze.js but unused by the screen.
- Fixed: feedback CSS class collided with the ▶ button class; test tool now emulates window focus (a blurred window auto-pauses games).
- Brevo: key stored only via DPAPI secrets in the data folder (never in git); verified sender hazzatiger2023@gmail.com; live mode on. A real report e-mail with PDF was sent and Brevo reported "delivered".
- Brevo blocks unknown IPs unless "authorised IPs" is disabled in the Brevo account — must be off for the venue network.
- Tests: unit 56/56; games EN medium 18/18; reverse AR easy/medium/hard win+fail all pass.

## 2026-12-02 (late night) — fresh start for the event
- All databases reset (event %LOCALAPPDATA%\MissionImpossible, web data/, test copy) with backups; first child = AGENT-0001. Brevo key + settings kept.
- New START_DESKTOP_APP.bat = event launcher (fullscreen, real data, no debug port). RUN_DESKTOP_DEV.bat is for tests only.
- --self-test now uses a throw-away data folder (it used to leave a test agent in the event DB).

## 2026-12-03 - built EXE
- dist/MissionImpossible/MissionImpossible.exe (+ dist/MissionImpossible_Portable.zip) built from latest code; fixed frozen-build icon/inject paths (self-test failed before). EXE: 18/18 games AR medium, padnav 11/11, dual easy all pass (simulated pads).
- START_EXE_APP.bat launches it with the real event data.

## Controller freedom + "My settings" page
- padnav.js: movement now measures edge-to-edge gaps and weights sideways offset less when buttons overlap in the perpendicular axis, so D-pad/stick reaches the neighbouring button directly (diagonal stick moves along the stronger axis). A new screen starts with no top-bar button focused.
- New `#/prefs` page (top-bar ⚙, no PIN): language, sound on/off + volume, reduce motion, high contrast, no timers, controller menu speed (slow/normal/fast), fullscreen, controller setup, restore defaults. Saved per device in localStorage `mi.prefs` and overrides the event settings (`eff()` in state.js). Buttons only, so it is usable with a pad. Volunteer event settings moved behind the 🔒 button (or the link on this page).
- Verified in the desktop app with SIMULATED pads (not physical): padnav 11/11, unit tests pass, screenshot QA/screenshots/prefs_ar.png.

## PDF report: clipping fix + language option
- Reproduced "cut" reports: the agent report was a fixed 297 mm page with overflow:hidden, so with 8-10 missions the table ran into the footer and "Areas practised" + the thank-you box were clipped (QA/pdf_final/BEFORE_fix_clipped_AR.pdf). Fix in backend/reportHtml.js: `.page.flow` (no clipping), `dense`/`tight` compact modes for >6 / 10 missions, rows never split, footer in flow. All 10 missions now fit on one page + certificate in AR and EN (QA/pdf_final/Report_10_missions_*.pdf, copy on the Desktop in Mission_Impossible_Sample_Reports).
- Arabic shaping: checked with MuPDF and the app's own Chromium PDF viewer at 200 DPI: letters are joined, fonts embedded (Type0 TrueType subsets). Could not reproduce disconnected letters; if another viewer shows them, tell us which one.
- Report screen: selector Arabic / English / Both (generate, preview, download per language, e-mail sends one message per chosen language). Strings rp_both_short, rp_langs.

## Player name at agent creation
- Create-agent screen now has an open "Player name" field (no collapsed box), max 30 chars, with a parent-agreement tick (the name is only saved with it; typing a name without the tick shows a red hint and blocks creation). Name shows next to the agent ID in the top bar, in the report ("Player name"/"اسم اللاعب") and on the certificate. Privacy notice text updated. Tested in the desktop app (simulated UI, QA/screenshots/start_name_ar.png).
- On-screen keyboard (frontend/js/osk.js): ⌨ button next to the player-name field, and A on that field with a pad opens it. Arabic + English layouts, shift, space, backspace, clear, Done; works with touch, mouse and pad (D-pad moves, A types, B closes). Verified in the desktop app with SIMULATED pad input: typed Arabic and English, closed with B; padnav 11/11 still passes; the name and "اسم اللاعب" label render correctly in the AR report (QA/pdf_final/NAME_AGENT-0001_*.pdf).

## 2026-12-03 - moved to another Claude profile
- Old session 32005d93-790d-4c68-a559-62a56cda83af (transcript, tool results, file history, session-env) copied from ~/.claude-a to ~/.claude. Originals kept. Transcripts stay outside this repo.
- State at handoff: working tree clean and in sync with origin. The .exe has NOT been rebuilt since the controller/settings, PDF, player-name and on-screen-keyboard changes; START_DESKTOP_APP.bat runs the current source. Rebuild with `python desktop/build.py`.

## Phone as controller via QR code: built, then REMOVED (3 Dec 2026)
- Commit ed23c1e added it; physical controllers were found, so the phone parts were taken out again (server, phone page, QR UI, firewall .bat, tests).
- Kept from that commit: .gitignore for __pycache__/*.pyc; padnav `primary()` never starts on in-game Home/top bar; Dual Control `center()` only rewrites the overlay when it changes.
- Dual Control controller flow fixed afterwards: B on any working pad exits the "controller disconnected" screen (menu navigation is off there); the disconnect overlay is no longer redrawn every frame after reconnect; A on a focused "Controller setup" button no longer also starts the run; the 0.5 s "sticks centred" wait after a reconnect is in seconds, not frames.
- English privacy note no longer says "we do not ask for a child's name" (the name is optional with parent agreement).
- EXE rebuilt 3 Dec 18:36 with all of the above (self-test + padnav + review_fixes pass on the EXE).
- Game-logic review fixes (3 Dec): Glitch "Shape helper" no longer leaves an old countdown running (it could auto-fail later questions); Sound's volunteer "show the sound" works with a pad's A (shows 3 s); Memory seconds clamped 2..30; Dual Control "no timers" now really has no time limit; hard-level robot chaser waits 2 s after GO; detective hint tells pad users to pick an answer from the buttons; a dialog on top of Dual Control (e.g. "leave the mission?") is always pad-driven. Check: tests/e2e/review_fixes.mjs (Glitch timer case only exercised on a level without a timer).

## 3 Dec 2026 (evening): 7 missions, fresh data
- Removed from the booth: Impossible Tower, Mini Engineer, Sound Detective (games/missions.js now lists 7; backend still accepts the old ids; reports skip them). The spin wheel stays the main way to get a mission (7 segments); "Choose a mission" no longer needs the volunteer PIN.
- Event data reset (42 test agents, 19 attempts, 18 reports, 3 e-mail jobs) with a backup in %LOCALAPPDATA%\MissionImpossible\backups\before_reset_2026-12-03T15-48-*.db; settings, Brevo key and PIN kept. First child = AGENT-0001.
- EXE rebuilt; desktop shortcut renamed "Mission Impossible". Tests on the EXE: tests/e2e/wheel7_desktop.mjs 5/5 (ar+en), padnav 11/11, unit 56/56.
