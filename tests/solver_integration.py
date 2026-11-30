"""Check the Korean pages and a known river solution on a separate local engine."""

import json
import socket
import subprocess
import sys
import time
import unittest
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


class KoreanSolverIntegration(unittest.TestCase):
    def setUp(self):
        with socket.socket() as reservation:
            reservation.bind(("127.0.0.1", 0))
            port = reservation.getsockname()[1]
        self.origin = f"http://127.0.0.1:{port}"
        proc = subprocess.Popen([sys.executable, "start_solver.py", "--port", str(port)], cwd=ROOT)
        self.addCleanup(self.stop_server, proc)
        for _ in range(240):
            self.assertIsNone(proc.poll(), "The test engine exited during startup")
            try:
                self.fetch("/api/version")
                return
            except OSError:
                time.sleep(0.25)
        self.fail("Run python3 start_solver.py --prepare-only before this test")

    @staticmethod
    def stop_server(proc):
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)

    def fetch(self, path, data=None):
        request = urllib.request.Request(self.origin + path)
        if data is not None:
            request.add_header("Content-Type", "application/json")
            request.data = json.dumps(data).encode()
        with urllib.request.urlopen(request, timeout=10) as response:
            if response.headers.get_content_type() == "application/json":
                return json.load(response)
            return response.read().decode()

    def test_installed_preflop_charts_and_flop_export(self):
        pack = json.loads((ROOT / "charts/river-notes-preflop.json").read_text(encoding="utf-8"))
        game_tag = pack["spots"][0][1]
        library = self.fetch("/api/preflop/rangelab")
        game = next(game for game in library["games"] if game["tag"] == game_tag)
        self.assertEqual(game["positions"], ["BTN", "SB", "BB"])
        self.assertEqual(game["spots"], len(pack["spots"]))
        variant, = game["variants"]
        self.assertEqual(sorted(variant["depths"]), [20, 40, 100])
        for depth in variant["depths"]:
            with self.subTest(depth=depth):
                request = {"tag": game_tag, "depth": depth, "variant": variant["key"], "path": []}
                for seat, choice in [("BTN", "raise"), ("SB", "fold"), ("BB", "call")]:
                    node = self.fetch("/api/preflop/rangelab/node", request)
                    self.assertEqual(node["actor_pos"], seat)
                    self.assertEqual(len(node["strategy"]), 169 * len(node["actions"]))
                    for hand in range(169):
                        self.assertAlmostEqual(sum(node["strategy"][hand::169]), 1, places=6)
                    index = next(i for i, a in enumerate(node["actions"]) if a["kind"] == choice)
                    request["path"].append(index)
                flop = self.fetch("/api/preflop/rangelab/node", request)
                self.assertTrue(flop["exportable"])
                spot = self.fetch("/api/preflop/rangelab/export", request)
                self.assertEqual((spot["oop_pos"], spot["ip_pos"]), ("BB", "BTN"))
                self.assertEqual(spot["pot_bb"], 5.5)
                self.assertEqual(spot["eff_stack_bb"], depth - 2.5)
                self.assertTrue(spot["range_ip"] and spot["range_oop"])

    def test_korean_mount_and_river_strategy(self):
        version = self.fetch("/api/version")
        self.assertEqual((version["version"], version["commit"]), ("1.14.3", "52ea4732f"))
        self.assertIn("solver-ui.js", self.fetch("/river-notes/solver.html"))
        self.assertIn("포커 EV 처음 읽기", self.fetch("/river-notes/guide.html"))
        example = self.fetch("/river-notes/example.html")
        for asset in ("example.js", "example-ev.js", "example-hand-data.js", "example.css"):
            self.assertIn(asset, example)
            self.assertEqual(self.fetch("/river-notes/" + asset), (ROOT / asset).read_text(encoding="utf-8"))
        advanced = self.fetch("/river-notes/advanced.html")
        self.assertIn('<base href="/">', advanced)
        self.assertIn('<html lang="ko"', advanced)
        for script in ("engine-ko.js", "engine-ko-locale.js", "engine-ko-preflop.js",
                       "engine-ko-postflop.js", "engine-ko-models.js", "engine-ko-terms.js", "preflop-lab-ko.js", "tooltip-ko.js"):
            self.assertIn(script, advanced)
            self.assertTrue(self.fetch("/river-notes/" + script))
        self.assertIn("RiverKorean.render(tipEl)", self.fetch("/river-notes/tooltip-ko.js"))
        self.assertNotIn("engine-ko.js", self.fetch("/"))
        no_bet = {"bet": "", "raise": "", "donk": ""}
        spot = {
            "board": "QcJc9c3d2d", "range_oop": "AcKc,8h7h", "range_ip": "QdQh",
            "starting_pot": 100, "effective_stack": 100, "allin_threshold": 100,
            "add_allin": False, "oop": [no_bet, no_bet, dict(no_bet, bet="100")],
            "ip": [no_bet] * 3,
        }
        self.fetch("/api/spot", spot)
        self.fetch("/api/solve", {"max_iterations": 3000, "target_exploit_pct": 0,
                                  "check_every": 100, "algorithm": "dcfr"})
        deadline = time.monotonic() + 30
        while True:
            status = self.fetch("/api/status")
            self.assertFalse(status.get("error"))
            if status["state"] == "done":
                break
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.1)
        self.assertLess(status["exploit_pct"], 0.1)
        node = self.fetch("/api/node", {"path": []})
        self.assertEqual([a["kind"] for a in node["actions"]], ["check", "bet"])
        hands = node["players"][0]["hands"]
        self.assertEqual(sorted(hand["eq"] for hand in hands), [0.0, 1.0])
        for hand in hands:
            if hand["eq"] == 1:
                self.assertGreater(hand["strategy"][1], 0.97)
                self.assertAlmostEqual(hand["ev"], 150, delta=3)
            else:
                self.assertAlmostEqual(hand["strategy"][1], 0.50, delta=0.05)
        reply = self.fetch("/api/node", {"path": [{"type": "action", "index": 1}]})
        call_index = next(i for i, a in enumerate(reply["actions"]) if a["kind"] == "call")
        self.assertAlmostEqual(reply["players"][1]["hands"][0]["strategy"][call_index], 0.5, delta=0.07)


if __name__ == "__main__":
    unittest.main()
