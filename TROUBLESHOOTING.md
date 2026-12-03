# Emergency troubleshooting / حل المشاكل السريع

Normal start: double-click `START_DESKTOP_APP.bat` (or `MissionImpossible.exe` if a build exists). Nothing else is needed (no browser, no terminal, no internet).

| Problem / المشكلة | What to do / الحل |
|---|---|
| Red "Could not start" screen | Press **Retry**. If it repeats, press **Open logs** and send `app.log` and `backend.log`. If it still fails, close the app and run `EMERGENCY_START_WEBSITE.bat` (needs Node.js; opens the website version). |
| "Already running" message | The game is already open (maybe minimised). Look in the taskbar. If you cannot see it, sign out of Windows or restart the laptop. |
| Cannot leave fullscreen | Press **F11** and enter the volunteer PIN. **Ctrl+Shift+V** opens the volunteer panel (PIN). **Ctrl+Q** or Alt+F4 also asks for the PIN. |
| Forgot the PIN | Open `%LOCALAPPDATA%\MissionImpossible\VOLUNTEER_PIN.txt` in Notepad. |
| A controller is not detected | Plug it in, press any button, open Volunteer → Controller setup. Xbox-style controllers use the native adapter; other pads use the browser's own detection. Try another USB port. Keyboard always works: Player 1 = W / S, Player 2 = ← / →. |
| Game paused: "controller disconnected" | Reconnect the pad and press a button on it. If it does not return, open Controller setup and re-assign. |
| Report PDF does not appear | Wait 5 seconds and press "Create report" again. Reports are saved in `%LOCALAPPDATA%\MissionImpossible\reports`. |
| E-mail is "Awaiting internet" | Normal when offline. It sends automatically when the internet is back (only if live e-mail was configured; otherwise the app is in test mode and sends nothing). |
| Screen looks cut off | Make sure Windows display scaling is 100–150 %. Press F11 twice (PIN) to refresh the window size. |
| Need a clean start for the real event | Volunteer → Settings → "Reset event data". Type RESET. A backup is made first in `%LOCALAPPDATA%\MissionImpossible\backups`. |
| Everything is broken | Close the app. Copy `%LOCALAPPDATA%\MissionImpossible` somewhere safe, delete the `webprofile` and `webcache` folders inside it, start again. Participant data stays in `mission.db`. |

Where things are: data `%LOCALAPPDATA%\MissionImpossible\` · logs `...\logs\` · backups `...\backups\` · exports `...\exports\` · downloaded reports `Downloads\Mission Impossible\`.

## Phone as controller (QR code) · الهاتف كيد تحكم
1. Phone and computer must be on the **same** Wi-Fi / hotspot. School or venue Wi-Fi often blocks devices from seeing each other: use a phone hotspot.
2. Page never opens: double-click `ALLOW_PHONE_CONTROLLER.bat` once and accept the administrator prompt (opens TCP 4180 to the local network only).
   If Windows once asked about Python / MissionImpossible and "Cancel" was pressed, remove that **Block** rule in "Windows Defender Firewall > Inbound rules".
3. Computer changed network: close the QR window and open it again; the code updates by itself within a few seconds.
4. Phone dropped: a QR card appears in the corner. Scan again (or just reopen the page); it returns as the same player number within 60 seconds.
5. Keep the phone screen on (set auto-lock to a long time) and hold it sideways.
6. Volunteer PIN and parent e-mail are still typed on the computer.
