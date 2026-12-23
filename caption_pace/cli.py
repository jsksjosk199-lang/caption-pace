import argparse
from codecs import BOM_UTF16_BE, BOM_UTF16_LE, BOM_UTF32_BE, BOM_UTF32_LE, BOM_UTF8
import json
import math
import os
import sys
from dataclasses import asdict
from pathlib import Path
from tempfile import NamedTemporaryFile

from . import __version__
from .audit import Limits, analyze
from .cleaner import FORMATS, read_track, render, write_copies
from .report import counted, html_report, text_report

MAX_FILE_BYTES = 10 * 1024 * 1024
SRT_ENCODINGS = ("utf-8", "gb18030", "big5")
PROFILES = {
    "general": Limits(),
    "en-us": Limits(max_cps=20),
    "zh-hans": Limits(max_cps=9, max_line_chars=16),
}


def _read(path: Path, srt_encoding: str = "utf-8") -> str:
    if not path.is_file():
        raise ValueError("Expected a regular subtitle file.")
    with path.open("rb") as stream:
        data = stream.read(MAX_FILE_BYTES + 1)
    if len(data) > MAX_FILE_BYTES:
        raise ValueError("Subtitle input exceeds the 10 MiB limit.")
    if path.suffix.lower() == ".srt":
        if data.startswith((BOM_UTF32_BE, BOM_UTF32_LE)):
            raise ValueError("UTF-32 SRT is unsupported. Save the file as UTF-8 and try again.")
        if data.startswith((BOM_UTF16_LE, BOM_UTF16_BE)):
            return data.decode("utf-16")
        if not data.startswith(BOM_UTF8) and srt_encoding != "utf-8":
            try:
                return data.decode("utf-8")
            except UnicodeDecodeError:
                return data.decode(srt_encoding)
    return data.decode("utf-8-sig")


def _write(path: Path, content: str) -> None:
    scratch = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent, delete=False) as stream:
            scratch = Path(stream.name)
            stream.write(content)
        os.replace(scratch, path)
    finally:
        if scratch is not None:
            scratch.unlink(missing_ok=True)


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Review timing and reading pace in SRT and WebVTT subtitles.",
        epilog="To remove rolling subtitle lines instead, run caption-pace clean --help.")
    parser.add_argument("--version", action="version", version=f"caption-pace {__version__}")
    parser.add_argument("files", type=Path, nargs="+", help=".srt and UTF-8 .vtt files")
    parser.add_argument("--srt-encoding", choices=SRT_ENCODINGS, default="utf-8",
                        help="fallback for SRT without a UTF BOM that fails UTF-8 decoding")
    parser.add_argument("--format", choices=("text", "json", "html"), default="text")
    parser.add_argument("-o", "--output", type=Path, help="write UTF-8 report to this file")
    parser.add_argument("--profile", type=str.lower, choices=tuple(PROFILES), default="general",
                        help="review thresholds for all input tracks (default: general)")
    parser.add_argument("--max-cps", type=float, help="override the profile's counted characters per second")
    parser.add_argument("--min-duration-ms", type=int, help="override minimum display duration")
    parser.add_argument("--min-gap-ms", type=int, help="override minimum nonzero gap between cues")
    parser.add_argument("--max-line-chars", type=int, help="override maximum counted characters per line")
    return parser


def _clean(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(
        prog="caption-pace clean", description="Make clean copies of rolling SRT and WebVTT subtitles.",
        epilog="Originals are retained. All matching lines are removed automatically. Review before publishing.")
    parser.add_argument("files", nargs="+", type=Path, help="UTF-8 .srt or .vtt files, up to 5 MiB each")
    parser.add_argument("--format", choices=(*FORMATS, "all"), default="all",
                        help="copy format (default: all three)")
    dest = parser.add_mutually_exclusive_group()
    dest.add_argument("--output-dir", type=Path, help="existing folder for new files (default: beside each input)")
    dest.add_argument("--stdout", action="store_true", help="print a single track, with one explicit format")
    dest.add_argument("--dry-run", action="store_true", help="show counts only, without writing copies")
    args = parser.parse_args(argv)
    if args.stdout and (len(args.files) != 1 or args.format == "all"):
        parser.error("--stdout requires one file and --format txt, srt or vtt")
    if args.output_dir and not args.output_dir.is_dir():
        parser.error("--output-dir must be an existing folder")
    formats = FORMATS if args.format == "all" else (args.format,)
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="backslashreplace")
    failed = False
    for file in args.files:
        try:
            track = read_track(file)
            count = f"{track.source_cues} -> {counted(len(track.cues), 'cue')}, {counted(track.removed, 'line')} removed"
            if track.spacers:
                count += f", {counted(track.spacers, 'blank screen')} omitted (10 ms each)"
            if args.stdout:
                if hasattr(sys.stdout, "reconfigure"):
                    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
                sys.stdout.write(render(track, args.format))
            elif not args.dry_run:
                base = args.output_dir / file.name if args.output_dir else file
                written = write_copies(track, base, formats)
                count += " | " + ", ".join(map(str, written))
            print(f"{file}: {count}", file=sys.stderr)
        except (OSError, ValueError) as error:
            print(f"{file}: skipped: {error}", file=sys.stderr)
            failed = True
    return 2 if failed else 0


def main(argv: list[str] | None = None) -> int:
    if argv is None:
        argv = sys.argv[1:]
    if argv[:1] == ["clean"]:
        return _clean(argv[1:])
    parser = _parser()
    args = parser.parse_args(argv)
    limit_values = asdict(PROFILES[args.profile])
    for name in limit_values:
        override = getattr(args, name)
        if override is not None:
            limit_values[name] = override
    limits = Limits(**limit_values)
    if not math.isfinite(limits.max_cps) or limits.max_cps <= 0:
        parser.error("--max-cps must be finite and positive")
    if limits.min_duration_ms < 0 or limits.min_gap_ms < 0 or limits.max_line_chars < 1:
        parser.error("duration and gap must be nonnegative, and line length must be positive")
    output = args.output
    files = []
    try:
        if output is not None:
            if output.suffix.lower() in {".srt", ".vtt"}:
                raise ValueError("Use a report extension such as .html, .json, or .txt.")
            if any(output.resolve() == file.resolve() for file in args.files):
                raise ValueError("The report destination matches a subtitle input.")
        for file in args.files:
            file_format = file.suffix.lower().removeprefix(".")
            try:
                if file_format not in {"srt", "vtt"}:
                    raise ValueError("Use an .srt or .vtt input.")
                files.append(analyze(_read(file, args.srt_encoding), file_format, file.as_posix(), limits))
            except (OSError, ValueError) as error:
                raise ValueError(f"{file}: {error}") from error
        report = {"schema_version": 1, "limits": asdict(limits), "files": files}
        if args.format == "json":
            content = json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
        elif args.format == "html":
            content = html_report(report)
        else:
            content = text_report(report)
        if output is None:
            if hasattr(sys.stdout, "reconfigure"):
                sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
            sys.stdout.write(content)
        else:
            _write(output, content)
    except (OSError, ValueError) as error:
        if hasattr(sys.stderr, "reconfigure"):
            sys.stderr.reconfigure(encoding="utf-8", errors="backslashreplace")
        print(f"caption-pace: {error}", file=sys.stderr)
        return 2
    return int(any(file["findings"] for file in files))
