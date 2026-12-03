"""Phones as game controllers: a tiny LAN server (stdlib only) that serves the controller page and a WebSocket.

It is deliberately separate from the Node backend (which stays on 127.0.0.1): this server can only hand out three static
files and accept button/stick states. Each connected phone becomes one standard-layout gamepad in window.__miPush.
"""
from __future__ import annotations

import base64
import hashlib
import json
import logging
import math
import secrets
import socket
import struct
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

log = logging.getLogger("mi.phone")
PORT = 4180
SLOTS = 4
BUTTONS = 17
NEUTRAL_AFTER = 1.5     # seconds of silence: release every button/stick
DROP_AFTER = 5.0        # seconds of silence: the phone counts as disconnected
HOLD_SLOT = 60.0        # a dropped phone keeps its player number this long
MAX_FRAME = 2048
WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
FILES = {"/": ("index.html", "text/html; charset=utf-8"), "/pad.js": ("pad.js", "text/javascript; charset=utf-8"),
         "/pad.css": ("pad.css", "text/css; charset=utf-8")}


def lan_addresses() -> list[str]:
    """Usable IPv4 addresses, the one with the default route first. Works on a hotspot without internet."""
    found: list[str] = []
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 9))      # no packet is sent; the OS just picks the outgoing interface
            found.append(s.getsockname()[0])
    except OSError:
        pass
    try:
        found += [a[4][0] for a in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)]
    except OSError:
        pass
    out: list[str] = []
    for ip in found:
        if not ip.startswith(("127.", "169.254.", "0.")) and ip not in out:
            out.append(ip)
    return out


def _clean(msg) -> tuple[list[float], list[float]] | None:
    """Validates a phone message {a:[4 axes], b:[17 button values]}; clamps everything."""
    if not isinstance(msg, dict):
        return None
    a, b = msg.get("a"), msg.get("b")
    if not isinstance(a, list) or not isinstance(b, list) or len(a) != 4 or len(b) > BUTTONS:
        return None

    def num(v, lo):
        if not isinstance(v, (int, float)) or not math.isfinite(v):
            return 0.0
        return round(max(lo, min(1.0, float(v))), 3)

    buttons = [num(v, 0.0) for v in b] + [0.0] * (BUTTONS - len(b))
    return [num(v, -1.0) for v in a], buttons


class Slot:
    def __init__(self, client: str):
        self.client = client
        self.conn = None
        self.connected = False
        self.axes = [0.0] * 4
        self.buttons = [0.0] * BUTTONS
        self.seen = 0.0

    def neutral(self):
        self.axes = [0.0] * 4
        self.buttons = [0.0] * BUTTONS


class Hub:
    """Player slots. Thread safe: phone threads write, the Qt main thread reads."""

    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.lock = threading.RLock()
        self.slots: list[Slot | None] = [None] * SLOTS

    def join(self, client: str, conn=None) -> int | None:
        with self.lock:
            now = self.clock()
            idx = next((i for i, s in enumerate(self.slots) if s and s.client == client), None)
            if idx is None:
                idx = next((i for i, s in enumerate(self.slots) if s is None or (not s.connected and now - s.seen > HOLD_SLOT)), None)
            if idx is None:   # all held by phones that dropped recently: reuse the one that has been gone longest
                gone = [(s.seen, i) for i, s in enumerate(self.slots) if s and not s.connected]
                if not gone:
                    return None
                idx = min(gone)[1]
            old = self.slots[idx]
            if old and old.conn is not None and old.conn is not conn:
                _shutdown(old.conn)
            s = Slot(client)
            s.conn, s.connected, s.seen = conn, True, now
            self.slots[idx] = s
            return idx

    def update(self, idx: int, conn, state=None) -> bool:
        with self.lock:
            s = self.slots[idx]
            if not s or s.conn is not conn:
                return False
            s.seen, s.connected = self.clock(), True
            if state:
                s.axes, s.buttons = state
            return True

    def leave(self, idx: int, conn):
        with self.lock:
            s = self.slots[idx]
            if s and s.conn is conn:
                s.connected, s.conn = False, None
                s.neutral()

    def tick(self):
        with self.lock:
            now = self.clock()
            for s in self.slots:
                if not s or not s.connected:
                    continue
                quiet = now - s.seen
                if quiet > NEUTRAL_AFTER:
                    s.neutral()
                if quiet > DROP_AFTER:
                    s.connected = False
                    _shutdown(s.conn)
                    s.conn = None

    def pads(self, taken=()) -> list[dict]:
        """Connected phones as Gamepad-like dicts, on indexes 0-3 not used by physical controllers."""
        self.tick()
        with self.lock:
            free = [i for i in range(SLOTS) if i not in taken]
            out = []
            for n, s in enumerate(self.slots):
                if not s or not s.connected or not free:
                    continue
                index = n if n in free else free[0]
                free.remove(index)
                out.append({"index": index, "connected": True, "id": f"Phone Controller {n + 1} (STANDARD GAMEPAD)", "mapping": "standard",
                            "axes": list(s.axes), "buttons": [{"pressed": v > 0.5, "value": v} for v in s.buttons]})
            return out

    def players(self) -> list[dict]:
        self.tick()
        with self.lock:
            now = self.clock()
            return [{"player": n + 1, "connected": s.connected} for n, s in enumerate(self.slots)
                    if s and (s.connected or now - s.seen <= HOLD_SLOT)]

    def clear(self):
        with self.lock:
            conns = [s.conn for s in self.slots if s and s.conn is not None]
            self.slots = [None] * SLOTS
        for c in conns:
            try:
                c.sendall(_frame(json.dumps({"t": "kicked"}).encode()))
            except OSError:
                pass
            _shutdown(c)


def _shutdown(conn):
    if conn is None:
        return
    try:
        conn.shutdown(socket.SHUT_RDWR)
    except (OSError, AttributeError):
        pass


def _frame(payload: bytes, opcode: int = 1) -> bytes:
    head = bytes([0x80 | opcode])
    n = len(payload)
    head += bytes([n]) if n < 126 else bytes([126]) + struct.pack(">H", n)
    return head + payload


def _read_exact(f, n: int) -> bytes:
    data = f.read(n)
    if data is None or len(data) != n:
        raise ConnectionError("closed")
    return data


def read_frame(f) -> tuple[int, bytes]:
    b1, b2 = _read_exact(f, 2)
    n = b2 & 0x7F
    if n == 126:
        n = struct.unpack(">H", _read_exact(f, 2))[0]
    elif n == 127:
        n = struct.unpack(">Q", _read_exact(f, 8))[0]
    if n > MAX_FRAME or not b2 & 0x80 or not b1 & 0x80:     # too big, unmasked or fragmented: not our client
        raise ConnectionError("bad frame")
    mask = _read_exact(f, 4)
    return b1 & 0x0F, bytes(c ^ mask[i % 4] for i, c in enumerate(_read_exact(f, n)))


class PhoneServer:
    def __init__(self, web_dir: Path, data: Path, port: int = PORT, host: str = "0.0.0.0"):
        self.web_dir, self.data = Path(web_dir), Path(data)
        self.hub = Hub()
        self.host, self.wanted_port = host, port
        self.port = None
        self.httpd = None
        self.key = self._load_key()
        self._qr = (None, "")

    def _key_file(self) -> Path:
        return self.data / "phone_key.txt"

    def _load_key(self, renew: bool = False) -> str:
        f = self._key_file()
        if not renew and f.exists():
            k = f.read_text(encoding="ascii", errors="ignore").strip()
            if k.isalnum() and 6 <= len(k) <= 32:
                return k
        k = secrets.token_hex(4)
        f.write_text(k, encoding="ascii")
        return k

    def reset(self):
        """Disconnect every phone and change the join key (old links stop working)."""
        self.key = self._load_key(renew=True)
        self.hub.clear()

    def start(self) -> bool:
        owner = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            timeout = DROP_AFTER + 1

            def log_message(self, *a):
                pass

            def do_GET(self):
                url = urlsplit(self.path)
                if url.path == "/ws":
                    return owner._websocket(self, parse_qs(url.query))
                entry = FILES.get(url.path)
                self.close_connection = True
                if not entry:
                    return self.send_error(404)
                body = (owner.web_dir / entry[0]).read_bytes()
                self.send_response(200)
                for k, v in (("Content-Type", entry[1]), ("Content-Length", str(len(body))), ("Cache-Control", "no-store"),
                             ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "no-referrer"), ("Connection", "close")):
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(body)

        class Server(ThreadingHTTPServer):
            daemon_threads = True
            allow_reuse_address = False

            def handle_error(self, request, client_address):
                log.debug("phone connection error from %s", client_address, exc_info=True)

        for port in ([0] if self.wanted_port == 0 else range(self.wanted_port, self.wanted_port + 5)):
            try:
                self.httpd = Server((self.host, port), Handler)
                break
            except OSError:
                continue
        if not self.httpd:
            log.error("phone controller server could not open a port")
            return False
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True, name="phonepad").start()
        log.info("phone controller server on port %s", self.port)
        return True

    def stop(self):
        if self.httpd:
            self.hub.clear()
            self.httpd.shutdown()
            self.httpd.server_close()
            self.httpd = None

    def _websocket(self, h, query):
        h.close_connection = True
        ws_key = h.headers.get("Sec-WebSocket-Key")
        client = (query.get("c") or [""])[0]
        if not ws_key or h.headers.get("Upgrade", "").lower() != "websocket":
            return h.send_error(400)
        accept = base64.b64encode(hashlib.sha1((ws_key + WS_MAGIC).encode()).digest()).decode()
        h.wfile.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                       f"Sec-WebSocket-Accept: {accept}\r\n\r\n").encode())
        h.wfile.flush()
        conn = h.connection
        send = lambda obj: conn.sendall(_frame(json.dumps(obj).encode()))
        idx = None
        try:
            if not secrets.compare_digest((query.get("k") or [""])[0].encode(), self.key.encode()):
                return send({"t": "badkey"})
            if not (8 <= len(client) <= 40 and client.isalnum()):
                return send({"t": "badkey"})
            idx = self.hub.join(client, conn)
            if idx is None:
                return send({"t": "full"})
            send({"t": "joined", "player": idx + 1})
            while True:
                op, data = read_frame(h.rfile)
                if op == 8:
                    break
                if op == 9:
                    conn.sendall(_frame(data, 10))
                    continue
                if op != 1:
                    continue
                try:
                    msg = json.loads(data.decode("utf8"))
                except (ValueError, UnicodeDecodeError):
                    continue
                if not self.hub.update(idx, conn, _clean(msg)):
                    break
                if isinstance(msg, dict) and msg.get("hb"):
                    send({"t": "hb"})
        except (OSError, ConnectionError, ValueError):
            pass
        finally:
            if idx is not None:
                self.hub.leave(idx, conn)

    # ----- what the game screen shows
    def url(self, ip: str) -> str:
        return f"http://{ip}:{self.port}/?k={self.key}"

    def qr(self, url: str) -> str:
        if self._qr[0] != url:
            try:
                import segno
                self._qr = (url, segno.make(url, error="m").png_data_uri(scale=10, border=3, dark="#0B1829", light="#ffffff"))
            except Exception:
                log.exception("QR generation failed")
                return ""
        return self._qr[1]

    def info(self, addresses: list[str] | None = None) -> dict:
        ips = lan_addresses() if addresses is None else addresses
        urls = [self.url(ip) for ip in ips] if self.port else []
        return {"url": urls[0] if urls else "", "alts": urls[1:], "qr": self.qr(urls[0]) if urls else "", "port": self.port,
                "players": self.hub.players()}
