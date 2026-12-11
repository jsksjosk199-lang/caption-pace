# Caption Pace

**[Open the browser checker](https://jsksjosk199-lang.github.io/caption-pace/)** · [中文版工具](https://jsksjosk199-lang.github.io/caption-pace/zh/) · [中文说明](README.zh-CN.md)

[See a 140 ms overlap](https://jsksjosk199-lang.github.io/caption-pace/?example=overlap) and [check the corrected example](https://jsksjosk199-lang.github.io/caption-pace/?example=fixed) in the browser. [Get the offline checker](#offline-checker) to open it from disk.

[![Open the live example showing a 140 ms overlap in both SRT and WebVTT](docs/browser-checker.png)](https://jsksjosk199-lang.github.io/caption-pace/?example=overlap)

[**Check captions in GitHub Actions**](docs/github-actions.md). Run a report-only audit or block a pull request based on the findings.

[**Check staged captions with pre-commit**](docs/pre-commit.md). Catch timing and readability findings before committing SRT or WebVTT files.

Check SRT and WebVTT for fast reading, overlaps, short gaps, and timing problems. Open your own subtitles or try the sample in a browser. File processing happens in the tab, with no subtitle upload. Filter findings by track, issue or cue text. Download JSON for automation or a self-contained HTML review to send to a colleague. Both exports include cue text.

Send a subtitle readability review as one HTML file. Caption Pace audits SRT and WebVTT tracks locally, then shows the flagged cues, their source lines, and the time ranges where problems cluster. The recipient opens the report in a browser and can search or filter without video, a Python installation, or a web server.

Use it on editor exports, translated tracks, or caption files in a pull request. The same checks produce JSON and a CI exit status.

[See a measured Chinese-profile and custom-CPS before/after review](examples/localized-subtitle-qa/README.md), including two downloadable standalone HTML reports.

**For editing and localization teams:** use the Simplified Chinese or English review profile, then send a standalone HTML review with the flagged cues and timing. The profiles are configurable starting points, not formal delivery certification. If you need repeatable subtitle QA, team-specific thresholds or batch integration, [describe a small workflow pilot](https://github.com/jsksjosk199-lang/jsksjosk199-lang/issues/new?template=collaboration.yml) using a public or synthetic example. The checker remains open source; keep unpublished subtitle text and client material out of public issues.

Listed in [Agent Video Toolkit's community add-ons](https://github.com/digitalsamba/agent-video-toolkit#community-add-ons) ([listing PR #301](https://github.com/digitalsamba/agent-video-toolkit/pull/301)); the listing is not an upstream review or endorsement. [Review SRT and WebVTT after an Agent Video Toolkit export](docs/workflows/digital-samba-agent-video-toolkit.md) using a two-cue synthetic example.

[Review Whisper exports](docs/workflows/whisper.md) with its existing SRT and WebVTT writers, a saved synthetic result, and one HTML report.

[Review faster-whisper segments](docs/workflows/faster-whisper.md) with a helper that consumes the segment iterable once and exports both SRT and WebVTT.

## Review a finding against video

[Try the video example](https://jsksjosk199-lang.github.io/caption-pace/?example=video) and select **00:00:01.760** to see the overlap. To review your own subtitles, check the files, then open **Local video preview** and choose the matching MP4 or WebM. The video stays in the tab and is excluded from HTML and JSON reports.

## Offline checker

Download the [English HTML](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.9.1/caption-pace-offline.en.html), [Simplified Chinese HTML](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.9.1/caption-pace-offline.zh-CN.html), or [both languages in a ZIP](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.9.1/caption-pace-offline.zip). Open the HTML in your browser to check and export captions even when the first launch is offline. The ZIP includes both files. Extract it before opening them.

To build the two pages from source, run `python site/build-offline.py --output dist` from the repository root.

## CLI and offline HTML report

Run Caption Pace on a local subtitle file with `uvx`. The first run fetches the pinned wheel from GitHub. [Install uv to get `uvx`](https://docs.astral.sh/uv/getting-started/installation/)

~~~sh
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.9.1/caption_pace-0.9.1-py3-none-any.whl caption-pace episode.srt --format html -o review.html
~~~

Replace `episode.srt` with your file path and open `review.html` in a browser. Exit code `1` means the report was written with findings.

### Run the samples from source

From a checkout with Python 3.10 or newer, run:

~~~sh
python -m caption_pace examples/field-notes.srt examples/field-notes.vtt --format html -o review.html
~~~

Open **review.html** in your browser. Try clicking **00:00:02** under the first track, selecting **overlap**, or searching for **bell**. The sample intentionally has findings and exits with code `1` after writing the report.

Install the command from a checkout with `python -m pip install .`. Then run:

~~~sh
caption-pace episode.srt --max-cps 16 --min-gap-ms 100
caption-pace zh-Hans.vtt --profile zh-hans --format json -o caption-report.json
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

Use the General (18 CPS, 42 per line), US English (20 CPS, 42 per line) or Simplified Chinese (9 CPS, 16 per line) review profile in the browser or CLI. Explicit thresholds override that profile. The language-specific pace and line values are starting points inspired by the [US English timed-text guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/217350977-English-USA-Timed-Text-Style-Guide) and [Simplified Chinese timed-text guide](https://partnerhelp.netflixstudios.com/hc/en-us/articles/215986007-Chinese-Simplified-Timed-Text-Style-Guide). Formal delivery rules depend on your project and profile.

The count excludes spaces, combining marks, format controls, and common inline caption tags. It includes punctuation. This is a documented heuristic for review, with support for common CJK text. Rendering width, language-specific reading speed, caption placement, and sync against audio need separate review.

WebVTT uses UTF-8. For SRT, the checker also recognizes UTF-16 with a byte-order mark. For a known GB18030 (including GBK) or Big5 SRT, choose the fallback in the browser before opening the file, or pass `--srt-encoding gb18030` or `--srt-encoding big5` to the CLI. The fallback is used only if the SRT has no UTF byte-order mark and fails UTF-8 decoding. For less common extensions whose decoding differs between Python and browsers, save as UTF-8 in your editor first.

The parser extracts timed text and common markup for review. For interactive reports, source file arguments and cue text are included in the HTML. Use relative input paths if you plan to share a report. Files are capped at 10 MiB each. Subtitle inputs are read only.

## Automation

Text goes to stdout by default. `--format json` emits schema version `1` with thresholds, cue measurements, and findings. Each finding includes a stable code, a one-based source line, and cue-specific evidence when available.

| Exit status | Meaning |
| --- | --- |
| `0` | All tracks checked with no findings |
| `1` | Report created and at least one finding exists |
| `2` | Bad arguments, unreadable input, or output failure |

Run the test suite with `python -m unittest discover -s tests`.

Run the JavaScript checker's parity tests with Node.js 22 or later and Python available:

~~~sh
node --test tests/test_caption_engine.mjs
~~~

To try your local copy of the web checker, run python -m http.server --directory site 8000 and open http://localhost:8000.

If a check flags something unexpectedly, open a [caption check issue](https://github.com/jsksjosk199-lang/caption-pace/issues/new/choose) with a short synthetic snippet and your expected result.
