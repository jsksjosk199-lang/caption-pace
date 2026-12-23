import json
from codecs import BOM_UTF16_BE, BOM_UTF16_LE, BOM_UTF8
import subprocess
import sys
import tempfile
import unittest
from dataclasses import asdict
from pathlib import Path

from caption_pace.audit import Limits, analyze
from caption_pace.report import html_report, text_report

ROOT = Path(__file__).resolve().parents[1]


class AuditTests(unittest.TestCase):
    def run_audit(self, text, file_format="srt"):
        return analyze(text, file_format, "example." + file_format, Limits())

    def test_vtt_space_rows_keep_their_text_line_numbers_and_empty_screen(self):
        vtt = ("WEBVTT\nKind: captions\n\n00:00.000 --> 00:01.300 align:start\n \n42\n\n"
               "00:01.300 --> 00:01.310\n \n \n\n00:01.310 --> 00:03.000\nA\n\t\nB\n")
        result = self.run_audit(vtt, "vtt")
        self.assertEqual(result["finding_counts"], {"empty-cue": 1, "short-duration": 1})
        self.assertEqual([c["line"] for c in result["cues"]], [4, 8, 12])
        self.assertEqual([c["text"] for c in result["cues"]], [" \n42", " \n ", "A\n\t\nB"])
        # Tolerate whitespace as an accidental separator before the next cue or identifier.
        for gap in [" \n", "\t\n \n", " \nnext\n", " \nNOTE private reminder\n\n"]:
            data = "WEBVTT\n\n00:00.000 --> 00:01.000\nOne\n" + gap + "00:01.000 --> 00:02.000\nTwo"
            report = self.run_audit(data, "vtt")
            self.assertEqual(report["finding_counts"], {})
            self.assertEqual(report["cue_count"], 2)
            self.assertEqual([c["text"].strip() for c in report["cues"]], ["One", "Two"])

    def test_count_labels_in_text_and_html(self):
        first = "1\n00:00:00,000 --> 00:00:01,000\nOkay."
        for snippet, cues, findings in [
            ("", "0 cues", "1 finding"),
            (first, "1 cue", "0 findings"),
            (first.replace("01,000", "00,500"), "1 cue", "1 finding"),
            (first.replace("01,000", "00,100"), "1 cue", "2 findings"),
            (first + "\n\n2\n00:00:01,040 --> 00:00:03,000\nGo.", "2 cues", "1 finding"),
        ]:
            with self.subTest(snippet=snippet):
                report = {"limits": asdict(Limits()), "files": [self.run_audit(snippet)]}
                self.assertEqual(text_report(report).splitlines()[0], f"example.srt  {cues}, {findings}")
                self.assertIn(f"<p>{cues} · {findings}</p>", html_report(report))

    def test_demo_codes_and_short_gap(self):
        example = (ROOT / "examples" / "field-notes.srt").read_text(encoding="utf-8")
        report = self.run_audit(example)
        self.assertEqual(report["cue_count"], 4)
        self.assertEqual(set(report["finding_counts"]),
                         {"fast-reading", "long-line", "overlap", "short-duration", "short-gap"})
        issue = next(issue for issue in report["findings"] if issue["code"] == "short-gap")
        self.assertEqual(issue["line"], 6)
        self.assertEqual(issue["evidence"]["gap_ms"], 55)

    def test_vtt_supports_bom_notes_cue_settings_and_cjk(self):
        payload = "\ufeffWEBVTT Review\r\n\r\nNOTE text\r\nignored\r\n\r\nmarker\r\n"
        payload += "00:00:00.010 --> 00:03.010 align:start\r\n<v Guide>你 好&amp; café<br />e\u0301"
        report = self.run_audit(payload, "vtt")
        self.assertFalse(report["findings"])
        cue = report["cues"][0]
        self.assertEqual(cue["identifier"], "marker")
        self.assertEqual(cue["text"], "你 好& café\ne\u0301")
        self.assertEqual(cue["characters"], 8)
        self.assertEqual(cue["duration_ms"], 3000)
        self.assertEqual(cue["cps"], 2.667)

    def test_nested_and_unsorted_cues_use_real_intersection(self):
        payload = (
            "1\n00:00:00,000 --> 00:00:10,000\nOne\n\n"
            "2\n00:00:05,000 --> 00:00:06,000\nTwo\n\n"
            "3\n00:00:02,000 --> 00:00:04,000\nThree\n\n"
            "4\n00:00:10,000 --> 00:00:11,000\nTouch"
        )
        report = self.run_audit(payload)
        evidence = {issue["cue"]: issue["evidence"] for issue in report["findings"]
                    if issue["code"] == "overlap"}
        self.assertEqual(evidence, {
            2: {"other_cue": 1, "overlap_ms": 1000},
            3: {"other_cue": 1, "overlap_ms": 2000},
        })
        self.assertEqual(report["finding_counts"], {"out-of-order": 1, "overlap": 2})

    def test_reports_bad_and_nonpositive_timing(self):
        payload = "1\n00:60:00,000 --> 00:00:10,000\nBad\n\n2\n00:00:03,010 --> 00:00:02,010\nEnd"
        report = self.run_audit(payload)
        self.assertEqual(report["finding_counts"], {"invalid-timing": 1, "nonpositive-duration": 1})
        self.assertEqual(report["cues"][0]["number"], 2)
        self.assertIsNone(report["cues"][0]["cps"])

    def test_vtt_recovers_one_digit_hours_but_reports_timing_format(self):
        fixture = ROOT / "tests" / "fixtures" / "webvtt-hour-width.vtt"
        report = self.run_audit(fixture.read_text(encoding="utf-8"), "vtt")
        self.assertEqual([(cue["start_ms"], cue["end_ms"]) for cue in report["cues"]],
                         [(3599000, 3601500), (3601000, 3603000), (3603000, 3604000)])
        timing = [finding for finding in report["findings"] if finding["code"] == "invalid-timing"]
        self.assertEqual([(finding["line"], finding["cue"]) for finding in timing], [(3, 1), (6, 2), (12, None)])
        self.assertIn("Add a leading zero", timing[0]["message"])
        self.assertIn("Add a leading zero", timing[1]["message"])
        self.assertNotIn("Add a leading zero", timing[2]["message"])
        overlap = next(finding for finding in report["findings"] if finding["code"] == "overlap")
        self.assertEqual((overlap["line"], overlap["evidence"]), (6, {"other_cue": 1, "overlap_ms": 500}))
        srt = self.run_audit("1\n1:00:01,000 --> 1:00:03,000\nStill invalid in SRT.")
        self.assertFalse(srt["cues"])
        self.assertEqual(srt["finding_counts"], {"invalid-timing": 1})

    def test_html_escapes_markup_and_keeps_template_like_text(self):
        cue = self.run_audit("00:00:00,000 --> 00:00:08,000\n<script>alert(1)</script> $tracks")
        cue["file"] = '<example title="a">'
        report = html_report({"limits": asdict(Limits()), "files": [cue]})
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt; $tracks", report)
        self.assertIn("&lt;example title=&quot;a&quot;&gt;", report)
        self.assertIn('data-start="0"', report)
        self.assertNotIn("<script>alert(1)", report)


class CliTests(unittest.TestCase):
    def test_srt_encoding_preserves_text_and_keeps_vtt_utf8(self):
        text = "1\n00:00:00,000 --> 00:00:02,500\n中文測試。\n"
        variants = (
            (BOM_UTF16_LE + text.encode("utf-16-le"), "utf-8"),
            (BOM_UTF16_BE + text.encode("utf-16-be"), "utf-8"),
            (text.encode("gb18030"), "gb18030"),
            (text.encode("big5"), "big5"),
            (BOM_UTF8 + text.encode("utf-8"), "big5"),
        )
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "中文.SRT"
            for content, fallback in variants:
                with self.subTest(fallback=fallback, content=content[:4]):
                    path.write_bytes(content)
                    result = self.call("--format", "json", "--srt-encoding", fallback, str(path))
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertEqual(json.loads(result.stdout)["files"][0]["cues"][0]["text"], "中文測試。")
                    self.assertEqual(path.read_bytes(), content)
            path.write_bytes(text.encode("gb18030"))
            self.assertEqual(self.call(str(path)).returncode, 2)
            path.write_bytes(text.encode("utf-32"))
            self.assertIn("UTF-32", self.call("--srt-encoding", "gb18030", str(path)).stderr)
            path.write_bytes(BOM_UTF8 + text.encode("big5"))
            self.assertEqual(self.call("--srt-encoding", "big5", str(path)).returncode, 2)
            vtt = path.with_suffix(".vtt")
            vtt_text = "WEBVTT\n\n00:00.000 --> 00:02.500\n中文測試。\n"
            for encoding in ("utf-16", "gb18030", "big5"):
                vtt.write_bytes(vtt_text.encode(encoding))
                self.assertEqual(self.call("--srt-encoding", "gb18030", str(vtt)).returncode, 2)

    def call(self, *args):
        return subprocess.run([sys.executable, "-m", "caption_pace", *args], cwd=ROOT,
                              capture_output=True, text=True, encoding="utf-8", check=False)

    def test_json_and_statuses(self):
        report = self.call("examples/field-notes.vtt", "--format", "json")
        self.assertEqual(report.returncode, 1, report.stderr)
        self.assertEqual(json.loads(report.stdout)["schema_version"], 1)
        self.assertEqual(self.call("not-there.srt").returncode, 2)
        self.assertEqual(self.call("examples/field-notes.srt", "--max-cps", "inf").returncode, 2)
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "clean.srt"
            source.write_text("00:00:00,000 --> 00:00:01,000\nHi", encoding="utf-8")
            output = Path(folder) / "review.html"
            result = self.call(str(source), "--format", "html", "-o", str(output))
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("0 findings", output.read_text(encoding="utf-8"))
            self.assertEqual(self.call(str(source), "-o", str(source)).returncode, 2)

    def test_profiles_and_explicit_overrides(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "simplified-chinese.srt"
            source.write_text(
                "1\n00:00:00,000 --> 00:00:01,000\n春夏秋冬山河风雨日月\n\n"
                "2\n00:00:01,000 --> 00:00:03,000\n春夏秋冬山河风雨日月花草树木星辰云\n",
                encoding="utf-8",
            )
            baseline = self.call(str(source), "--format", "json")
            self.assertEqual(baseline.returncode, 0, baseline.stderr)
            self.assertEqual(json.loads(baseline.stdout)["limits"], asdict(Limits()))
            profile = self.call(str(source), "--format", "json", "--profile", "zh-hans")
            self.assertEqual(profile.returncode, 1, profile.stderr)
            data = json.loads(profile.stdout)
            self.assertEqual(data["schema_version"], 1)
            self.assertEqual(data["limits"], asdict(Limits(max_cps=9, max_line_chars=16)))
            self.assertEqual(data["files"][0]["finding_counts"], {"fast-reading": 1, "long-line": 1})
            custom = self.call(str(source), "--format", "json", "--profile", "zh-hans",
                               "--max-cps", "10", "--max-line-chars", "17", "--min-gap-ms", "0")
            self.assertEqual(custom.returncode, 0, custom.stderr)
            self.assertEqual(json.loads(custom.stdout)["limits"],
                             asdict(Limits(max_cps=10, min_gap_ms=0, max_line_chars=17)))

    def test_english_profile_uses_20_cps(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "english.srt"
            source.write_text("00:00:00,000 --> 00:00:01,000\nThis field note helps!", encoding="utf-8")
            baseline = self.call(str(source), "--format", "json")
            self.assertEqual(baseline.returncode, 1, baseline.stderr)
            self.assertEqual(json.loads(baseline.stdout)["files"][0]["finding_counts"], {"fast-reading": 1})
            profile = self.call(str(source), "--format", "json", "--profile", "en-US")
            self.assertEqual(profile.returncode, 0, profile.stderr)
            self.assertEqual(json.loads(profile.stdout)["limits"], asdict(Limits(max_cps=20)))
            self.assertEqual(self.call(str(source), "--profile", "unspecified").returncode, 2)


if __name__ == "__main__":
    unittest.main()
