"""Clean rolling SRT/VTT lines. Shared by the CLI and optional yt-dlp plugin."""

from dataclasses import dataclass, replace
from html import escape
import os
from pathlib import Path
import re
from unicodedata import normalize

from .audit import Cue, _parse, visible_text


MAX_BYTES = 5 * 1024 * 1024
GAP_MS = 250
FORMATS = ("txt", "srt", "vtt")
VOICE = re.compile(r"<v[. \t]", re.I)
SPEAKER = re.compile(r"<v(?:\.[^\s<>]+)*[ \t]+([^<>\n]+)>", re.I)


@dataclass(frozen=True)
class _Block:
    cue: Cue
    lines: tuple[str, ...]
    keys: tuple[str, ...]
    voiced: bool


@dataclass(frozen=True)
class Track:
    cues: tuple[Cue, ...]
    removed: int
    source_cues: int
    spacers: int = 0


def _block(cue: Cue) -> _Block:
    payload = visible_text(SPEAKER.sub(r"[\1] ", cue.text))
    lines = tuple(line.strip() for line in re.split(r"\r\n?|\n", payload) if line.strip())
    if not lines or any("-->" in line for line in lines):
        raise ValueError(f"Line {cue.line}: check the subtitle text.")
    keys = tuple(" ".join(normalize("NFC", line).split()) for line in lines)
    return _Block(cue, lines, keys, bool(VOICE.search(cue.text)))


def _overlap(left: _Block, right: _Block) -> int:
    a, b = left.cue, right.cue
    if (left.voiced or right.voiced or abs(b.start_ms - a.end_ms) > GAP_MS
            or b.start_ms <= a.start_ms or b.end_ms < a.end_ms):
        return 0
    for n in range(min(8, len(left.keys), len(right.keys)), 0, -1):
        if left.keys[-n:] == right.keys[:n]:
            return n
    return 0


def clean(text: str) -> Track:
    """Use adjacent original cues for matching, never the previously edited text."""
    if len(text) > MAX_BYTES or len(text.encode("utf-8")) > MAX_BYTES:
        raise ValueError("Choose a UTF-8 subtitle file up to 5 MiB.")
    if "\0" in text:
        raise ValueError("Unexpected NUL. Save the subtitles as UTF-8.")
    text = text.removeprefix("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    leading = text[:len(text) - len(text.lstrip())].count("\n")
    content = text.strip()
    fmt = "vtt" if re.match(r"WEBVTT(?:\s|$)", content) else "srt"
    cues, findings = _parse(content, fmt)
    if findings:
        problem = findings[0]
        raise ValueError(f"Line {problem['line'] + leading}: {problem['message']}")
    blocks = []
    for i, cue in enumerate(cues):
        cue = replace(cue, line=cue.line + leading)
        if cue.end_ms <= cue.start_ms or (blocks and cue.start_ms < blocks[-1].cue.start_ms):
            raise ValueError(f"Line {cue.line}: check subtitle order and duration.")
        # YouTube may insert an unnamed, space-only 10 ms screen between
        # two displays. It is a boundary, never a line to match across.
        if (fmt == "vtt" and cue.identifier is None and cue.end_ms - cue.start_ms == 10
                and 0 < i < len(cues) - 1 and re.fullmatch(r"[ \t]+(?:\n[ \t]+)*", cue.text)
                and cues[i - 1].end_ms == cue.start_ms and cue.end_ms == cues[i + 1].start_ms
                and cues[i - 1].text.strip() and cues[i + 1].text.strip()):
            blocks.append(_Block(cue, (), (), False))
        else:
            blocks.append(_block(cue))

    result = []
    removed = 0
    spacers = 0
    for i, block in enumerate(blocks):
        if not block.lines:
            spacers += 1
            continue
        cue = block.cue
        n = _overlap(blocks[i - 1], block) if i else 0
        if n == len(block.lines):
            # A brief unchanged frame between two updates extends the previous
            # display. Keep a pair of separate identical calls otherwise.
            bridge = (i + 1 < len(blocks)
                      and len(blocks[i + 1].lines) > n
                      and _overlap(block, blocks[i + 1]) == n
                      and (cue.end_ms - cue.start_ms <= GAP_MS or len(blocks[i - 1].lines) > n))
            if bridge:
                result[-1] = replace(result[-1], end_ms=cue.end_ms)
                removed += n
                continue
            n = 0
        removed += n
        result.append(replace(cue, text="\n".join(block.lines[n:])))
    return Track(tuple(result), removed, len(cues), spacers)


def _stamp(ms: int, sep: str) -> str:
    seconds, millis = divmod(ms, 1000)
    minutes, seconds = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours:02}:{minutes:02}:{seconds:02}{sep}{millis:03}"


def render(track: Track, fmt: str) -> str:
    if fmt == "txt":
        return "\n".join(cue.text for cue in track.cues) + "\n"
    if fmt not in ("srt", "vtt"):
        raise ValueError("Use txt, srt or vtt.")
    sep = "," if fmt == "srt" else "."
    blocks = [] if fmt == "srt" else ["WEBVTT"]
    for i, cue in enumerate(track.cues, 1):
        ident = f"{i}\n" if fmt == "srt" else ""
        times = f"{_stamp(cue.start_ms, sep)} --> {_stamp(cue.end_ms, sep)}"
        blocks.append(f"{ident}{times}\n{escape(cue.text, quote=False)}")
    return "\n\n".join(blocks) + "\n"


def read_track(path: Path) -> Track:
    if path.suffix.lower() not in (".vtt", ".srt") or not path.is_file():
        raise ValueError("Choose a regular .srt or .vtt file.")
    if path.stem.lower().endswith(".clean"):
        raise ValueError("Already a .clean file. Choose the original.")
    with path.open("rb") as stream:
        data = stream.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("Choose a UTF-8 subtitle file up to 5 MiB.")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise ValueError("Save the subtitles as UTF-8.") from None
    return clean(text)


def write_copies(track: Track, source: Path, formats: tuple[str, ...]) -> list[Path]:
    """Refuse the whole set on a known conflict. Exclusive creation also guards races."""
    if not formats or not set(formats).issubset(FORMATS) or len(set(formats)) != len(formats):
        raise ValueError("Choose one or more distinct output formats.")
    paths = [source.with_suffix(".clean." + fmt) for fmt in formats]
    for path in paths:
        if path.is_symlink() or path.exists():
            raise FileExistsError(f"Output exists: {path.name}. Keep it or choose another folder.")
    created = []
    try:
        for path, fmt in zip(paths, formats):
            data = render(track, fmt).encode("utf-8")
            with path.open("xb") as stream:
                created.append((path, os.fstat(stream.fileno())))
                stream.write(data)
    except (OSError, ValueError):
        # A conflicting file may have appeared since the preflight. Roll back
        # only the copies that still refer to files created by this call.
        for path, original in created:
            try:
                if os.path.samestat(original, path.lstat()):
                    path.unlink()
            except OSError:
                pass
        raise
    return paths
