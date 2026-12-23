from collections import defaultdict
from html import escape
from importlib import resources
from string import Template


def stamp(milliseconds: int) -> str:
    seconds, ms = divmod(milliseconds, 1000)
    hours, seconds = divmod(seconds, 3600)
    minutes, seconds = divmod(seconds, 60)
    return f"{hours:02}:{minutes:02}:{seconds:02}.{ms:03}"


def counted(number: int, noun: str) -> str:
    """Format the regular English plurals used in human-readable reports."""
    return f"{number} {noun}" + ("" if number == 1 else "s")


def text_report(report: dict) -> str:
    lines = []
    for file in report["files"]:
        filename = "".join(char if char.isprintable() else ascii(char)[1:-1] for char in file["file"])
        total = len(file["findings"])
        lines.append(f"{filename}  {counted(file['cue_count'], 'cue')}, {counted(total, 'finding')}")
        cues = {cue["number"]: cue for cue in file["cues"]}
        for issue in file["findings"]:
            cue = cues.get(issue["cue"])
            when = f"  {stamp(cue['start_ms'])}" if cue else ""
            lines.append(f"  line {issue['line']}{when}  [{issue['code']}] {issue['message']}")
    return "\n".join(lines) + "\n"


def _issue_list(issues: list[dict]) -> str:
    if not issues:
        return ""
    items = []
    for issue in issues:
        code, message = escape(issue["code"]), escape(issue["message"])
        items.append(f'<li><span class="tag">{code}</span> {message}</li>')
    return "<ul>" + "".join(items) + "</ul>"


def _time_bands(cues: list[dict], findings: dict[int, list[dict]]) -> str:
    if not cues:
        return ""
    max_start = max(cue["start_ms"] for cue in cues)
    step = max(1000, ((max_start // 16 + 999) // 1000) * 1000)
    buckets = defaultdict(int)
    for cue in cues:
        buckets[cue["start_ms"] // step] += len(findings[cue["number"]])
    controls = []
    for number, count in sorted(buckets.items()):
        start = number * step
        label = stamp(start).split(".")[0]
        controls.append(
            f'<button type="button" data-first="{start}" data-last="{start + step}" aria-pressed="false">'
            f'<span>{label}</span><strong>{count}</strong></button>'
        )
    return '<div class="timeline" aria-label="Filter by cue start time">' + "".join(controls) + "</div>"


def _file_section(file: dict) -> str:
    by_cue = defaultdict(list)
    for issue in file["findings"]:
        by_cue[issue["cue"]].append(issue)
    issue_codes = sorted(file["finding_counts"])
    codes = "".join(f"<option>{escape(code)}</option>" for code in issue_codes)
    warnings = "".join(
        f'<div class="parse-issue"><strong>Line {issue["line"]}</strong>{_issue_list([issue])}</div>'
        for issue in by_cue[None]
    )
    rows = []
    for cue in file["cues"]:
        findings = by_cue[cue["number"]]
        row_codes = escape(" ".join(issue["code"] for issue in findings))
        start, end = stamp(cue["start_ms"]), stamp(cue["end_ms"])
        cps = f"{cue['cps']:.2f}" if cue["cps"] is not None else "—"
        body = escape(cue["text"]) or "(empty)"
        identifier = cue["identifier"]
        label = f'<span class="identifier">ID {escape(identifier)}</span>' if (
            identifier and identifier != str(cue["number"])
        ) else ""
        rows.append(
            f'<li class="cue" data-cue data-start="{cue["start_ms"]}" data-codes="{row_codes}">'
            f'<div class="timing"><strong>{start}</strong><span>to {end}</span>'
            f'<span>Cue {cue["number"]} · line {cue["line"]}</span>'
            f'{label}</div>'
            f'<div><div class="cue-copy" dir="auto">{body}</div>{_issue_list(findings)}</div>'
            f'<div class="pace">{cps} <span>CPS</span></div></li>'
        )
    time_bands = _time_bands(file["cues"], by_cue)
    timeline = '<h3>Findings by cue start time</h3>' + time_bands if time_bands else ""
    controls = (
        '<div class="filters" hidden><label>Search cue text<input data-search type="search"></label>'
        '<label>Finding<select data-kind><option value="">All cues</option><option value="*">Any finding</option>'
        f'{codes}</select></label><button type="button" data-reset>Clear filters</button>'
        '<output data-results aria-live="polite"></output></div>'
    )
    entries = '<ol class="cue-list">' + "".join(rows) + "</ol>" if rows else "<p>No readable cues.</p>"
    name = escape(file["file"])
    return (
        f'<section class="track" data-track><header><h2>{name}</h2>'
        f'<p>{counted(file["cue_count"], "cue")} · {counted(len(file["findings"]), "finding")}</p></header>'
        f'{warnings}{timeline}{controls if rows else ""}{entries}</section>'
    )


def html_report(report: dict) -> str:
    template = resources.files("caption_pace").joinpath("report.html").read_text(encoding="utf-8")
    limits = report["limits"]
    defaults = (
        f'{limits["max_cps"]:g} CPS maximum · {limits["min_duration_ms"]} ms minimum duration · '
        f'{limits["min_gap_ms"]} ms minimum nonzero gap · {limits["max_line_chars"]} characters per line'
    )
    return Template(template).substitute(defaults=escape(defaults),
                                         tracks="".join(_file_section(file) for file in report["files"]))
