"""Try the built postprocessor with embedded synthetic tracks and no media request."""

import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def demo(plugin: Path):
    rolling = (ROOT / "examples" / "rolling.vtt").read_text(encoding="utf-8")
    repeat = "1\n00:00:00,000 --> 00:00:01,000\n等等！\n\n2\n00:00:01,000 --> 00:00:02,000\n等等！\n"
    recorded = {
        "id": "demo", "title": "sample", "extractor": "generic", "extractor_key": "Generic",
        "webpage_url": "https://example.invalid/demo", "url": "https://example.invalid/demo.mp4",
        "ext": "mp4", "duration": 7,
        "subtitles": {"en": [{"ext": "vtt", "data": rolling}], "zh": [{"ext": "srt", "data": repeat}]},
    }
    with tempfile.TemporaryDirectory(prefix="caption-pace-") as tmp:
        folder = Path(tmp)
        plugins = folder / "plugins"
        plugins.mkdir()
        shutil.copyfile(plugin, plugins / "caption-pace-yt-dlp.zip")
        (folder / "source.info.json").write_text(json.dumps(recorded), encoding="utf-8")
        command = [
            sys.executable, "-m", "yt_dlp", "--ignore-config", "--no-cache-dir",
            "--no-plugin-dirs", "--plugin-dirs", str(plugins),
            "--skip-download", "--write-subs", "--sub-langs", "en,zh", "--sub-format", "vtt/srt",
            "--use-postprocessor", "CaptionPace:when=before_dl", "--no-overwrites",
            "-o", "sample.%(ext)s", "--load-info-json", "source.info.json",
        ]
        subprocess.run(command, cwd=folder, check=True, timeout=45)

        def read(filename):
            return (folder / filename).read_text(encoding="utf-8")

        require(read("sample.en.vtt") == rolling, "VTT input changed.")
        require(read("sample.zh.srt") == repeat, "SRT input changed.")
        require(read("sample.en.clean.txt") == (
            "Set the camera by the window.\nWait for the clouds to part.\nNow take the shot.\n"
        ), "Unexpected rolling transcript.")
        require(read("sample.zh.clean.txt") == "等等！\n等等！\n", "A real repeat was lost.")
        require("00:00:04,010" in read("sample.en.clean.srt"), "Bridge duration missing.")
        require("00:00:04.010" in read("sample.en.clean.vtt"), "VTT duration missing.")
        require(len(list(folder.glob("sample.*.clean.*"))) == 6, "Expected six copies.")
        require(not list(folder.glob("*.mp4")), "Unexpected media file.")
        print("OK: two originals, six clean copies, both spoken repeats retained.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plugin", nargs="?", type=Path, default=ROOT / "dist" / "caption-pace-yt-dlp.zip")
    demo(parser.parse_args().plugin)
