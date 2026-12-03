# Third-party software and fonts included in the desktop application

This product bundles the following open-source components. Each remains under its own licence; the notices below
are provided to satisfy attribution requirements. The application folder is a PyInstaller one-folder build: the Qt
and Python libraries are shipped as separate, replaceable files (DLL/PYD) inside the `_internal` folder.

| Component | Use | Licence |
|---|---|---|
| Python 3.13 | application runtime | Python Software Foundation License |
| PySide6 / Qt for Python 6.12 and Qt 6 libraries | native window, Qt WebEngine host | LGPL v3 (and GPL v2/v3, commercial); used here under LGPL v3, dynamically linked. Source and licence: https://code.qt.io/ and https://doc.qt.io/qtforpython-6/ |
| Qt WebEngine / Chromium | embedded web view | LGPL v3 + Chromium BSD-style licences (full list shipped in `_internal/PySide6/` resources: `qtwebengine_resources*.pak`, and at https://www.chromium.org/chromium-os/licenses/) |
| Node.js 24 (`runtime/node.exe`) | local backend runtime | MIT, plus bundled dependency licences (V8 BSD-3, OpenSSL Apache-2.0, ICU, etc.). Full text: https://github.com/nodejs/node/blob/main/LICENSE |
| PyInstaller 6 (bootloader) | packaging | GPL v2 with the bootloader exception that allows distributing the resulting application under any licence |
| SQLite (inside Node `node:sqlite`) | local database | Public domain |
| segno | QR code for the phone controller | BSD 3-Clause |
| Baloo Bhaijaan 2, Baloo 2 | display fonts | SIL Open Font License 1.1 |
| IBM Plex Sans Arabic | Arabic body font | SIL Open Font License 1.1 |
| Plus Jakarta Sans | Latin body font | SIL Open Font License 1.1 |

The game code, artwork (original characters and icons), text and report templates in this project were written for
this event. Fonts are embedded locally; no network resources are loaded at runtime.

Qt is a registered trademark of The Qt Company Ltd. This application is not endorsed by The Qt Company, Google or the Node.js Foundation.
