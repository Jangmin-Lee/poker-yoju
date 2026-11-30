"""Check the public artifact with the same build entry point as GitHub Actions."""

import os
import subprocess
import sys
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.tags = []
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def values(self, tag, attribute, **match):
        return [attrs[attribute] for name, attrs in self.tags
                if name == tag and attribute in attrs and match.items() <= attrs.items()]


class PagesBuild(unittest.TestCase):
    def build(self, base, token=""):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        out = Path(folder.name) / "site"
        subprocess.run(
            [sys.executable, str(ROOT / "tools/build_pages.py"), "--base-url", base, "--output", str(out)],
            env={**os.environ, "GOOGLE_SITE_VERIFICATION": token}, check=True, capture_output=True,
        )
        return out

    def test_project_site_links_stay_under_the_repository_path(self):
        base = "https://holder.github.io/a-fork/"
        site = self.build(base)
        routes = {"index.html": "", "simulator.html": "simulator.html", "guide.html": "guide.html"}
        sitemap = ET.parse(site / "sitemap.xml")
        self.assertEqual({node.text for node in sitemap.findall(".//{*}loc")}, {base + r for r in routes.values()})
        guide_links = Page(site / "guide.html").values("a", "href")
        for name in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
            self.assertIn(name, guide_links)
            self.assertEqual((site / name).read_bytes(), (ROOT / name).read_bytes())
        for filename, route in routes.items():
            with self.subTest(page=filename):
                doc = Page(site / filename)
                self.assertEqual(doc.values("link", "href", rel="canonical"), [base + route])
                self.assertEqual(doc.values("meta", "content", property="og:url"), [base + route])
                self.assertEqual(doc.values("meta", "content", name="google-site-verification"), [])
                image, = doc.values("meta", "content", property="og:image")
                self.assertTrue(image.startswith(base) and (site / image[len(base):]).is_file())
                links = doc.values("a", "href")
                self.assertIn("guide.html#solver", links)
                for target in links + doc.values("script", "src") + doc.values("link", "href"):
                    url = urlsplit(urljoin(base + route, target))
                    self.assertNotIn(url.hostname, {"localhost", "127.0.0.1"})
                    if url.hostname == "holder.github.io":
                        self.assertTrue(url.path.startswith("/a-fork/"), target)
                        self.assertTrue((site / (url.path[len("/a-fork/"):] or "index.html")).is_file(), target)
        for excluded in (".git", ".river-engine", "start_solver.py", "solver-ui.js", "robots.txt"):
            self.assertFalse((site / excluded).exists(), excluded)

    def test_root_domain_sitemap_and_home_verification(self):
        base = "https://river.example/"
        token = 'example<&"token'
        site = self.build(base, token)
        self.assertIn("Sitemap: " + base + "sitemap.xml", (site / "robots.txt").read_text())
        self.assertEqual(Page(site / "index.html").values("meta", "content", name="google-site-verification"), [token])
        self.assertEqual(Page(site / "guide.html").values("meta", "content", name="google-site-verification"), [])
        self.assertEqual(Page(site / "example.html").values("link", "href", rel="canonical"), [base])
        self.assertIn("noindex", Page(site / "404.html").values("meta", "content", name="robots"))


if __name__ == "__main__":
    unittest.main()
