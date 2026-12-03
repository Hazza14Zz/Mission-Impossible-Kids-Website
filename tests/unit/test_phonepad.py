"""Phone controller server: python -m unittest tests/unit/test_phonepad.py"""
import base64, json, os, socket, struct, sys, tempfile, time, unittest, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "desktop"))
from mi_app import phonepad as P  # noqa: E402


class Clock:
    t = 1000.0
    def __call__(self):
        return self.t


class HubTest(unittest.TestCase):
    def setUp(self):
        self.c = Clock(); self.h = P.Hub(self.c)

    def test_slots_reclaim_and_full(self):
        self.assertEqual([self.h.join(f"client{i:03}") for i in range(5)], [0, 1, 2, 3, None])
        self.h.leave(1, None)
        self.assertEqual(self.h.join("client001"), 1)            # same phone comes back to its number
        self.h.leave(2, None)
        self.assertEqual(self.h.join("newphone1"), 2)            # all held: the dropped one is reused

    def test_held_slot_is_not_given_away_while_others_are_free(self):
        self.h.join("aaaaaaaa"); self.h.leave(0, None)
        self.assertEqual(self.h.join("bbbbbbbb"), 1)
        self.assertEqual(self.h.join("aaaaaaaa"), 0)

    def test_silence_releases_then_drops(self):
        self.h.join("aaaaaaaa")
        self.h.update(0, None, ([1.0, 0, 0, 0], [1.0] + [0.0] * 16))
        self.assertTrue(self.h.pads()[0]["buttons"][0]["pressed"])
        self.c.t += P.NEUTRAL_AFTER + 0.1
        pad = self.h.pads()[0]
        self.assertEqual(pad["axes"], [0.0] * 4); self.assertFalse(pad["buttons"][0]["pressed"])
        self.c.t += P.DROP_AFTER
        self.assertEqual(self.h.pads(), [])
        self.assertEqual(self.h.players(), [{"player": 1, "connected": False}])

    def test_physical_controllers_keep_their_index(self):
        self.h.join("aaaaaaaa"); self.h.join("bbbbbbbb")
        self.assertEqual([p["index"] for p in self.h.pads(taken={0})], [1, 2])

    def test_clean_clamps_and_rejects(self):
        a, b = P._clean({"a": [9, -9, "x", float("nan")], "b": [5, -5]})
        self.assertEqual(a, [1.0, -1.0, 0.0, 0.0]); self.assertEqual(b[:2], [1.0, 0.0]); self.assertEqual(len(b), P.BUTTONS)
        for bad in (None, [], {"a": [0], "b": []}, {"a": [0] * 4, "b": [0] * 40}):
            self.assertIsNone(P._clean(bad))


class WS:
    def __init__(self, port, key, client):
        self.s = socket.create_connection(("127.0.0.1", port), timeout=5)
        self.s.sendall((f"GET /ws?k={key}&c={client} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                        f"Sec-WebSocket-Key: {base64.b64encode(os.urandom(16)).decode()}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        self.f = self.s.makefile("rb")
        assert b"101" in self.f.readline()
        while self.f.readline() not in (b"\r\n", b""):
            pass

    def send(self, obj):
        data = json.dumps(obj).encode(); mask = os.urandom(4)
        head = bytes([0x81, 0x80 | len(data)]) if len(data) < 126 else bytes([0x81, 0xFE]) + struct.pack(">H", len(data))
        self.s.sendall(head + mask + bytes(c ^ mask[i % 4] for i, c in enumerate(data)))

    def recv(self):
        _, n = self.f.read(2)
        if n == 126:
            n = struct.unpack(">H", self.f.read(2))[0]
        return json.loads(self.f.read(n))

    def close(self):
        self.f.close(); self.s.close()


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.srv = P.PhoneServer(ROOT / "desktop" / "phone", Path(self.tmp.name), port=0, host="127.0.0.1")
        self.assertTrue(self.srv.start())

    def tearDown(self):
        self.srv.stop(); self.tmp.cleanup()

    def wait(self, fn):
        end = time.time() + 3
        while time.time() < end:
            if fn():
                return True
            time.sleep(0.02)
        return False

    def test_only_the_three_files_are_served(self):
        base = f"http://127.0.0.1:{self.srv.port}"
        for p in ("/", "/pad.js", "/pad.css"):
            self.assertEqual(urllib.request.urlopen(base + p, timeout=3).status, 200)
        for p in ("/api/state", "/phone_key.txt", "/../mi_app/app.py", "/index.html"):
            with self.assertRaises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(base + p, timeout=3)
            self.assertEqual(e.exception.code, 404)

    def test_wrong_key_rejected(self):
        w = WS(self.srv.port, "wrongkey", "abcdefgh12")
        self.assertEqual(w.recv()["t"], "badkey"); w.close()
        self.assertEqual(self.srv.hub.pads(), [])

    def test_join_input_leave_rejoin(self):
        w = WS(self.srv.port, self.srv.key, "abcdefgh12")
        self.assertEqual(w.recv(), {"t": "joined", "player": 1})
        w.send({"a": [0, -1, 0, 0], "b": [1] + [0] * 16, "hb": 1})
        self.assertEqual(w.recv()["t"], "hb")
        pad = self.srv.hub.pads()[0]
        self.assertEqual(pad["axes"][1], -1.0); self.assertTrue(pad["buttons"][0]["pressed"])
        w.close()
        self.assertTrue(self.wait(lambda: not self.srv.hub.pads()))
        w = WS(self.srv.port, self.srv.key, "abcdefgh12")
        self.assertEqual(w.recv()["player"], 1); w.close()

    def test_reset_changes_key_and_clears(self):
        old = self.srv.key
        w = WS(self.srv.port, old, "abcdefgh12"); w.recv()
        self.srv.reset()
        self.assertNotEqual(self.srv.key, old); self.assertEqual(self.srv.hub.players(), [])
        self.assertEqual(w.recv()["t"], "kicked"); w.close()

    def test_info_has_url_and_qr(self):
        i = self.srv.info(["192.168.1.5"])
        self.assertEqual(i["url"], f"http://192.168.1.5:{self.srv.port}/?k={self.srv.key}")
        self.assertTrue(i["qr"].startswith("data:image/png;base64,"))


if __name__ == "__main__":
    unittest.main()
