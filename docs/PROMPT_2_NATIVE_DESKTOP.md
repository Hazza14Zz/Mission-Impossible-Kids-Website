# Prompt 2 (user) - final decision: native Python/PySide6 Windows desktop app

Summary of the user's instruction (event: 3 Dec 2026). Full requirements, in short:
- Convert the existing app into a standalone Windows desktop app: Python + PySide6 + QWebEngineView showing the existing frontend; backend managed internally (no terminal, loopback only, health check, recovery screen, port-conflict/single-instance handling, clean shutdown).
- Splash, icon, fullscreen by default, F11 toggle, PIN-protected volunteer exit; no browser chrome.
- Package with PyInstaller/pyside6-deploy as one-folder: dist/MissionImpossible/MissionImpossible.exe + portable ZIP; no Python/Node needed on the target; include licence notices; test the packaged EXE (also from a path with spaces, offline).
- All 10 challenges integrated (no Don't Touch). Dual Control is top priority (fast, fun, two controllers; P1 speed, P2 steering).
- Test Gamepad API inside Qt WebEngine; else native SDL/XInput adapter via a narrow bridge; keyboard fallback W/S and Left/Right; diagnostics screen; never claim physical verification without real hardware.
- Finish tests: AR/EN medium+hard, Dual browser + desktop tests, mocked gamepad, wheel alignment, language switch mid-game, refresh/restart recovery, 50-session soak, offline, email queue/duplicates; measure FPS/startup/size.
- Visual QA at 1280x720, 1366x768, 1920x1080, 1920x1200 AR/EN; 200-DPI PDF inspection; settings area; production data in %LOCALAPPDATA%\MissionImpossible (clean DB, back up test data); repo secret audit (public repo, do not change visibility); Brevo sender name configurable ("العميل الصغير | Mission Impossible"), live email disabled until authorised; independent Codex review via ClaudeX if available.
- Deliverables: EXE, portable folder + ZIP, icon, source, docs (README, volunteer guides AR/EN, troubleshooting, BREVO_SETUP, DESIGN_SYSTEM, QUALITY_ASSURANCE), START_EVENT.bat kept as fallback.
- Final report must state implemented / tested / visually inspected / physically verified / unverified separately, with numbers.
