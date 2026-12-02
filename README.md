# Caption Pace

Send a subtitle readability review as one HTML file. Caption Pace audits SRT and WebVTT tracks locally, then shows the flagged cues, their source lines, and the time ranges where problems cluster. The recipient opens the report in a browser and can search or filter without video, a Python installation, or a web server.

Use it on editor exports, translated tracks, or caption files in a pull request. The same checks produce JSON and a CI exit status.

![Caption Pace review showing reading pace and overlap findings](docs/review-preview.png)

## Try it

From a checkout with Python 3.10 or newer:

~~~sh
python -m caption_pace examples/field-notes.srt examples/field-notes.vtt --format html -o review.html
~~~

Open **review.html** in your browser. Try clicking **00:00:02** under the first track, selecting **overlap**, or searching for **bell**. The sample intentionally has findings and exits with code `1` after writing the report.

Install the command from a checkout with `python -m pip install .`. Then run:

~~~sh
caption-pace episode.srt --max-cps 16 --min-gap-ms 100
caption-pace en.srt zh-Hans.vtt --format json -o caption-report.json
~~~

## Checks and defaults

| Check | Default behavior |
| --- | --- |
| Reading pace | Flag cues above 18 counted characters per second and suggest how much time they need |
| Display duration | Flag cues shorter than 650 milliseconds |
| Flash gaps | Flag nonzero gaps shorter than 80 milliseconds |
| Overlap | Report an intersecting cue for each cue that starts during an active interval |
| Line length | Flag display lines over 42 counted characters |
| Timing structure | Flag invalid timing lines, out-of-order cues, and nonpositive durations |

Use `--max-cps`, `--min-duration-ms`, `--min-gap-ms`, and `--max-line-chars` to set your delivery thresholds. A gap of exactly zero is a direct cut between cues and is accepted. If multiple cues overlap, the report identifies the earlier cue with the farthest end time. A deliberate overlap for simultaneous speakers can still be useful review evidence.

The count excludes spaces, combining marks, format controls, and common inline caption tags. It includes punctuation. This is a documented heuristic for review, with support for common CJK text. Rendering width, language-specific reading speed, caption placement, and sync against audio need separate review.

Supports UTF-8 (including BOM) and both short and hour-prefixed WebVTT timestamps. The parser extracts timed text and common markup for review. For interactive reports, source file arguments and cue text are included in the HTML. Use relative input paths if you plan to share a report. Files are capped at 10 MiB each. Subtitle inputs are read only.

## Automation

Text goes to stdout by default. `--format json` emits schema version `1` with thresholds, cue measurements, and findings. Each finding includes a stable code, a one-based source line, and cue-specific evidence when available.

| Exit status | Meaning |
| --- | --- |
| `0` | All tracks checked with no findings |
| `1` | Report created and at least one finding exists |
| `2` | Bad arguments, unreadable input, or output failure |

Run the test suite with `python -m unittest discover -s tests`.
