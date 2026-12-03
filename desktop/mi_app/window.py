"""Splash, main window, native bridge, backend supervision, recovery screen."""
from __future__ import annotations

import json
import logging
import os
import sys
import threading
import time
import urllib.request
from pathlib import Path

from PySide6.QtCore import QFile, QIODevice, QObject, QSize, Qt, QTimer, QUrl, Signal, Slot
from PySide6.QtGui import QColor, QFont, QGuiApplication, QIcon, QKeySequence, QPainter, QPixmap, QShortcut
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineScript, QWebEngineSettings
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import (QApplication, QDialog, QHBoxLayout, QInputDialog, QLabel, QLineEdit, QMessageBox, QProgressBar, QPushButton,
                               QStackedWidget, QVBoxLayout, QWidget)

from . import paths
from .backend import Backend, BackendError
from .pdfservice import PdfRenderer, PdfService
from .phonepad import PhoneServer
from .xinput import XInputAdapter

log = logging.getLogger("mi.window")
NAVY, YELLOW = "#142539", "#FACC15"
STYLE = f"""
QWidget {{ font-family: 'Segoe UI', 'Tahoma'; }}
QDialog, QMessageBox, QInputDialog {{ background: {NAVY}; color: white; }}
QLabel {{ color: white; }}
QLineEdit {{ background: white; color: {NAVY}; border: 2px solid {YELLOW}; border-radius: 8px; padding: 6px; font-size: 20px; }}
QPushButton {{ background: {YELLOW}; color: {NAVY}; border: 2px solid #0B1829; border-radius: 10px; padding: 8px 18px; font-weight: 700; font-size: 16px; }}
QPushButton:hover {{ background: #ffe066; }}
QProgressBar {{ background: #0B1829; border: 0; border-radius: 6px; height: 12px; text-align: center; }}
QProgressBar::chunk {{ background: {YELLOW}; border-radius: 6px; }}
"""


class Splash(QWidget):
    def __init__(self):
        super().__init__(None, Qt.WindowType.SplashScreen | Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint)
        self.setFixedSize(640, 360)
        self.setStyleSheet(f"background:{NAVY};")
        lay = QVBoxLayout(self)
        lay.setContentsMargins(36, 28, 36, 28)
        logo = QLabel()
        ico = paths.icon_path()
        if ico:
            logo.setPixmap(QIcon(str(ico)).pixmap(QSize(96, 96)))
        logo.setAlignment(Qt.AlignmentFlag.AlignCenter)
        t1 = QLabel(paths.APP_NAME_AR)
        t1.setFont(QFont("Segoe UI", 26, QFont.Weight.Bold))
        t1.setStyleSheet(f"color:{YELLOW};")
        t1.setAlignment(Qt.AlignmentFlag.AlignCenter)
        t2 = QLabel("Mission Impossible — Kids Edition")
        t2.setFont(QFont("Segoe UI", 15, QFont.Weight.DemiBold))
        t2.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.msg = QLabel("…")
        self.msg.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.msg.setStyleSheet("color:#C8D1DD; font-size:14px;")
        self.bar = QProgressBar()
        self.bar.setRange(0, 100)
        self.bar.setTextVisible(False)
        for w in (logo, t1, t2):
            lay.addWidget(w)
        lay.addStretch()
        lay.addWidget(self.msg)
        lay.addWidget(self.bar)
        scr = QGuiApplication.primaryScreen().availableGeometry()
        self.move(scr.center() - self.rect().center())

    def step(self, pct: int, ar: str, en: str):
        self.bar.setValue(pct)
        self.msg.setText(f"{ar}   ·   {en}")
        QApplication.processEvents()


class Bridge(QObject):
    """The only native surface exposed to the page (QWebChannel). Everything here is small and explicit."""

    def __init__(self, shell: "Shell"):
        super().__init__()
        self.shell = shell

    @Slot(result=bool)
    def isFullscreen(self):
        return self.shell.win.isFullScreen()

    @Slot(result=bool)
    def toggleFullscreen(self):
        return self.shell.win.toggle_fullscreen()

    @Slot(bool, result=bool)
    def setFullscreen(self, on):
        return self.shell.win.set_fullscreen(on)

    @Slot(result=str)
    def phoneInfo(self):
        return self.shell.phone_info()

    @Slot()
    def phoneReset(self):
        if self.shell.phones:
            self.shell.phones.reset()

    @Slot(result=str)
    def appInfo(self):
        s = self.shell
        return json.dumps({"version": paths.VERSION, "frozen": paths.FROZEN, "data_dir": str(s.data), "port": s.backend.port, "native_pads": s.adapter.available,
                           "fullscreen": s.win.isFullScreen()})

    @Slot(str, result=bool)
    def openFolder(self, sub):
        base = self.shell.data.resolve()
        target = (base / sub).resolve() if sub else base
        if base != target and base not in target.parents:
            return False
        target.mkdir(parents=True, exist_ok=True)
        os.startfile(str(target))
        return True

    @Slot()
    def quit(self):
        self.shell.win.request_close()


class AppPage(QWebEnginePage):
    """Keeps the app inside loopback; opens report PDFs in a viewer dialog when the page asks for a new window."""

    def __init__(self, profile, shell: "Shell", parent=None):
        super().__init__(profile, parent)
        self.shell = shell

    def acceptNavigationRequest(self, url, nav_type, is_main):
        if url.scheme() in ("http", "https") and url.host() not in ("127.0.0.1", "localhost"):
            log.warning("blocked external navigation to %s", url.host())
            return False
        return super().acceptNavigationRequest(url, nav_type, is_main)

    def createWindow(self, _type):
        dlg = ViewerDialog(self.profile(), self.shell.win)
        dlg.show()
        return dlg.view.page()

    def javaScriptConsoleMessage(self, level, message, line, source):
        if level == QWebEnginePage.JavaScriptConsoleMessageLevel.ErrorMessageLevel:
            log.warning("js error: %s (%s:%s)", message, source, line)


class ViewerDialog(QDialog):
    def __init__(self, profile, parent):
        super().__init__(parent)
        self.setWindowTitle(paths.APP_NAME)
        self.resize(1000, 800)
        lay = QVBoxLayout(self)
        lay.setContentsMargins(0, 0, 0, 0)
        self.view = QWebEngineView(self)
        self.view.setPage(QWebEnginePage(profile, self.view))
        self.view.setContextMenuPolicy(Qt.ContextMenuPolicy.NoContextMenu)
        lay.addWidget(self.view)
        self.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)


class Recovery(QWidget):
    retry = Signal()

    def __init__(self):
        super().__init__()
        self.setStyleSheet(f"background:{NAVY};")
        lay = QVBoxLayout(self)
        lay.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.title = QLabel()
        self.title.setFont(QFont("Segoe UI", 28, QFont.Weight.Bold))
        self.title.setStyleSheet(f"color:{YELLOW};")
        self.body = QLabel()
        self.body.setWordWrap(True)
        self.body.setMaximumWidth(900)
        self.body.setFont(QFont("Segoe UI", 16))
        self.detail = QLabel()
        self.detail.setWordWrap(True)
        self.detail.setMaximumWidth(900)
        self.detail.setStyleSheet("color:#8B98AB; font-size:12px;")
        row = QHBoxLayout()
        b1, b2, b3 = QPushButton("إعادة المحاولة · Retry"), QPushButton("فتح السجلات · Open logs"), QPushButton("خروج · Quit")
        b1.clicked.connect(self.retry.emit)
        b2.clicked.connect(lambda: os.startfile(str(self.logs)))
        b3.clicked.connect(QApplication.quit)
        for b in (b1, b2, b3):
            row.addWidget(b)
        for w in (self.title, self.body, self.detail):
            lay.addWidget(w, alignment=Qt.AlignmentFlag.AlignCenter)
            w.setAlignment(Qt.AlignmentFlag.AlignCenter)
        lay.addLayout(row)
        self.logs = Path(".")

    def show_error(self, err: BackendError, logs: Path):
        self.logs = logs
        self.title.setText("تعذّر تشغيل المهمة  ·  Could not start")
        self.body.setText(f"{err.ar}\n{err.en}")
        self.detail.setText((err.detail or "")[-600:])


class MainWindow(QStackedWidget):
    def __init__(self, shell: "Shell"):
        super().__init__()
        self.shell = shell
        self.setWindowTitle(paths.APP_NAME)
        self.setStyleSheet(STYLE)
        self.setMinimumSize(960, 540)
        self.resize(1280, 720)
        self.view = QWebEngineView(self)
        self.view.setContextMenuPolicy(Qt.ContextMenuPolicy.NoContextMenu)
        self.recovery = Recovery()
        self.addWidget(self.view)
        self.addWidget(self.recovery)
        QShortcut(QKeySequence("F11"), self, activated=self.toggle_fullscreen)
        QShortcut(QKeySequence("Ctrl+Shift+V"), self, activated=lambda: self.shell.navigate("#/volunteer"))
        QShortcut(QKeySequence("Ctrl+Q"), self, activated=self.request_close)
        self._closing_ok = False

    # ----- protected volunteer actions
    def ask_pin(self) -> bool:
        pin, ok = QInputDialog.getText(self, "رمز المتطوع · Volunteer PIN", "أدخل رمز المتطوع\nEnter the volunteer PIN", QLineEdit.EchoMode.Password)
        if not ok or not pin:
            return False
        good = self.shell.verify_pin(pin)
        if not good:
            QMessageBox.warning(self, "×", "الرمز غير صحيح · Wrong PIN")
        return good

    def set_fullscreen(self, on: bool) -> bool:
        if on == self.isFullScreen():
            return on
        if on:
            self.showFullScreen()
        else:
            if not self.ask_pin():
                return True
            self.showNormal()
        return self.isFullScreen()

    def toggle_fullscreen(self) -> bool:
        return self.set_fullscreen(not self.isFullScreen())

    def request_close(self):
        if self.isFullScreen() and not self.ask_pin():
            return
        self._closing_ok = True
        self.close()

    def closeEvent(self, e):
        if self._closing_ok or not self.isFullScreen():
            e.accept()
            QApplication.quit()
            return
        e.ignore()                                        # Alt+F4 while in event mode needs the PIN
        self.request_close()


class Shell:
    def __init__(self, args, data: Path):
        self.args, self.data = args, data
        self.splash: Splash | None = None
        self.adapter = XInputAdapter()
        self.phones: PhoneServer | None = None
        self._pads_sent = None
        self._phones_sent = None
        self.renderer = self.pdf = None
        self.backend = Backend(data, port=args.port)
        self.win: MainWindow | None = None
        self.profile = None
        self.bridge = None
        self.restarting = False

    # ---------- startup
    def _build_web(self):
        self.profile = QWebEngineProfile("MissionImpossible", QApplication.instance())
        self.profile.setPersistentStoragePath(str(self.data / "webprofile"))
        self.profile.setCachePath(str(self.data / "webcache"))
        self.profile.setPersistentCookiesPolicy(QWebEngineProfile.PersistentCookiesPolicy.ForcePersistentCookies)
        st = self.profile.settings()
        for attr, val in ((QWebEngineSettings.WebAttribute.PlaybackRequiresUserGesture, False), (QWebEngineSettings.WebAttribute.PluginsEnabled, True),
                          (QWebEngineSettings.WebAttribute.PdfViewerEnabled, True), (QWebEngineSettings.WebAttribute.JavascriptCanOpenWindows, True),
                          (QWebEngineSettings.WebAttribute.FullScreenSupportEnabled, False)):
            st.setAttribute(attr, val)
        self.profile.downloadRequested.connect(self._download)
        page = AppPage(self.profile, self)
        self.win.view.setPage(page)
        self.bridge = Bridge(self)
        channel = QWebChannel(page)
        channel.registerObject("native", self.bridge)
        page.setWebChannel(channel, QWebEngineScript.ScriptWorldId.MainWorld)
        js = ""
        f = QFile(":/qtwebchannel/qwebchannel.js")
        if f.open(QIODevice.OpenModeFlag.ReadOnly):
            js = bytes(f.readAll()).decode("utf8")
        flag = "true" if self.adapter.available else "false"
        js += "\nwindow.__miNativeAvailable = " + flag + ";\n" + (paths.inject_dir() / "native.js").read_text(encoding="utf8")
        sc = QWebEngineScript()
        sc.setName("mi-native")
        sc.setSourceCode(js)
        sc.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation)
        sc.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
        sc.setRunsOnSubFrames(False)
        page.scripts().insert(sc)
        log.info("injected native script: %d chars, scripts on page=%d", len(js), page.scripts().count())
        page.loadFinished.connect(lambda ok: page.runJavaScript("JSON.stringify({push:typeof window.__miPush,qwc:typeof window.QWebChannel,url:location.href})", lambda r: log.info("page probe after load ok=%s: %s", ok, r)))

    def _download(self, item):
        dl = Path.home() / "Downloads" / "Mission Impossible"
        dl.mkdir(parents=True, exist_ok=True)
        name = item.downloadFileName() or "report.pdf"
        item.setDownloadDirectory(str(dl))
        item.setDownloadFileName(name)
        item.isFinishedChanged.connect(lambda: self._notify_download(item, dl / name))
        item.accept()

    def _notify_download(self, item, path: Path):
        if item.isFinished() and self.win:
            self.win.view.page().runJavaScript(f"window.dispatchEvent(new CustomEvent('mi-native-download',{{detail:{json.dumps(str(path))}}}))")

    def boot(self):
        self.splash = Splash()
        self.splash.show()
        self.splash.step(5, "تهيئة التطبيق", "Initialising")
        self.win = MainWindow(self)
        self.win.recovery.retry.connect(self.retry_boot)
        self._build_web()
        self.renderer = PdfRenderer(self.win)
        self.pdf = PdfService(self.renderer)
        self.backend.pdf_service = self.pdf.url
        self.retry_boot()

    def retry_boot(self):
        try:
            self.splash.step(20, "تشغيل الخادم المحلي", "Starting the local service")
            if not self.backend.alive():
                self.backend.start()
            self.backend.wait_ready(progress=lambda f: self.splash.step(20 + int(f * 60), "تحميل البيانات", "Loading data"))
        except BackendError as e:
            log.error("boot failed: %s | %s", e.en, e.detail)
            self.splash.hide()
            self.win.recovery.show_error(e, self.data / "logs")
            self.win.setCurrentIndex(1)
            self.win.show()
            return
        self.splash.step(85, "فتح الواجهة", "Opening the game")
        self.win.setCurrentIndex(0)
        self.win.view.load(QUrl(self.backend.url + "/"))
        fullscreen = not self.args.windowed and self.settings_fullscreen()
        self.win.showFullScreen() if fullscreen else self.win.show()
        self.win.raise_()
        self.win.activateWindow()
        self.splash.step(100, "جاهز", "Ready")
        QTimer.singleShot(350, self.splash.close)
        self.start_phones()
        self.start_monitors()

    def settings_fullscreen(self) -> bool:
        try:
            with urllib.request.urlopen(self.backend.url + "/api/state", timeout=2) as r:
                return bool(json.loads(r.read())["settings"].get("fullscreen", True))
        except Exception:
            return True

    # ---------- supervision
    def start_monitors(self):
        if getattr(self, "_mon", None):
            return
        self._mon = QTimer(self.win)
        self._mon.timeout.connect(self._check_backend)
        self._mon.start(3000)
        self._pad = QTimer(self.win)                      # controller polling (native XInput) at ~125 Hz
        self._pad.setTimerType(Qt.TimerType.PreciseTimer)
        self._pad.timeout.connect(self._poll_pads)
        if self.adapter.available or self.phones:
            self._pad.start(8)
        self._phone_timer = QTimer(self.win)              # tells the page who is connected and the current QR address
        self._phone_timer.timeout.connect(self.push_phones)
        if self.phones:
            self._phone_timer.start(700)

    def _poll_pads(self):
        pads = [p for p in self.adapter.poll() if p["connected"]] if self.adapter.available else []
        if self.phones:
            pads += self.phones.hub.pads(taken={p["index"] for p in pads})
        s = json.dumps(pads, separators=(",", ":"))
        if s != self._pads_sent:
            self._pads_sent = s
            self.win.view.page().runJavaScript(f"window.__miPush&&window.__miPush({s})")

    # ---------- phones as controllers (QR code)
    def start_phones(self):
        if self.phones:
            return
        try:
            server = PhoneServer(paths.phone_dir(), self.data)
            if server.start():
                self.phones = server
        except Exception:
            log.exception("phone controller unavailable")
        self.win.view.page().loadFinished.connect(self._page_reloaded)

    def _page_reloaded(self, _ok):
        self._pads_sent = self._phones_sent = None        # a fresh page knows nothing yet

    def phone_info(self) -> str:
        return json.dumps(self.phones.info() if self.phones else None)

    def push_phones(self):
        s = self.phone_info()
        if s != self._phones_sent:
            self._phones_sent = s
            self.win.view.page().runJavaScript(f"window.dispatchEvent(new CustomEvent('mi-phones',{{detail:{s}}}))")

    def _check_backend(self):
        if self.restarting:
            return
        if self.backend.alive() and self.backend.health(timeout=1.0):
            return
        self.restarting = True
        log.error("backend unavailable; restarting (%d)", self.backend.restarts + 1)

        def work():
            try:
                self.backend.restarts += 1
                if self.backend.restarts > 5:
                    raise BackendError("توقفت الخلفية مرارًا.", "The backend keeps stopping.", self.backend.tail_log())
                self.backend.stop()
                self.backend.start()
                self.backend.wait_ready()
                ok = None
            except BackendError as e:
                ok = e
            QTimer.singleShot(0, lambda: self._after_restart(ok))
        threading.Thread(target=work, daemon=True).start()

    def _after_restart(self, err):
        self.restarting = False
        if err:
            self.win.recovery.show_error(err, self.data / "logs")
            self.win.setCurrentIndex(1)
        else:
            self.win.view.reload()                        # state is in the database + browser storage; the app resumes

    def verify_pin(self, pin: str) -> bool:
        try:
            req = urllib.request.Request(self.backend.url + "/api/auth", data=json.dumps({"pin": pin}).encode(), headers={"content-type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=3) as r:
                return r.status == 200
        except Exception:
            return False

    def navigate(self, frag: str):
        self.win.view.page().runJavaScript(f"location.hash={json.dumps(frag)}")

    # ---------- shutdown
    def shutdown(self):
        try:
            if self.phones:
                self.phones.stop()
            if self.pdf:
                self.pdf.stop()
        finally:
            self.backend.stop()

    # ---------- headless self test (used by the packaged-app acceptance tests)
    def self_test(self, app) -> int:
        report = {"frozen": paths.FROZEN, "version": paths.VERSION, "data_dir": str(self.data)}
        code = 1
        try:
            self.win = MainWindow(self)
            self._build_web()
            self.renderer = PdfRenderer(self.win)
            self.pdf = PdfService(self.renderer)
            self.backend.pdf_service = self.pdf.url
            t0 = time.time()
            self.backend.start()
            self.backend.wait_ready()
            report["backend_ready_s"] = round(time.time() - t0, 2)
            report["port"] = self.backend.port
            h = self.backend.health()
            report["health"] = h
            result = {}

            def check():
                try:
                    import tempfile
                    base = self.backend.url
                    req = urllib.request.Request(base + "/api/auth", data=json.dumps({"pin": (self.data / "VOLUNTEER_PIN.txt").read_text().strip()}).encode(), headers={"content-type": "application/json"}, method="POST")
                    tok = json.loads(urllib.request.urlopen(req, timeout=5).read())["token"]
                    def call(method, path, body=None):
                        r = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, headers={"content-type": "application/json", "x-token": tok}, method=method)
                        return urllib.request.urlopen(r, timeout=60)
                    ag = json.loads(call("POST", "/api/agents", {"difficulty": "easy", "target": 1}).read())
                    rep = json.loads(call("POST", "/api/reports", {"agent_id": ag["id"], "lang": "ar"}).read())
                    pdf = call("GET", f"/api/reports/{rep[0]['id']}/pdf").read()
                    result.update(agent=ag["id"], pdf_bytes=len(pdf), pdf_magic=pdf[:5].decode("latin1"))
                except Exception as e:  # noqa: BLE001
                    result["error"] = repr(e)
                finally:
                    result["done"] = True
            threading.Thread(target=check, daemon=True).start()
            t1 = time.time()
            while not result.get("done") and time.time() - t1 < 90:
                app.processEvents()
                time.sleep(0.01)
            report["pdf_roundtrip"] = result
            report["xinput_available"] = self.adapter.available
            code = 0 if result.get("pdf_magic") == "%PDF-" and h and h.get("ok") else 1
        except Exception as e:  # noqa: BLE001
            report["error"] = repr(e)
        finally:
            try:
                self.shutdown()
            finally:
                print(json.dumps(report, ensure_ascii=False))
        return code
