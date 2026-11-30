"""Package the browser-only River Notes pages using their configured public URL."""

import argparse
import html
import os
import re
import shutil
import tempfile
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
# Source HTML keeps its original routes for file:// and the local engine.
PAGES = {"example.html": "", "index.html": "simulator.html", "guide.html": "guide.html"}
ASSETS = (
    "LICENSE", "THIRD_PARTY_NOTICES.md",
    "base.css", "tokens.css", "style.css", "lab.css", "hand-ui.css", "table-view.css",
    "example.css", "guide.css", "cards.js", "simulation.js", "icm.js", "table-view.js",
    "lab-inputs.js", "lab-worker.js", "lab.js", "example-hand-data.js", "example-ev.js", "example.js",
    "assets/cards/back.png", "assets/cards/SOURCE.txt",
)
SOCIAL_IMAGE = "assets/river-notes-social.png"
SOCIAL_ALT = "리버 노트 홀덤 복기 예제. 하트 퀸과 잭으로 상대의 콜 빈도를 바꾸며 베팅 기댓값을 비교해요."


def website_url(value):
    url = urlsplit(value)
    if (url.scheme not in ("https", "http") or not url.hostname or url.username is not None
            or url.password is not None or url.query or url.fragment or "\\" in value
            or any(c.isspace() or ord(c) < 32 for c in value)):
        raise argparse.ArgumentTypeError("Expected an absolute HTTP(S) URL without credentials, query or fragment")
    return value.rstrip("/")


def public_links(page):
    for source, route in PAGES.items():
        page = page.replace(f'href="{source}"', f'href="{route or "./"}"')
    return page.replace(
        '<a href="solver.html">GTO 솔버</a>', '<a href="guide.html#solver">로컬 솔버 안내</a>'
    )


def public_page(source, base, repository_url, verification):
    page = public_links((ROOT / source).read_text(encoding="utf-8"))
    if source == "guide.html":
        page = page.replace('<a href="http://127.0.0.1:3737/river-notes/solver.html">로컬 GTO 솔버</a>',
                            '터미널에 표시된 주소에서 로컬 GTO 솔버')
        if repository_url:
            install = f'<p><a href="{html.escape(repository_url)}#readme">프로젝트 소스와 로컬 솔버 설치 방법</a></p>'
            page = re.sub(r'(<h2 id="solver">.*?</h2>)', lambda m: m[1] + "\n" + install, page, count=1)

    title = html.escape(html.unescape(re.search(r"<title>(.*?)</title>", page).group(1)))
    desc = re.search(r'<meta name="description" content="([^"]+)"', page).group(1)
    canonical = html.escape(base + PAGES[source])
    tags = [
        f'<link rel="canonical" href="{canonical}">',
        '<link rel="sitemap" type="application/xml" href="sitemap.xml">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="River Notes">',
        '<meta property="og:locale" content="ko_KR">',
        f'<meta property="og:title" content="{title}">',
        f'<meta property="og:description" content="{desc}">',
        f'<meta property="og:url" content="{canonical}">',
        f'<meta property="og:image" content="{html.escape(base + SOCIAL_IMAGE)}">',
        '<meta property="og:image:type" content="image/png">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        f'<meta property="og:image:alt" content="{SOCIAL_ALT}">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    if verification and source == "example.html":
        tags.append(f'<meta name="google-site-verification" content="{html.escape(verification)}">')
    return page.replace("</head>", "  " + "\n  ".join(tags) + "\n</head>")


def utility_page(base, redirect=False):
    url = html.escape(base)
    title = "예제 핸드 복기로 이동합니다" if redirect else "페이지를 찾을 수 없어요"
    # The 404 page can be served at deeply nested, nonexistent paths.
    home = "./" if redirect else html.escape(urlsplit(base).path)
    head = (f'<link rel="canonical" href="{url}"><meta http-equiv="refresh" content="0;url=./">'
            if redirect else '<meta name="robots" content="noindex">')
    return f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | River Notes</title>{head}<link rel="stylesheet" href="{home}style.css"></head>
<body><main class="wrap"><h1>{title}</h1><p><a href="{home}">예제 핸드 복기로 이동</a></p></main></body></html>
"""


def write_site(directory, base, repository_url, verification):
    cards = [f"assets/cards/{rank}{suit}.png" for rank in "23456789TJQKA" for suit in "cdhs"]
    for name in [*ASSETS, *cards, SOCIAL_IMAGE]:
        dest = directory / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, dest)
    sitemap = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for source, route in PAGES.items():
        page = public_page(source, base, repository_url, verification)
        (directory / (route or "index.html")).write_text(page, encoding="utf-8")
        ET.SubElement(ET.SubElement(sitemap, "url"), "loc").text = base + route
    ET.ElementTree(sitemap).write(directory / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    if urlsplit(base).path == "/":
        (directory / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {base}sitemap.xml\n", encoding="utf-8")
    (directory / "example.html").write_text(utility_page(base, redirect=True), encoding="utf-8")
    (directory / "404.html").write_text(utility_page(base), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", type=website_url, required=True, help="Configured GitHub Pages URL")
    parser.add_argument("--repository-url", type=website_url, help="Project source and installation instructions")
    parser.add_argument("--output", type=Path, default=ROOT / "_site", help="New or empty output directory")
    args = parser.parse_args()
    target = args.output.absolute()
    if target.is_symlink() or (target.exists() and (not target.is_dir() or any(target.iterdir()))):
        parser.error("Choose a new or empty output directory. Existing files have been preserved.")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as staging:
        directory = Path(staging) / "site"
        directory.mkdir()
        write_site(directory, args.base_url + "/", args.repository_url, os.getenv("GOOGLE_SITE_VERIFICATION", "").strip())
        if target.exists():
            target.rmdir()  # Only removes an empty directory, including on Windows.
        directory.rename(target)
    print(f"Built {args.base_url}/ in {target}")


if __name__ == "__main__":
    main()
