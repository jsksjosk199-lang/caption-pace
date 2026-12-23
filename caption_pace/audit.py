import html
import math
import re
import unicodedata
from collections import Counter
from dataclasses import asdict, dataclass
from typing import Iterator

SRT_TIME = re.compile(r"^([0-9]{2,9}):([0-5][0-9]):([0-5][0-9]),([0-9]{3})$")
VTT_TIME = re.compile(r"^(?:([0-9]{1,9}):)?([0-5][0-9]):([0-5][0-9])\.([0-9]{3})$")
TIME_LINE = re.compile(r"^\s*(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+(.*?))?\s*$")
VTT_HEADER = re.compile(r"^WEBVTT(?:[ \t].*)?$")
NOTE_BLOCK = re.compile(r"^NOTE(?:[ \t].*)?$")
BR_TAG = re.compile(r"<br[ \t]*/?[ \t]*>", re.I)
INLINE_TAG = re.compile(r"</?(?:b|i|u|c|v|lang|ruby|rt|font)(?:[. \t][^>\n]*)?>", re.I)
VTT_TIMESTAMP = re.compile(r"<(?:[0-9]{2,9}:)?[0-9]{2}:[0-9]{2}\.[0-9]{3}>")
ASS_OVERRIDE = re.compile(r"\{\\[^}\n]+\}")


@dataclass(frozen=True)
class Limits:
    max_cps: float = 18
    min_duration_ms: int = 650
    min_gap_ms: int = 80
    max_line_chars: int = 42


@dataclass(frozen=True)
class Cue:
    number: int
    line: int
    identifier: str | None
    start_ms: int
    end_ms: int
    text: str


def _blocks(lines: list[str], start: int, vtt: bool) -> Iterator[tuple[int, list[str]]]:
    body: list[str] = []
    first = start
    timed = False
    for index in range(start, len(lines)):
        line = lines[index]
        # WebVTT uses an empty string to end a cue. YouTube also emits
        # space-only display rows. Still tolerate padded separators before
        # the next timing line or identifier, as we do for SRT.
        padding = False
        if vtt and timed and line and not line.strip(" \t"):
            after = lines[index + 1] if index + 1 < len(lines) else ""
            identifier = after.strip() and index + 2 < len(lines) and "-->" in lines[index + 2]
            marker = NOTE_BLOCK.fullmatch(after.strip()) or after.strip() in ("STYLE", "REGION")
            padding = "-->" not in after and not identifier and not marker
        if line.strip() or padding:
            if not body:
                first = index
            body.append(line)
            if len(body) <= 2 and "-->" in line:
                timed = True
        elif body:
            yield first + 1, body
            body = []
            timed = False
    if body:
        yield first + 1, body


def _milliseconds(token: str, file_format: str) -> int | None:
    template = VTT_TIME if file_format == "vtt" else SRT_TIME
    match = template.fullmatch(token)
    if match is None:
        return None
    hours, minutes, seconds, milliseconds = (int(value or "0") for value in match.groups())
    return ((hours * 60 + minutes) * 60 + seconds) * 1000 + milliseconds


def _finding(code: str, line: int, message: str, cue: Cue | None = None, **evidence: int | float) -> dict:
    return {"code": code, "line": line, "cue": cue.number if cue else None,
            "message": message, "evidence": evidence}


def _parse(text: str, file_format: str) -> tuple[list[Cue], list[dict]]:
    lines = text.removeprefix("\ufeff").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    findings = []
    start = 0
    if file_format == "vtt":
        if not VTT_HEADER.fullmatch(lines[0]) or "-->" in lines[0]:
            findings.append(_finding("invalid-header", 1, "Expected a WEBVTT header on the first line."))
        else:
            start = 1
            while start < len(lines) and lines[start].strip() and "-->" not in lines[start]:
                start += 1
            if start < len(lines) and lines[start].strip():
                findings.append(_finding("invalid-header", start + 1, "Insert an empty line before the first cue."))
                if start > 1 and ":" not in lines[start - 1]:
                    start -= 1

    cues = []
    number = 0
    seen_cue = False
    for first_line, block in _blocks(lines, start, file_format == "vtt"):
        first = block[0].strip()
        if file_format == "vtt":
            if NOTE_BLOCK.fullmatch(first):
                continue
            if first in ("STYLE", "REGION") and (len(block) < 2 or "-->" not in block[1]):
                if seen_cue:
                    findings.append(_finding("invalid-block", first_line, f"Move this {first} block before the first cue."))
                continue
        seen_cue = True
        number += 1
        offset = 0 if "-->" in first else 1
        timing_line = first_line + min(offset, len(block) - 1)
        if offset >= len(block):
            findings.append(_finding("invalid-timing", timing_line, "This cue has no timing line."))
            continue
        match = TIME_LINE.fullmatch(block[offset])
        if match is None:
            findings.append(_finding("invalid-timing", timing_line, "Expected a start time, -->, and an end time."))
            continue
        start_ms = _milliseconds(match[1], file_format)
        end_ms = _milliseconds(match[2], file_format)
        if start_ms is None or end_ms is None:
            template = "HH:MM:SS,mmm" if file_format == "srt" else "[HH:]MM:SS.mmm"
            findings.append(_finding("invalid-timing", timing_line, f"Expected {template} timestamps."))
            continue
        cue_text = "\n".join(block[offset + 1:])
        cue = Cue(number, timing_line, first if offset else None, start_ms, end_ms, cue_text)
        # WebVTT playback parsing recovers one-digit hours. Source timestamps need at least two.
        if file_format == "vtt" and (match[1].find(":") == 1 or match[2].find(":") == 1):
            findings.append(_finding("invalid-timing", timing_line,
                                     "WebVTT hours need at least two digits. Add a leading zero.", cue))
        if any("-->" in line for line in block[offset + 1:]):
            findings.append(_finding("possible-missing-separator", timing_line, "Cue payload contains -->. Check for a missing blank line."))
        cues.append(cue)
    if number == 0:
        findings.append(_finding("no-cues", 1, "No timed cues found."))
    return cues, findings


def visible_text(text: str) -> str:
    """Normalize commonly used inline styling into review text."""
    text = BR_TAG.sub("\n", text)
    text = VTT_TIMESTAMP.sub("", text)
    text = ASS_OVERRIDE.sub("", text)
    return html.unescape(INLINE_TAG.sub("", text))


def _characters(line: str) -> int:
    return sum(not char.isspace() and unicodedata.category(char) not in {"Mn", "Mc", "Me", "Cf"}
               for char in line)


def analyze(text: str, file_format: str, source: str, limits: Limits) -> dict:
    cues, findings = _parse(text, file_format)
    metrics = []
    previous = None
    for cue in cues:
        visible = visible_text(cue.text)
        line_lengths = [_characters(line) for line in visible.split("\n")]
        characters = sum(line_lengths)
        duration_ms = cue.end_ms - cue.start_ms
        cps = characters * 1000 / duration_ms if duration_ms > 0 else None
        if previous is not None and cue.start_ms < previous.start_ms:
            findings.append(_finding("out-of-order", cue.line, f"This cue starts before cue {previous.number}.",
                                     cue, other_cue=previous.number))
        previous = cue
        if not characters:
            findings.append(_finding("empty-cue", cue.line, "This cue has no visible characters.", cue))
        if duration_ms <= 0:
            findings.append(_finding("nonpositive-duration", cue.line, "End time must be later than start time.",
                                     cue, duration_ms=duration_ms))
        elif duration_ms < limits.min_duration_ms:
            findings.append(_finding("short-duration", cue.line, f"Cue is displayed for only {duration_ms} ms.",
                                     cue, duration_ms=duration_ms))
        if cps is not None and cps > limits.max_cps:
            # A tiny positive limit may be finite on input but overflow during division.
            target = characters * 1000 / limits.max_cps
            if math.isfinite(target) and target <= 10**15:
                additional = math.ceil(target) - duration_ms
                message = f"{cps:.2f} chars/s. Add {additional} ms or shorten the text."
            else:
                message = f"{cps:.2f} chars/s. Shorten the text or use a longer display time."
            findings.append(_finding("fast-reading", cue.line, message, cue, cps=round(cps, 3)))
        for line_number, length in enumerate(line_lengths, 1):
            if length > limits.max_line_chars:
                findings.append(_finding("long-line", cue.line, f"Display line {line_number} has {length} counted characters.",
                                         cue, display_line=line_number, characters=length))
        record = asdict(cue)
        record.update(text=visible, characters=characters, duration_ms=duration_ms,
                      cps=round(cps, 3) if cps is not None else None)
        metrics.append(record)

    frontier = None
    for cue in sorted(cues, key=lambda entry: (entry.start_ms, entry.number)):
        if cue.end_ms <= cue.start_ms:
            continue
        if frontier is not None:
            gap = cue.start_ms - frontier.end_ms
            if gap < 0:
                overlap = min(frontier.end_ms, cue.end_ms) - cue.start_ms
                findings.append(_finding("overlap", cue.line, f"Cues {frontier.number} and {cue.number} share {overlap} ms.",
                                         cue, other_cue=frontier.number, overlap_ms=overlap))
            elif 0 < gap < limits.min_gap_ms:
                findings.append(_finding("short-gap", cue.line, f"Only {gap} ms of blank screen after cue {frontier.number}.",
                                         cue, other_cue=frontier.number, gap_ms=gap))
        if frontier is None or frontier.end_ms < cue.end_ms:
            frontier = cue
    findings.sort(key=lambda issue: (issue["line"], issue["code"]))
    return {"file": source, "format": file_format, "cue_count": len(cues),
            "finding_counts": dict(sorted(Counter(issue["code"] for issue in findings).items())),
            "cues": metrics, "findings": findings}
