"""Native controller adapter (Windows XInput through ctypes: no extra dependency).

It reports every connected XInput pad in the W3C "standard" Gamepad layout so the existing, tested game code
(games/dual/inputmap.js) can use it unchanged. Slots 0-3 are physical XInput user indexes, so two identical
controllers keep stable, distinct indexes across reconnects. Dead zones are NOT applied here; the game applies the
volunteer-adjustable dead zone, exactly as for browser pads.

`poll()` takes an injectable `read` function so the normalisation can be tested without hardware.
"""
from __future__ import annotations

import ctypes
import time
from ctypes import wintypes

BUTTON_BITS = [0x1000, 0x2000, 0x4000, 0x8000, 0x0100, 0x0200, None, None, 0x0020, 0x0010, 0x0040, 0x0080, 0x0001, 0x0002, 0x0004, 0x0008]
#              A       B       X       Y       LB      RB      LT    RT    Back    Start   L3      R3      Up      Down    Left    Right
PAD_ID = "Xbox Controller (XInput STANDARD GAMEPAD) [native]"


class _Pad(ctypes.Structure):
    _fields_ = [("wButtons", wintypes.WORD), ("bLeftTrigger", ctypes.c_ubyte), ("bRightTrigger", ctypes.c_ubyte),
                ("sThumbLX", ctypes.c_short), ("sThumbLY", ctypes.c_short), ("sThumbRX", ctypes.c_short), ("sThumbRY", ctypes.c_short)]


class _State(ctypes.Structure):
    _fields_ = [("dwPacketNumber", wintypes.DWORD), ("Gamepad", _Pad)]


def _load_dll():
    for name in ("xinput1_4", "xinput1_3", "xinput9_1_0"):
        try:
            return getattr(ctypes.windll, name)
        except OSError:
            continue
    return None


def _axis(v: int) -> float:
    return max(-1.0, min(1.0, v / 32767.0))


def normalise(g: dict) -> dict:
    """Raw XInput gamepad fields -> standard-mapping Gamepad-like dict (down is +1 on Y axes, like browsers)."""
    b = g["buttons"]
    buttons = []
    for i, bit in enumerate(BUTTON_BITS):
        if i == 6:
            v = g["lt"] / 255.0
        elif i == 7:
            v = g["rt"] / 255.0
        else:
            v = 1.0 if (b & bit) else 0.0
        buttons.append({"pressed": v > 0.5, "value": round(v, 4)})
    return {"axes": [round(_axis(g["lx"]), 4), round(-_axis(g["ly"]), 4), round(_axis(g["rx"]), 4), round(-_axis(g["ry"]), 4)], "buttons": buttons}


class XInputAdapter:
    def __init__(self, read=None):
        self._dll = None
        if read is None:
            self._dll = _load_dll()
            read = self._read_hw
        self._read = read
        self.available = read is not None and (self._dll is not None or self._read is not self._read_hw)
        self._connected = [False] * 4
        self._probe_at = [0.0] * 4
        self._last_json = None

    def _read_hw(self, i: int):
        st = _State()
        if self._dll is None or self._dll.XInputGetState(i, ctypes.byref(st)) != 0:
            return None
        p = st.Gamepad
        return {"buttons": p.wButtons, "lt": p.bLeftTrigger, "rt": p.bRightTrigger, "lx": p.sThumbLX, "ly": p.sThumbLY, "rx": p.sThumbRX, "ry": p.sThumbRY}

    def poll(self, now: float | None = None) -> list[dict]:
        """Returns one entry per physical slot 0-3 (connected ones only carry data). Disconnected slots are probed once a second."""
        now = time.monotonic() if now is None else now
        out = []
        for i in range(4):
            if not self._connected[i] and now < self._probe_at[i]:
                out.append({"index": i, "connected": False})
                continue
            raw = self._read(i)
            if raw is None:
                self._connected[i] = False
                self._probe_at[i] = now + 1.0
                out.append({"index": i, "connected": False})
            else:
                self._connected[i] = True
                out.append({"index": i, "connected": True, "id": PAD_ID, "mapping": "standard", **normalise(raw)})
        return out

    def poll_json_if_changed(self) -> str | None:
        """JSON for the page, or None if nothing changed since the last call (keeps the JS bridge quiet when idle)."""
        import json
        pads = self.poll()
        s = json.dumps([p for p in pads if p["connected"]], separators=(",", ":"))
        if s == self._last_json:
            return None
        self._last_json = s
        return s
