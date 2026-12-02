"""Unit tests for the native XInput adapter's normalisation and connect/disconnect handling (no hardware needed).
Run: python -m unittest discover -s tests/desktop -v   (from the repo root)"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "desktop"))
from mi_app.xinput import XInputAdapter, normalise, PAD_ID  # noqa: E402


def raw(**kw):
    base = {"buttons": 0, "lt": 0, "rt": 0, "lx": 0, "ly": 0, "rx": 0, "ry": 0}
    base.update(kw)
    return base


class Normalise(unittest.TestCase):
    def test_axes_scaled_and_y_inverted(self):
        n = normalise(raw(lx=32767, ly=32767, rx=-32768, ry=-32768))
        self.assertEqual(n["axes"][0], 1.0)
        self.assertEqual(n["axes"][1], -1.0, "stick up (+ in XInput) must be -1 like the browser Gamepad API")
        self.assertEqual(n["axes"][2], -1.0)
        self.assertEqual(n["axes"][3], 1.0)

    def test_idle_stick_is_zero_not_drift(self):
        n = normalise(raw())
        self.assertEqual(n["axes"], [0.0, 0.0, 0.0, 0.0])

    def test_dpad_and_face_buttons_standard_layout(self):
        n = normalise(raw(buttons=0x0001 | 0x0008 | 0x1000))     # DPAD up + right + A
        b = n["buttons"]
        self.assertTrue(b[12]["pressed"] and b[15]["pressed"] and b[0]["pressed"])
        self.assertFalse(b[13]["pressed"] or b[14]["pressed"] or b[1]["pressed"])
        self.assertEqual(len(b), 16)

    def test_triggers_are_analog_buttons(self):
        n = normalise(raw(lt=255, rt=100))
        self.assertTrue(n["buttons"][6]["pressed"]); self.assertFalse(n["buttons"][7]["pressed"])
        self.assertAlmostEqual(n["buttons"][7]["value"], 100 / 255, places=3)


class Adapter(unittest.TestCase):
    def make(self, states):
        calls = {"n": 0}

        def read(i):
            calls["n"] += 1
            return states.get(i)
        return XInputAdapter(read=read), calls

    def test_two_pads_have_distinct_stable_slots(self):
        a, _ = self.make({0: raw(ly=20000), 1: raw(lx=-20000)})
        pads = [p for p in a.poll(now=0) if p["connected"]]
        self.assertEqual([p["index"] for p in pads], [0, 1])
        self.assertTrue(all(p["id"] == PAD_ID and p["mapping"] == "standard" for p in pads))

    def test_disconnect_and_reconnect_keep_the_slot(self):
        states = {0: raw(), 1: raw()}
        a, _ = self.make(states)
        a.poll(now=0)
        del states[0]
        pads = a.poll(now=1)
        self.assertFalse(pads[0]["connected"]); self.assertTrue(pads[1]["connected"], "pad in slot 1 must keep index 1")
        states[0] = raw()
        self.assertFalse(a.poll(now=1.5)[0]["connected"], "disconnected slots are only probed once per second")
        self.assertTrue(a.poll(now=2.1)[0]["connected"])

    def test_disconnected_slots_are_not_polled_every_tick(self):
        a, calls = self.make({})
        a.poll(now=0)
        n1 = calls["n"]
        for t in (0.1, 0.2, 0.3, 0.4):
            a.poll(now=t)
        self.assertEqual(calls["n"], n1, "no hardware reads for 4 absent slots inside the probe interval")

    def test_json_only_when_changed(self):
        states = {0: raw()}
        a, _ = self.make(states)
        first = a.poll_json_if_changed()
        self.assertIsNotNone(first)
        self.assertIsNone(a.poll_json_if_changed(), "idle pads must not flood the page")
        states[0] = raw(lx=12000)
        second = a.poll_json_if_changed()
        self.assertIsNotNone(second)
        self.assertEqual(json.loads(second)[0]["axes"][0], round(12000 / 32767, 4))


if __name__ == "__main__":
    unittest.main()
