"""Start River Notes and its pinned GTOpen engine on the same loopback origin."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import webbrowser


ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".river-engine"
UPSTREAM = CACHE / "upstream"
REPOSITORY = "https://github.com/MatthewPDingle/GTOpen.git"
REVISION = "52ea4732f533c0e8aa64e651a5e9d527c95960ff"
TOOLCHAIN = "1.98.0"
EXE = ".exe" if os.name == "nt" else ""
CHART_FILE = ROOT / "charts" / "river-notes-preflop.json"
PUBLIC_FILES = (
    "LICENSE", "THIRD_PARTY_NOTICES.md",
    "index.html", "solver.html", "guide.html",
    "example.html", "example.js", "example-ev.js", "example-hand-data.js", "example.css",
    "cards.js", "icm.js", "simulation.js", "table-view.js",
    "lab-inputs.js", "lab-worker.js", "lab.js", "solver-ui.js", "engine-ko.js",
    "engine-ko-locale.js", "engine-ko-common.js", "engine-ko-postflop.js", "engine-ko-preflop.js",
    "engine-ko-models.js", "engine-ko-terms.js", "engine-ko-terms.css",
    "style.css", "base.css", "tokens.css", "hand-ui.css", "lab.css",
    "table-view.css", "solver.css", "engine-ko.css",
)


def ensure_checkout():
    UPSTREAM.mkdir(parents=True, exist_ok=True)
    git = ["git", "-C", str(UPSTREAM)]
    if not (UPSTREAM / ".git").is_dir():
        subprocess.run([*git, "init", "--quiet"], check=True)
    head = subprocess.run([*git, "rev-parse", "--verify", "--quiet", "HEAD"],
                          capture_output=True, text=True)
    if head.stdout.strip() == REVISION:
        return
    if head.returncode == 0:
        raise RuntimeError("엔진 폴더가 다른 버전을 사용 중입니다. 기존 작업과 저장 파일을 보존하려면 폴더 이름을 변경한 뒤 다시 실행해 주세요.")
    print("GTOpen 소스와 계산 모델을 받습니다.", flush=True)
    subprocess.run([*git, "fetch", "--depth", "1", REPOSITORY, REVISION], check=True)
    subprocess.run([*git, "checkout", "--detach", REVISION], check=True)


def build_environment():
    env = os.environ.copy()
    local_bin = CACHE / "cargo" / "bin"
    if not (local_bin / ("rustup" + EXE)).is_file():
        rustc = shutil.which("rustc")
        if rustc and shutil.which("cargo"):
            version = subprocess.check_output([rustc, "--version"], text=True)
            match = re.search(r"rustc (\d+)\.(\d+)", version)
            if match and tuple(map(int, match.groups())) >= (1, 98):
                return env

    env.update(CARGO_HOME=str(CACHE / "cargo"), RUSTUP_HOME=str(CACHE / "rustup"),
               RUSTUP_TOOLCHAIN=TOOLCHAIN, RUSTUP_INIT_SKIP_PATH_CHECK="yes")
    env["PATH"] = str(local_bin) + os.pathsep + env.get("PATH", "")
    rustup = local_bin / ("rustup" + EXE)
    if rustup.is_file():
        subprocess.run([str(rustup), "run", "--install", TOOLCHAIN, "rustc", "--version"],
                       env=env, check=True)
        return env

    machines = {"arm64": "aarch64", "aarch64": "aarch64", "amd64": "x86_64", "x86_64": "x86_64"}
    hosts = {"Darwin": "apple-darwin", "Linux": "unknown-linux-gnu", "Windows": "pc-windows-msvc"}
    arch, host = machines.get(platform.machine().lower()), hosts.get(platform.system())
    if not arch or not host:
        raise RuntimeError("이 환경에서는 Rust 1.98 이상을 설치한 뒤 다시 실행해 주세요.")
    name = "rustup-init" + EXE
    url = f"https://static.rust-lang.org/rustup/dist/{arch}-{host}/{name}"
    installer = CACHE / "bootstrap" / name
    installer.parent.mkdir(exist_ok=True)
    print("프로젝트 폴더에 Rust 도구를 설치합니다.", flush=True)
    with urllib.request.urlopen(url + ".sha256", timeout=60) as response:
        checksum = response.read().decode().split()[0]
    with urllib.request.urlopen(url, timeout=120) as response, installer.open("wb") as output:
        shutil.copyfileobj(response, output)
    if hashlib.sha256(installer.read_bytes()).hexdigest() != checksum:
        raise RuntimeError("Rust 설치 파일의 체크섬이 일치하지 않습니다. 다시 실행해 주세요.")
    installer.chmod(0o755)
    subprocess.run([str(installer), "-y", "--no-modify-path", "--profile", "minimal",
                    "--default-toolchain", TOOLCHAIN], env=env, check=True)
    return env


def install_charts():
    # Only replace this project's own file. GTOpen indexes local chart files
    # by timestamp and size, including while its server is running.
    data = CHART_FILE.read_bytes()
    pack = json.loads(data)
    folder = UPSTREAM / "cache" / "rangelab"
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / CHART_FILE.name
    if not target.exists() or target.read_bytes() != data:
        with tempfile.TemporaryDirectory(dir=folder) as staging:
            pending = Path(staging) / CHART_FILE.name
            pending.write_bytes(data)
            os.replace(pending, target)
    return {"tag": pack["spots"][0][1], "metadata": pack["metadata"]}


def mount_pages():
    # Serve only the UI and its public documentation. The engine owns / and /api.
    target = UPSTREAM / "web" / "river-notes"
    target.mkdir(exist_ok=True)
    # Previous installations copied these retired assets into the served directory.
    for name in ("simple.html", "simple-ui.css", "app.js", "ev.js"):
        (target / name).unlink(missing_ok=True)
    files = [*PUBLIC_FILES]
    if (ROOT / "guide.css").is_file():
        files.append("guide.css")
    for name in files:
        shutil.copy2(ROOT / name, target / name)
    shutil.copytree(ROOT / "assets", target / "assets", dirs_exist_ok=True)
    (target / "docs").mkdir(exist_ok=True)
    for document in (ROOT / "docs").glob("*.md"):
        shutil.copy2(document, target / "docs" / document.name)
    shutil.copy2(UPSTREAM / "LICENSE", target / "GTOpen-LICENSE.txt")
    original = (UPSTREAM / "web" / "index.html").read_text(encoding="utf-8")
    page = original.replace('<html lang="en">',
        '<!-- Modified by River Notes from GTOpen web/index.html for the Korean solver interface. -->\n'
        '<html lang="ko" class="rn-korean">', 1)
    page = page.replace('<head>', '<head>\n<base href="/">')
    page = page.replace('<title>GTOpen — Poker Solver</title>', '<title>고급 GTO 솔버 · 리버 노트</title>')
    styles = ('<link rel="stylesheet" href="/river-notes/engine-ko.css">\n'
              '<link rel="stylesheet" href="/river-notes/engine-ko-terms.css">')
    # Translate a tooltip before upstream measures it. Keep the English source
    # attributes intact because the solver also edits and combines them.
    tooltip = (UPSTREAM / "web/js/tooltip.js").read_text(encoding="utf-8")
    tooltip = tooltip.replace("'./tip_place.js'", "'/js/tip_place.js'")
    tooltip = tooltip.replace("  describe(t);", "  globalThis.RiverKorean.render(tipEl);\n  describe(t);")
    (target / "tooltip-ko.js").write_text(
        "// Modified by River Notes from GTOpen web/js/tooltip.js to translate tooltip content.\n" + tooltip,
        encoding="utf-8")
    # Search the names displayed by the Korean model library as well as the
    # upstream keys. Edits, storage and API calls still use the canonical name.
    preflop = (UPSTREAM / "web/js/preflop_lab.js").read_text(encoding="utf-8")
    preflop = preflop.replace("from './", "from '/js/")
    preflop = preflop.replace("m.name.toLowerCase().includes(search)",
        "(m.name.toLowerCase().includes(search) || "
        "RiverKorean.translate(modelDisplayName(m.name)).toLowerCase().includes(search))")
    preflop = preflop.replace('`${S.positions[i]} ${m.label}`.toLowerCase().includes(search)',
        "([S.positions[i], m.label, RiverKorean.translate(m.label)].join(' ').toLowerCase().includes(search))")
    (target / "preflop-lab-ko.js").write_text(
        "// Modified by River Notes from GTOpen web/js/preflop_lab.js to support Korean search.\n" + preflop,
        encoding="utf-8")
    imports = '<script type="importmap">{"imports":{"/js/tooltip.js":"/river-notes/tooltip-ko.js","/js/preflop_lab.js":"/river-notes/preflop-lab-ko.js"}}</script>'
    chart_info = json.dumps(install_charts(), ensure_ascii=False).replace("<", "\\u003c")
    chart_meta = f'<script type="application/json" id="rn-chart-meta">{chart_info}</script>'
    page = page.replace('</head>', f'{styles}\n{imports}\n{chart_meta}\n</head>')
    scripts = ("engine-ko-locale.js", "engine-ko-common.js", "engine-ko-postflop.js", "engine-ko-preflop.js", "engine-ko-models.js", "engine-ko-terms.js")
    additions = '\n'.join(f'<script src="/river-notes/{name}"></script>' for name in scripts)
    additions += '\n<script type="module" src="/river-notes/engine-ko.js"></script>'
    (target / "advanced.html").write_text(page.replace("</body>", additions + "\n</body>"), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description="River Notes 한국어 GTO 솔버")
    parser.add_argument("--port", type=int, default=3737, help="로컬 서버 포트")
    parser.add_argument("--gpu", action="store_true", help="NVIDIA CUDA 지원 빌드")
    parser.add_argument("--open", action="store_true", help="서버가 준비되면 브라우저 열기")
    parser.add_argument("--prepare-only", action="store_true", help="빌드와 화면 설치 후 종료")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("포트 범위는 1~65535입니다.")
    ensure_checkout()
    env = build_environment()
    build = ["cargo", "build", "--locked", "--release", "-p", "server"]
    if args.gpu:
        build += ["--features", "gpu"]
    subprocess.run(build, cwd=UPSTREAM, env=env, check=True)
    mount_pages()
    if args.prepare_only:
        return 0
    env.update(PORT=str(args.port), GTOPEN_HOST="127.0.0.1")
    # Explicit library folders override GTOpen's default search path. Include
    # our pack alongside them without copying into a user's external library.
    if env.get("GTOPEN_RANGELAB_DIR", "").strip():
        folders = env["GTOPEN_RANGELAB_DIR"].split(";")
        installed = {CHART_FILE.parent.resolve(), (UPSTREAM / "cache/rangelab").resolve()}
        if not any((UPSTREAM / path.strip()).resolve() in installed
                   for path in folders if path.strip()):
            env["GTOPEN_RANGELAB_DIR"] += ";" + str(CHART_FILE.parent)
    url = f"http://127.0.0.1:{args.port}/river-notes/solver.html"
    print(f"한국어 솔버  {url}", flush=True)
    target = Path(env.get("CARGO_TARGET_DIR", "target"))
    binary = UPSTREAM / target / "release" / ("gto-server" + EXE)
    os.chdir(UPSTREAM)
    if args.open:
        # A second double-click should reopen the existing Korean UI.
        def ready():
            try:
                with urllib.request.urlopen(url, timeout=1) as response:
                    return "River Notes" in response.read(4096).decode("utf-8", errors="ignore")
            except OSError:
                return False
        if ready():
            webbrowser.open(url)
            return 0
        with subprocess.Popen([str(binary)], env=env) as process:
            try:
                for _ in range(120):
                    if process.poll() is not None:
                        return process.returncode
                    if ready():
                        webbrowser.open(url)
                        break
                    time.sleep(0.25)
                return process.wait()
            except KeyboardInterrupt:
                if process.poll() is None:
                    process.terminate()
                return 0
    os.execve(str(binary), [str(binary)], env)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit(f"솔버를 시작할 수 없습니다. {error}")
