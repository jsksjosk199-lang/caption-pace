"""Export one faster-whisper Segment iterable as UTF-8 SRT and WebVTT.

Use in an existing faster-whisper environment after model.transcribe():
    write_subtitles(segments, "review-input")

The iterable is consumed once. This writes segment-level captions, without word
highlighting, diarization, line wrapping or automatic timing changes.
"""

import math
from html import escape
from pathlib import Path

from faster_whisper.utils import format_timestamp


def write_subtitles(segments, directory):
    """Validate all cues before writing recording.srt and recording.vtt.

    Empty results, non-finite/invalid times and cue-separating text are rejected.
    Overlaps remain intact for review. Validation failures do not create files.
    """
    srt, vtt = [], ["WEBVTT\n\n"]
    for number, segment in enumerate(segments, 1):
        start, end = segment.start, segment.end
        if (isinstance(start, bool) or isinstance(end, bool)
                or not isinstance(start, (int, float)) or not isinstance(end, (int, float))
                or not math.isfinite(start) or not math.isfinite(end)
                or not math.isfinite(start * 1000) or not math.isfinite(end * 1000)
                or start < 0 or end <= start or round(end * 1000) <= round(start * 1000)):
            raise ValueError(f"Cue {number}: times must be finite, nonnegative and at least 1 ms apart after rounding")
        if not isinstance(segment.text, str):
            raise ValueError(f"Cue {number}: text must be a string")
        text = segment.text.replace("\r\n", "\n").replace("\r", "\n").strip()
        if not text or "-->" in text or "\x00" in text or any(not line.strip() for line in text.split("\n")):
            raise ValueError(f"Cue {number}: text must be nonempty, without blank lines, NUL or -->")
        # Escape cue markup so spoken angle brackets are not parsed as tags.
        content = escape(text, quote=False)
        for blocks, marker in ((srt, ","), (vtt, ".")):
            first = format_timestamp(start, always_include_hours=True, decimal_marker=marker)
            last = format_timestamp(end, always_include_hours=True, decimal_marker=marker)
            blocks.append(f"{number}\n{first} --> {last}\n{content}\n\n")
    if not srt:
        raise ValueError("No segments to export")
    output = Path(directory)
    output.mkdir(parents=True, exist_ok=True)
    files = (output / "recording.srt", output / "recording.vtt")
    for destination, blocks in zip(files, (srt, vtt)):
        destination.write_text("".join(blocks), encoding="utf-8", newline="\n")
    return files
