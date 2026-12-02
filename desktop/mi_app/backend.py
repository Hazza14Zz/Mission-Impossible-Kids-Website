"""Starts, watches and stops the bundled Node backend. Loopback only, no console window, no orphan processes."""
from __future__ import annotations

import ctypes
import json
import logging
import os
import socket
import subprocess
import time
import urllib.request
from ctypes import wintypes
from pathlib import Path

from . import paths

log = logging.getLogger("mi.backend")
CREATE_NO_WINDOW = 0x08000000
PREFERRED_PORT = 4173


class BackendError(RuntimeError):
    """Raised with a short, friendly (bilingual) reason that the recovery screen can show."""

    def __init__(self, ar: str, en: str, detail: str = ""):
        super().__init__(en)
        self.ar, self.en, self.detail = ar, en, detail


def port_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1) if hasattr(socket, "SO_EXCLUSIVEADDRUSE") else None
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def pick_port(preferred: int = PREFERRED_PORT) -> int:
    """The preferred port keeps the browser's saved state (localStorage is per origin); fall back to a free one on conflict."""
    if port_free(preferred):
        return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _make_job():
    """Windows Job Object that kills the backend if this app dies for any reason (crash, kill from Task Manager)."""
    try:
        k32 = ctypes.windll.kernel32
        k32.CreateJobObjectW.restype = wintypes.HANDLE
        job = k32.CreateJobObjectW(None, None)

        class BASIC(ctypes.Structure):
            _fields_ = [("PerProcessUserTimeLimit", ctypes.c_int64), ("PerJobUserTimeLimit", ctypes.c_int64), ("LimitFlags", wintypes.DWORD),
                        ("MinimumWorkingSetSize", ctypes.c_size_t), ("MaximumWorkingSetSize", ctypes.c_size_t), ("ActiveProcessLimit", wintypes.DWORD),
                        ("Affinity", ctypes.c_size_t), ("PriorityClass", wintypes.DWORD), ("SchedulingClass", wintypes.DWORD)]

        class IO(ctypes.Structure):
            _fields_ = [(n, ctypes.c_uint64) for n in ("a", "b", "c", "d", "e", "f")]

        class EXT(ctypes.Structure):
            _fields_ = [("Basic", BASIC), ("Io", IO), ("ProcessMemoryLimit", ctypes.c_size_t), ("JobMemoryLimit", ctypes.c_size_t),
                        ("PeakProcessMemoryUsed", ctypes.c_size_t), ("PeakJobMemoryUsed", ctypes.c_size_t)]

        info = EXT()
        info.Basic.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        k32.SetInformationJobObject(job, 9, ctypes.byref(info), ctypes.sizeof(info))
        return job
    except Exception:  # pragma: no cover
        log.exception("job object unavailable")
        return None


class Backend:
    def __init__(self, data: Path, port: int | None = None, pdf_service: str | None = None):
        self.data = data
        self.port = port or pick_port()
        self.pdf_service = pdf_service
        self.proc: subprocess.Popen | None = None
        self.job = _make_job()
        self.restarts = 0
        self.log_file = None

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def start(self) -> None:
        root = paths.resource_root()
        node = paths.node_exe()
        if node is None:
            raise BackendError("لم يتم العثور على مشغّل الخلفية المضمّن.", "The bundled backend runtime was not found.")
        entry = root / "backend" / "server.js"
        if not entry.exists():
            raise BackendError("ملفات التطبيق ناقصة. أعد تثبيت المجلد المحمول كاملًا.", "Application files are missing. Re-copy the whole portable folder.", str(entry))
        env = {k: v for k, v in os.environ.items() if k not in ("BREVO_API_KEY",)}  # credentials come only from the protected store / data-dir .env
        env.update({"PORT": str(self.port), "DATA_DIR": str(self.data), "NODE_NO_WARNINGS": "1"})
        if self.pdf_service:
            env["MI_PDF_SERVICE"] = self.pdf_service
        logs = self.data / "logs"
        logs.mkdir(exist_ok=True)
        if self.log_file:
            self.log_file.close()
        self.log_file = open(logs / "backend.log", "ab", buffering=0)
        self.proc = subprocess.Popen([str(node), str(entry)], cwd=str(root), env=env, stdin=subprocess.DEVNULL, stdout=self.log_file, stderr=subprocess.STDOUT,
                                     creationflags=CREATE_NO_WINDOW)
        if self.job:
            try:
                ctypes.windll.kernel32.AssignProcessToJobObject(self.job, wintypes.HANDLE(int(self.proc._handle)))
            except Exception:  # pragma: no cover
                log.exception("could not attach backend to job object")
        log.info("backend started pid=%s port=%s", self.proc.pid, self.port)

    def health(self, timeout: float = 1.5) -> dict | None:
        try:
            with urllib.request.urlopen(self.url + "/api/health", timeout=timeout) as r:
                return json.loads(r.read().decode("utf8"))
        except Exception:
            return None

    def wait_ready(self, seconds: float = 25.0, progress=None) -> None:
        t0 = time.time()
        while time.time() - t0 < seconds:
            if self.proc and self.proc.poll() is not None:
                raise BackendError("توقفت الخلفية أثناء التشغيل. غالبًا قاعدة البيانات أو المنفذ.", "The backend stopped while starting (database or port problem).", self.tail_log())
            h = self.health()
            if h and h.get("ok"):
                return
            if progress:
                progress(min(0.95, (time.time() - t0) / seconds))
            time.sleep(0.15)
        raise BackendError("لم تستجب الخلفية في الوقت المحدد.", "The backend did not respond in time.", self.tail_log())

    def alive(self) -> bool:
        return bool(self.proc and self.proc.poll() is None)

    def tail_log(self, n: int = 1500) -> str:
        try:
            return (self.data / "logs" / "backend.log").read_bytes()[-n:].decode("utf8", "replace")
        except Exception:
            return ""

    def stop(self) -> None:
        p, self.proc = self.proc, None
        if p and p.poll() is None:
            try:
                subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], creationflags=CREATE_NO_WINDOW, capture_output=True, timeout=10)
            except Exception:
                p.kill()
            try:
                p.wait(timeout=5)
            except Exception:
                pass
        if self.log_file:
            self.log_file.close()
            self.log_file = None
        log.info("backend stopped")
