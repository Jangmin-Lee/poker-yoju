"""Rebuild the three local River Notes charts with the pinned GTOpen engine.

Run after preparing the local solver. The generator starts a private loopback
server, reads its finished saves, and writes the chart JSON only after verifying
the decoded strategies and EV losses against the same live engine and saves.
"""
import contextlib
import json
import math
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import start_solver  # shares the app's pinned checkout, Rust toolchain and cache

TAG = "리버 노트 · 3인 캐시"
VARIANT = "2.5bb"
GAME = "리버 노트 · GTOpen 자체 계산 · 오픈 2.5bb"
DEPTHS = (20, 40, 100)
DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
OUTPUT = ROOT / "charts" / "river-notes-preflop.json"
CONFIG = {
    "positions": ["BTN", "SB", "BB"], "posts": [0, 0.5, 1],
    "ante": 0, "rake_pct": 0, "rake_cap": 0, "limp": False,
    "open_raises": [2.5], "raise_mults": [3], "max_raises": 2,
    "add_allin": True, "allin_threshold": 1.0, "card_removal": False,
    "realization": "leafnet", "leaf_net": "v4",
}
RUN = {"iterations": 1500, "check_every": 100, "target_gap": 0.002}


def fetch(url, body=None):
    request = urllib.request.Request(url, headers={"Content-Type": "application/json"},
                                     data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(request, timeout=90) as response:
        return json.load(response)


@contextlib.contextmanager
def private_engine(work, env, binary):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {**env, "GTOPEN_HOST": "127.0.0.1", "PORT": str(port),
           "GTOPEN_RANGELAB_DIR": str(work / "charts")}
    base = f"http://127.0.0.1:{port}/api/preflop/"
    log = work / "server.log"
    with log.open("w") as out, subprocess.Popen([str(binary)], cwd=work, env=env,
                                                stdout=out, stderr=subprocess.STDOUT) as process:
        try:
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError(log.read_text())
                try:
                    version = fetch(f"http://127.0.0.1:{port}/api/version")
                    if version["commit"] != start_solver.REVISION[:9]:
                        raise RuntimeError("Unexpected server revision: " + str(version))
                    break
                except urllib.error.URLError:
                    time.sleep(0.1)
            else:
                raise RuntimeError("Private engine did not start")
            yield lambda route, body=None: fetch(base + route, body)
        finally:
            process.terminate()


def solve(api, depth):
    cfg = dict(CONFIG, stack=depth)
    tree = api("spot", cfg)
    api("solve", RUN)
    deadline = time.monotonic() + 600
    while True:
        status = api("status")
        if status["state"] == "done":
            break
        if status["state"] != "running" or time.monotonic() > deadline:
            raise RuntimeError(f"{depth}bb solve did not finish: {status}")
        time.sleep(0.3)
    gaps = status["gaps"]
    if len(gaps) != 3 or not all(math.isfinite(g) for g in gaps):
        raise RuntimeError("Invalid per-seat gap")
    if status["realization_note"] or status["multiway_equity_model"] != "coupled_deck_v1":
        raise RuntimeError("Requested continuation model unavailable")
    if sum(gaps) > RUN["target_gap"]:
        raise RuntimeError(f"Depth {depth} missed the requested gap: {sum(gaps)}")
    name = f"RN-{depth}bb"
    api("save", {"name": name})
    print(f"{depth}bb: {status['iteration']} iterations, summed gap {sum(gaps):.7f} bb/hand", flush=True)
    return name, {"depth": depth, "iteration": status["iteration"],
                  "gaps_bb_per_hand": gaps, "gap_total_bb_per_hand": sum(gaps),
                  "tree_nodes": tree["nodes"], "multiway_equity_model": status["multiway_equity_model"]}


def build_reader(work, env):
    # The normal HTTP endpoint exposes strategies but not per-action EVs.
    # Compile a read-only save inspector beside a temporary copy of the
    # exact crate that performed the solve, reusing its checkpoint evaluator.
    engine = start_solver.UPSTREAM
    build = work / "build"
    (build / "crates").mkdir(parents=True)
    for name in ("Cargo.toml", "Cargo.lock"):
        shutil.copy2(engine / name, build / name)
    shutil.copytree(engine / "crates/solver", build / "crates/solver")
    shutil.copytree(engine / "crates/server", build / "crates/server")
    for name in ("tools/datagen/mixes.json", "cache/contextual/ignition-nl10-reraise-v1.json",
                 "research/preflop-evolution/behavior/pass3/evidence-metadata.json"):
        (build / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(engine / name, build / name)
    src = build / "crates/solver/src"
    shutil.copy2(Path(__file__).with_name("chart_action_values.rs"), src / "preflop/river_chart.rs")
    with (src / "preflop/mod.rs").open("a") as f:
        f.write("\n// Modified by River Notes to expose the preflop chart reader.\npub mod river_chart;\n")
    (src / "bin/river-chart-reader.rs").write_text(
        'fn main() { let save = std::env::args().nth(1).expect("save path");\n'
        '  let data = solver::preflop::river_chart::extract(&save).expect("read solve");\n'
        '  serde_json::to_writer(std::io::stdout().lock(), &data).unwrap(); }\n')
    subprocess.run(["cargo", "build", "--offline", "--locked", "--release", "-p", "solver",
                    "--bin", "river-chart-reader"], cwd=build,
                   env={**env, "CARGO_TARGET_DIR": str(build / "target")}, check=True)
    return build / "target/release" / ("river-chart-reader" + start_solver.EXE)


def action_code(action):
    kind = action["kind"]
    if kind == "raise":
        return f"R{action['to']:g}"
    return {"fold": "F", "check": "X", "call": "C", "jam": "RAI"}[kind]


def quantize(value, max_digit=63):
    if not math.isfinite(value) or value < 0:
        raise ValueError(f"Invalid chart value {value}")
    return min(max_digit, math.floor(value + 0.5))


def encode_row(row, order, loss=False):
    digits = (quantize(9 * math.log1p(row[i] / 0.02)) if loss else quantize(63 * row[i])
              for i in order)
    return "".join(DIGITS[i] for i in digits)


def encode(node, order, depth):
    view = node["view"]
    actor = view["actor"]
    actions = []
    for a in view["actions"]:
        kind = action_code(a)
        all_in = kind == "RAI" or a["kind"] == "call" and a["to"] >= depth
        actions.append([kind, kind[0], a["to"], int(all_in), a["freq"]])
    history = []
    raisers, callers = [], []
    last_raise_allin = False
    for h in view["history"][:-1]:
        action = h["actions"][h["chosen"]]
        who = CONFIG["positions"].index(h["actor_pos"])
        history.append(action_code(action))
        if action["kind"] in ("raise", "jam"):
            raisers.append(who)
            last_raise_allin = action["kind"] == "jam"
            callers.clear()
        elif action["kind"] == "call":
            callers.append(who)
    if not raisers:
        family = "RFI"
    elif last_raise_allin:
        family = "OpenVsJam" if actor in raisers[:-1] else ("BBvsJam" if actor == 2 else "vsJam")
    elif len(raisers) > 1:
        family = "vs3bet"
    elif callers:
        family = "Squeeze"
    else:
        family = "BBvsOpen" if actor == 2 else "vsOpen"
    values = node["action_evs"]
    best_by_hand = [max(action_values) for action_values in zip(*values)]
    strategy = view["strategy"]
    freqs = [encode_row(strategy[i:i+169], order) for i in range(0, len(strategy), 169)]
    losses = [encode_row([best - value for best, value in zip(best_by_hand, vs)], order, True)
              for vs in values]
    return [family, TAG, GAME, 3, depth, actor, raisers[-1] if raisers else -1,
            callers[-1] if callers else -1, view["actor_pos"], actions, freqs, losses,
            encode_row(view["reach"], order), "-".join(history), VARIANT]


def verify(api, depth, nodes, packed, hands):
    """Read the installed v1 records through both real Range Lab endpoints."""
    base = {"depth": depth, "tag": TAG, "variant": VARIANT}
    max_freq_error, max_range_error, max_unsaturated_loss_error = 0, 0, 0
    max_action_error = 0
    saturation_count = 0
    for node, record in zip(nodes, packed):
        view = node["view"]
        query = dict(base, path=node["path"])
        chart = api("rangelab/node", query)
        assert chart["chart"] and view["actor"] == chart["actor"], query
        assert chart["invested"] == view["invested"] and chart["pot"] == view["pot"], query
        assert [(a["kind"], a["to"]) for a in view["actions"]] == [
            (a["kind"], a["to"]) for a in chart["actions"]], query
        for a, b in zip(chart["actions"], view["actions"]):
            max_action_error = max(max_action_error, abs(a["freq"] - b["freq"]))
        spot = api("rangelab/spot", {"id": chart["chart"]["id"]})
        assert view["actor_pos"] == spot["hero_pos"] and spot["hist"] == record[13]
        assert len(spot["ev_loss"]) == len(view["strategy"])
        for x, y in zip(chart["strategy"], view["strategy"]):
            max_freq_error = max(max_freq_error, abs(x - y))
        for x, y in zip(spot["reach"], view["reach"]):
            max_range_error = max(max_range_error, abs(x - y))
        for hand, values in enumerate(zip(*node["action_evs"])):
            best = max(values)
            for a, value in enumerate(values):
                loss = best - value
                digit = quantize(9 * math.log1p(loss / 0.02))
                actual = spot["ev_loss"][169 * a + hand]
                expected = 0.02 * math.expm1(digit / 9)
                assert abs(actual - expected) < 1e-6, (query, hands[hand], actual, expected)
                if loss > 0.02 * math.expm1(7):
                    saturation_count += 1
                else:
                    max_unsaturated_loss_error = max(max_unsaturated_loss_error, abs(actual - loss))
    assert max_freq_error < 0.024 and max_range_error <= 0.5 / 63 + 1e-6
    return {"max_strategy_rounding_error": max_freq_error, "max_reach_rounding_error": max_range_error,
            "max_range_wide_action_frequency_error": max_action_error,
            "loss_values_above_format_max": saturation_count,
            "max_unsaturated_loss_rounding_error_bb": max_unsaturated_loss_error}


def main():
    upstream = start_solver.UPSTREAM
    if subprocess.check_output(["git", "-C", str(upstream), "rev-parse", "HEAD"], text=True).strip() != start_solver.REVISION:
        raise RuntimeError("The pinned GTOpen checkout is required")
    binary = upstream / ("target/release/gto-server" + start_solver.EXE)
    env = start_solver.build_environment()
    env.update(SOLVER_THREADS="4", RAYON_NUM_THREADS="4")
    with tempfile.TemporaryDirectory(prefix="river-preflop-charts-") as tmp:
        work = Path(tmp)
        (work / "cache").mkdir()
        for name in ("preflop_eq169.bin", "leaf_net_v4.bin", "realization_fit.json"):
            shutil.copyfile(upstream / "cache" / name, work / "cache" / name)
        (work / "charts").mkdir()
        shutil.copyfile(upstream / "CHANGELOG.md", work / "CHANGELOG.md")
        (work / ".git").write_text("gitdir: " + str(upstream / ".git"))
        with private_engine(work, env, binary) as api:
            prepared = [solve(api, depth) for depth in DEPTHS]
            reader = build_reader(work, env)
            full = []
            entries = []
            for name, meta in prepared:
                depth = meta["depth"]
                save = work / "saves/preflop" / (name + ".gtop")
                output = subprocess.check_output([str(reader), str(save)], cwd=work, env=env)
                game = json.loads(output)
                assert game["iteration"] == meta["iteration"]
                order = sorted(range(169), key=game["hands"].__getitem__)
                nodes = sorted(game["rows"], key=lambda node: node["path"])
                api("load", {"name": name})
                for node in nodes:
                    live = api("node", {"path": node["path"]})
                    live_strategy, saved_strategy = live["strategy"], node["view"]["strategy"]
                    assert len(live_strategy) == len(saved_strategy)
                    assert all(abs(a - b) < 0.000001 for a, b in zip(live_strategy, saved_strategy)), node["path"]
                records = [encode(node, order, depth) for node in nodes]
                entries.extend(records)
                meta["chart_count"] = len(records)
                meta["low_reach_histories"] = [record[13] for node, record in zip(nodes, records)
                                                if node["view"]["low_reach"]]
                full.append((meta, nodes, records, game["hands"]))
            data = {
                "v": 1,
                "metadata": {"source": "리버 노트가 GTOpen으로 직접 계산한 프리플롭 전략",
                             "engine_revision": start_solver.REVISION, "model": "leafnet_v4",
                             "config": CONFIG, "run": RUN, "solutions": [m for m, *_ in full],
                             "encoding": {"frequency_levels": 64, "loss_unit": "bb",
                                          "loss_max_bb": 0.02 * math.expm1(7),
                                          "loss_formula": "round(9 * ln(1 + (max_action_EV - action_EV) / 0.02)), clamped to [0,63]"}},
                "spots": entries,
            }
            path = work / "charts" / OUTPUT.name
            path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            assert api("rangelab")["total"] == len(entries), "Range Lab did not load every chart"
            for meta, nodes, records, hands in full:
                meta["verification"] = verify(api, meta["depth"], nodes, records, hands)
            # Atomic install only after the actual loader has decoded every record.
            OUTPUT.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=OUTPUT.parent, delete=False, mode="w", encoding="utf-8") as dst:
                json.dump(data, dst, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                dst.write("\n")
            os.chmod(dst.name, 0o644)
            os.replace(dst.name, OUTPUT)
            print(f"{len(entries)} verified charts written to {OUTPUT}")


if __name__ == "__main__":
    main()
