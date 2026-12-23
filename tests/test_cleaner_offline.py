"""Check the standalone cleaners with the same builder used for releases."""

from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest


class OfflineCleanerTests(unittest.TestCase):
    def test_both_locales_ship_the_local_parser_and_no_external_code(self):
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as directory:
            subprocess.run(
                [sys.executable, "site/build-offline.py", "--output", directory, "--with-cleaner"],
                cwd=root, check=True,
            )
            for locale in ("en", "zh-CN"):
                page = Path(directory) / f"caption-pace-cleaner.{locale}.html"
                html = page.read_text(encoding="utf-8")
                self.assertIn(f'lang="{locale}"', html)
                self.assertIn('rel="canonical"', html)
                self.assertIn("function inspectTrack(", html)
                self.assertIn("function batchZip(", html)
                self.assertIn("function suggestSeparator(", html)
                self.assertIn('id="repair"', html)
                self.assertIn('id="batch-download"', html)
                self.assertIn('id="batch-example"', html)
                self.assertIn("function cleanTrack(", html)
                self.assertIn("function checkExport(", html)
                self.assertIn("function htmlReport(", html)
                self.assertIn('id="report"', html)
                self.assertIn('id="check"', html)
                self.assertEqual(html.count("</title>"), 1)
                self.assertIn('value="zh-hans" selected' if locale == "zh-CN" else 'value="en-us" selected', html)
                self.assertIn("connect-src 'none'", html)
                self.assertIn("MIT License", html)
                self.assertNotIn('rel="stylesheet"', html)
                self.assertNotIn('src="', html)
                self.assertNotIn('href="../', html)
                for pattern in ('<script type="module">(.*?)</script>', '<style>(.*?)</style>'):
                    content, = re.findall(pattern, html, re.DOTALL)
                    digest = b64encode(sha256(content.encode("utf-8")).digest()).decode("ascii")
                    self.assertIn(f"'sha256-{digest}'", html)
