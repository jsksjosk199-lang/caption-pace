"""Build deterministic standalone Python and yt-dlp archives with the standard library."""

import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "caption_pace"


def archive(dest, contents, method):
    with ZipFile(dest, "w") as output:
        for name, source in sorted(contents.items()):
            item = ZipInfo(name)
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            data = source.read_bytes() if isinstance(source, Path) else source
            output.writestr(item, data, compress_type=method)


def build(folder):
    folder.mkdir(parents=True, exist_ok=True)
    # Namespaced helper package avoids loading another installed copy. yt-dlp
    # skips names beginning with "_" when looking for plugin entry points.
    prefix = "yt_dlp_plugins/postprocessor/"
    plugin = {
        "LICENSE": ROOT / "LICENSE",
        prefix + "captionpace.py": ROOT / "integrations" / "yt-dlp" / "captionpace.py",
        prefix + "_caption_pace/__init__.py": b"",
        prefix + "_caption_pace/audit.py": PACKAGE / "audit.py",
        prefix + "_caption_pace/cleaner.py": PACKAGE / "cleaner.py",
    }
    archive(folder / "caption-pace-yt-dlp.zip", plugin, ZIP_DEFLATED)
    standalone = {
        "LICENSE": ROOT / "LICENSE",
        "__main__.py": b"from caption_pace.cli import main\nraise SystemExit(main())\n",
    }
    for name in ("__init__.py", "audit.py", "cleaner.py", "cli.py", "report.py", "report.html"):
        standalone["caption_pace/" + name] = PACKAGE / name
    archive(folder / "caption-pace.pyz", standalone, ZIP_STORED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist")
    build(parser.parse_args().output)
