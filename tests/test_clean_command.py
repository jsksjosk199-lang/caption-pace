import io
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import zipfile

from caption_pace.cleaner import FORMATS, MAX_BYTES, clean, read_track, render, write_copies


ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "examples" / "rolling.vtt"
EXPECTED = "Set the camera by the window.\nWait for the clouds to part.\nNow take the shot.\n"


def track(*cues):
    return "WEBVTT\n\n" + "\n\n".join(
        f"00:{a} --> 00:{b}\n{text}" for a, b, text in cues)


class CleanerTests(unittest.TestCase):
    def test_vtt_space_rows_and_clear_frame_keep_numbers_and_both_readings(self):
        content = track(("00.000", "01.000", " \n42"),
                        ("01.000", "01.010", "42\n "),
                        ("01.010", "02.000", "42\nWait<00:01.300><c> here.</c>"),
                        ("02.000", "02.010", " \n "),
                        ("02.010", "03.000", "\t\nWait here.\nReady."))
        for eol in ["\n", "\r\n", "\r"]:
            result = clean("\ufeff" + content.replace("\n", eol))
            self.assertEqual((result.source_cues, result.removed, result.spacers), (5, 2, 1))
            self.assertEqual(render(result, "txt"), "42\nWait here.\nWait here.\nReady.\n")
            self.assertEqual([(c.start_ms, c.end_ms) for c in result.cues],
                             [(0, 1010), (1010, 2000), (2010, 3000)])
            self.assertEqual([c.number for c in result.cues], [1, 3, 5])
            for fmt in ("srt", "vtt"):
                self.assertEqual(render(result, fmt).count("-->"), 3)

    def test_spacer_exception_never_hides_other_empty_or_invalid_cues(self):
        first = ("00.000", "01.000", "A")
        pad = ("01.000", "01.010", " \n ")
        last = ("01.010", "02.000", "B")
        for s in [
            track(pad, last), track(first, pad),
            track(first, ("01.000", "01.011", " "), ("01.011", "02.000", "B")),
            track(first, ("01.000", "01.010", ""), last),
            track(first, ("01.000", "01.010", "<c></c>"), last),
            track(first, ("01.000", "01.010", "\u00a0"), last),
            track(first, ("01.000", "01.000", " "), last),
            track(first, pad, ("01.011", "02.000", "B")),
            track(("00.000", "00.999", "A"), pad, last),
            track(first, pad, last).replace("00:01.000 -->", "named\n00:01.000 -->"),
            track(first, pad, last).removeprefix("WEBVTT\n\n").replace(".", ","),
            track(first, pad, ("01.010", "01.020", " "), ("01.020", "03.000", "B")),
        ]:
            with self.subTest(source=s), self.assertRaises(ValueError):
                clean(s)

    def test_bridge_and_timed_round_trip(self):
        result = read_track(EXAMPLE)
        self.assertEqual(result.source_cues, 4)
        self.assertEqual(result.removed, 3)
        self.assertEqual(result.cues[1].end_ms, 4010)
        self.assertEqual(render(result, "txt"), EXPECTED)
        for kind in ("vtt", "srt"):
            timed = render(result, kind)
            self.assertEqual(render(clean(timed), "txt"), EXPECTED)
            self.assertEqual(clean(timed).cues[1].end_ms, 4010)
        with self.assertRaises(ValueError):
            render(result, "html")

    def test_keeps_real_repeats_speakers_and_separated_lines(self):
        for text, expect in [
            (("No", "No"), "No\nNo\n"),
            (("No", "no\nYes"), "No\nno\nYes\n"),
            (("No", "No!\nYes"), "No\nNo!\nYes\n"),
            (("<v Ann>No</v>", "<v Bob>No</v>\nYes"), "[Ann] No\n[Bob] No\nYes\n"),
        ]:
            source = track(("00.000", "01.000", text[0]), ("01.000", "02.000", text[1]))
            self.assertEqual(render(clean(source), "txt"), expect)
        for start, removed in [("00.000", 0), ("00.749", 0), ("00.750", 1), ("01.250", 1), ("01.251", 0)]:
            data = track(("00.000", "01.000", "A"), (start, "02.000", "A\nB"))
            self.assertEqual(clean(data).removed, removed)

    def test_normalized_text_and_literal_markup(self):
        source = "\ufeffWEBVTT\nKind: captions\n\nNOTE ignored\n\nid\n00:00.000 --> 00:01.300 align:start\n"
        source += "<c>Cafe\u0301</c><00:00:00.700> &amp; &lt;b&gt;\n\n"
        source += "00:01.300 --> 00:02.800\nCafé  &amp; &lt;b&gt;\n再见！"
        result = clean(source.replace("\n", "\r\n"))
        self.assertEqual(result.removed, 1)
        self.assertEqual(render(result, "txt"), "Cafe\u0301 & <b>\n再见！\n")
        self.assertIn("&amp; &lt;b&gt;", render(result, "srt"))

    def test_rejects_malformed_incomplete_and_excessive_tracks(self):
        for text in ("", "\0", "汉" * (MAX_BYTES // 2), "WEBVTT\n\nbroken",
                     track(("02.000", "01.000", "A")), track(("00.000", "02.000", "<i></i>")),
                     track(("01.000", "02.000", "A"), ("00.000", "02.500", "B")),
                     EXAMPLE.read_text(encoding="utf-8") + "\n\nbad"):
            with self.assertRaises(ValueError):
                clean(text)
        with self.assertRaisesRegex(ValueError, "Line 5"):
            clean("\ufeff\r\n \r\nWEBVTT\r\n\r\nbroken")

    def test_preserves_long_hours(self):
        t = clean("1\n123:12:43,756 --> 123:12:44,777\nX")
        self.assertIn("123:12:43.756 --> 123:12:44.777", render(t, "vtt"))

    def test_concurrent_creation_cannot_clobber_a_file(self):
        with TemporaryDirectory() as directory:
            base = Path(directory) / "test.vtt"
            blocked = Path(directory) / "test.clean.srt"
            original_open = Path.open

            def create_race(path, *args, **kwargs):
                if path == blocked and args and args[0] == "xb":
                    with original_open(path, "wb") as handle:
                        handle.write(b"other writer")
                return original_open(path, *args, **kwargs)

            result = read_track(EXAMPLE)
            with patch.object(Path, "open", create_race), self.assertRaises(FileExistsError):
                write_copies(result, base, FORMATS)
            self.assertEqual(blocked.read_bytes(), b"other writer")
            self.assertEqual(list(Path(directory).iterdir()), [blocked])


class CommandTests(unittest.TestCase):
    def run_cli(self, *args, target=None):
        entry = [str(target)] if target else ["-m", "caption_pace"]
        return subprocess.run([sys.executable, *entry, *map(str, args)], cwd=ROOT,
                              capture_output=True, encoding="utf-8", timeout=30)

    def test_clean_summary_counts(self):
        first = ("00.000", "01.500", "Alpha")
        second = ("01.500", "03.000", "Alpha\nBeta")
        with TemporaryDirectory() as directory:
            path = Path(directory) / "summary.vtt"
            for snippet, expected in [(track(first), "1 -> 1 cue, 0 lines removed"),
                                      (track(first, second), "2 -> 2 cues, 1 line removed")]:
                path.write_text(snippet, encoding="utf-8")
                result = self.run_cli("clean", path, "--format", "txt", "--stdout")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn(expected, result.stderr)

    def test_clear_frames_are_reported_separately_on_stderr(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "screen.vtt"
            path.write_text(track(("00.000", "01.000", " \nGo."), ("01.000", "01.010", " \n "),
                                  ("01.010", "02.000", "Go.\nNow.")), encoding="utf-8")
            result = self.run_cli("clean", path, "--format", "txt", "--stdout")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout, "Go.\nGo.\nNow.\n")
            self.assertIn("0 lines removed, 1 blank screen omitted (10 ms each)", result.stderr)

    def test_stdout_is_only_text_and_requires_explicit_format(self):
        result = self.run_cli("clean", EXAMPLE, "--format", "txt", "--stdout")
        self.assertEqual((result.returncode, result.stdout), (0, EXPECTED))
        self.assertIn("3 lines removed", result.stderr)
        bad = self.run_cli("clean", EXAMPLE, "--stdout")
        self.assertEqual((bad.returncode, bad.stdout), (2, ""))

    def test_mixed_batch_preserves_originals_and_prevents_overwrite(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "新 课.vtt"
            source.write_bytes(EXAMPLE.read_bytes())
            invalid = root / "invalid.srt"
            invalid.write_bytes(b"\xff")
            dry = self.run_cli("clean", source, "--dry-run")
            self.assertEqual(dry.returncode, 0)
            self.assertFalse(list(root.glob("*.clean.*")))
            result = self.run_cli("clean", invalid, source)
            self.assertEqual(result.returncode, 2)
            self.assertIn("UTF-8", result.stderr)
            self.assertEqual(source.read_bytes(), EXAMPLE.read_bytes())
            self.assertEqual(len(list(root.glob("*.clean.*"))), 3)
            self.assertFalse(list(root.glob("invalid.clean.*")))
            existing = root / "新 课.clean.srt"
            existing.write_bytes(b"human edit")
            (root / "新 课.clean.txt").unlink()
            retry = self.run_cli("clean", source, existing)
            self.assertEqual(retry.returncode, 2)
            self.assertEqual(existing.read_bytes(), b"human edit")
            self.assertIn("Output exists", retry.stderr)
            self.assertIn("Already a .clean file", retry.stderr)
            self.assertFalse((root / "新 课.clean.txt").exists())
            self.assertFalse(list(root.glob("*.clean.clean.*")))

    def test_portable_archives_and_isolated_run(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            build = [sys.executable, str(ROOT / "tools" / "build-portable.py"), "--output", str(root)]
            subprocess.run(build, check=True, timeout=30)
            app, plugin = root / "caption-pace.pyz", root / "caption-pace-yt-dlp.zip"
            before = (app.read_bytes(), plugin.read_bytes())
            subprocess.run(build, check=True, timeout=30)
            self.assertEqual(before, (app.read_bytes(), plugin.read_bytes()))
            with zipfile.ZipFile(io.BytesIO(plugin.read_bytes())) as z:
                self.assertIsNone(z.testzip())
                self.assertIn("LICENSE", z.namelist())
                prefix = "yt_dlp_plugins/postprocessor/"
                compile(z.read(prefix + "captionpace.py"), "captionpace.py", "exec")
                self.assertEqual(z.read(prefix + "_caption_pace/cleaner.py"),
                                 (ROOT / "caption_pace" / "cleaner.py").read_bytes())
            result = self.run_cli("clean", EXAMPLE, "--output-dir", root, "--format", "txt", target=app)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual((root / "rolling.clean.txt").read_text(encoding="utf-8"), EXPECTED)
            report = self.run_cli(EXAMPLE, "--format", "html", target=app)
            self.assertEqual(report.returncode, 1, report.stderr)
            self.assertIn("Set the camera", report.stdout)
