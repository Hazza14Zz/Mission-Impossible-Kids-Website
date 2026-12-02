"""Loopback-only PDF rendering service backed by Qt WebEngine (printToPdf), so the packaged app needs no Chrome/Edge.

The Node backend POSTs {html_file, out_file}; this module renders the HTML file in a hidden QWebEnginePage on the Qt
main thread and answers when the PDF has been written. Only files inside the system temp directory are accepted.
"""
from __future__ import annotations

import json
import logging
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PySide6.QtCore import QMarginsF, QObject, QUrl, Signal, Slot
from PySide6.QtGui import QPageLayout, QPageSize
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineSettings

log = logging.getLogger("mi.pdf")


class _Job:
    def __init__(self, html_file: str, out_file: str):
        self.html_file, self.out_file = html_file, out_file
        self.done = threading.Event()
        self.ok = False
        self.error = ""


class PdfRenderer(QObject):
    """Lives on the Qt main thread; renders one job at a time."""
    requested = Signal(object)

    def __init__(self, parent=None):
        super().__init__(parent)
        self.profile = QWebEngineProfile(self)           # off-the-record: nothing is stored
        self.profile.settings().setAttribute(QWebEngineSettings.WebAttribute.LocalContentCanAccessFileUrls, True)
        self.requested.connect(self._render)
        self._queue: list[_Job] = []
        self._busy = False
        self._page: QWebEnginePage | None = None
        self._job: _Job | None = None

    @Slot(object)
    def _render(self, job: _Job):
        self._queue.append(job)
        self._next()

    def _next(self):
        if self._busy or not self._queue:
            return
        self._busy = True
        self._job = self._queue.pop(0)
        self._page = QWebEnginePage(self.profile, self)
        self._page.loadFinished.connect(self._loaded)
        self._page.pdfPrintingFinished.connect(self._printed)
        self._page.load(QUrl.fromLocalFile(self._job.html_file))

    def _loaded(self, ok: bool):
        job = self._job
        if not ok:
            return self._finish(False, "load failed")
        # wait for web fonts, then print (A4, no extra margins: the report CSS owns its layout)
        self._page.runJavaScript("document.fonts.ready.then(()=>true)", lambda _r: self._print(job))

    def _print(self, job: _Job):
        layout = QPageLayout(QPageSize(QPageSize.PageSizeId.A4), QPageLayout.Orientation.Portrait, QMarginsF(0, 0, 0, 0))
        self._page.printToPdf(job.out_file, layout)

    def _printed(self, path: str, ok: bool):
        self._finish(ok, "" if ok else "print failed")

    def _finish(self, ok: bool, err: str):
        job = self._job
        job.ok, job.error = ok, err
        page, self._page = self._page, None
        if page:
            page.deleteLater()
        self._busy = False
        job.done.set()
        self._next()


class PdfService:
    def __init__(self, renderer: PdfRenderer):
        self.renderer = renderer
        self.httpd: ThreadingHTTPServer | None = None
        tmp = Path(tempfile.gettempdir()).resolve()

        outer = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):  # silence
                pass

            def do_POST(self):
                try:
                    n = int(self.headers.get("content-length", "0"))
                    body = json.loads(self.rfile.read(min(n, 4096)) or b"{}")
                    src = Path(body["html_file"]).resolve()
                    if tmp not in src.parents or src.suffix != ".html":
                        raise ValueError("source must be a temp .html file")
                    job = _Job(str(src), body["out_file"])
                    outer.renderer.requested.emit(job)
                    if not job.done.wait(60) or not job.ok:
                        raise RuntimeError(job.error or "timeout")
                    self.send_response(200)
                    self.send_header("content-type", "application/json")
                    self.end_headers()
                    self.wfile.write(b'{"ok":true}')
                except Exception as e:
                    log.warning("pdf request failed: %s", e)
                    self.send_response(500)
                    self.end_headers()

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.httpd.server_address[1]}/render"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def stop(self):
        if self.httpd:
            self.httpd.shutdown()
            self.httpd.server_close()
