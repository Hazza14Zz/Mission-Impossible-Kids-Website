"""Mission Impossible - Kids Edition: native Windows shell (PySide6 + Qt WebEngine)."""
from __future__ import annotations

import argparse
import ctypes
import logging
import logging.handlers
import os
import sys
from pathlib import Path

from . import paths

log = logging.getLogger("mi.app")


def parse_args(argv):
    ap = argparse.ArgumentParser(prog="MissionImpossible")
    ap.add_argument("--windowed", action="store_true", help="start in a normal window instead of fullscreen")
    ap.add_argument("--data-dir", help="override the data directory (tests use a throw-away folder)")
    ap.add_argument("--port", type=int, help="preferred backend port")
    ap.add_argument("--self-test", action="store_true", help="start backend + PDF service, print a JSON report, exit")
    ap.add_argument("--no-single-instance", action="store_true")
    args = ap.parse_args(argv)
    if args.self_test and not args.data_dir:
        # the self-test creates a test agent + report: never write them into the real event database
        import tempfile
        args.data_dir = tempfile.mkdtemp(prefix="mi_selftest_")
    return args


def setup_logging(data: Path):
    d = data / "logs"
    d.mkdir(exist_ok=True)
    h = logging.handlers.RotatingFileHandler(d / "app.log", maxBytes=500_000, backupCount=3, encoding="utf8")
    logging.basicConfig(level=logging.INFO, handlers=[h], format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def main(argv=None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    data = paths.data_dir(args.data_dir)
    setup_logging(data)
    (data / "app.pid").write_text(str(os.getpid()))   # lets scripts stop exactly this process
    if os.environ.get("MI_DEBUG_PORT"):                   # automated tests attach Playwright over CDP; never set during the event
        os.environ["QTWEBENGINE_REMOTE_DEBUGGING"] = os.environ["MI_DEBUG_PORT"]
    try:  # own taskbar identity + icon
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("MissionImpossible.KidsEdition.1")
    except Exception:
        pass

    from PySide6.QtCore import QLockFile
    from PySide6.QtGui import QIcon
    from PySide6.QtWidgets import QApplication, QMessageBox
    app = QApplication(sys.argv[:1])
    app.setApplicationName("MissionImpossible")
    app.setApplicationDisplayName(paths.APP_NAME)
    app.setOrganizationName("MissionImpossible")
    ico = paths.icon_path()
    if ico:
        app.setWindowIcon(QIcon(str(ico)))

    lock = None
    if not args.no_single_instance and not args.self_test:
        lock = QLockFile(str(data / "app.lock"))
        lock.setStaleLockTime(15000)
        if not lock.tryLock(200):
            QMessageBox.information(None, paths.APP_NAME, "التطبيق يعمل بالفعل.\nThe application is already running.")
            return 0

    from .window import Shell
    shell = Shell(args, data)
    if args.self_test:
        return shell.self_test(app)
    shell.boot()
    code = app.exec()
    shell.shutdown()
    if lock:
        lock.unlock()
    return code
