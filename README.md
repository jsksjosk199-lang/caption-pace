# Caption Pace

**Clean up rolling subtitles and catch timing mistakes before you publish.** Work locally in your browser with SRT or WebVTT. No account or upload.

[**Try two files**](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=batch) · [**Review one file**](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/) · [**Check timing**](https://jsksjosk199-lang.github.io/caption-pace/) · [**Quote cards & notes**](https://jsksjosk199-lang.github.io/caption-pace/notes/?lang=en) · [中文工具](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/?example=batch) · [中文说明](README.zh-CN.md)

[![Two subtitle files. The rolling display goes from six lines to three. Both separate calls of “Wait!” remain. Try it in your browser.](docs/batch-preview.png)](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=batch)

[Watch the 18-second demo](https://jsksjosk199-lang.github.io/caption-pace/demo/cleaner/) · [Download both examples and all six outputs](https://jsksjosk199-lang.github.io/caption-pace/demo/cleaner/caption-pace-example-en.zip) · [Set up yt-dlp](docs/yt-dlp.md) · [Seven offline exercises](https://jsksjosk199-lang.github.io/caption-pace/practice/)

**Up to 20 subtitle files in one ZIP.** Drop UTF-8 files together (5 MiB each, 10 MiB total). Each readable track gets TXT, SRT and VTT copies. Preview the first lines and check which files were skipped before downloading. Batch mode applies all suggested cuts. For line-by-line control, open the file on its own.

**One file was skipped?** [Check the blank line in a two-file example](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=repair). Accept or undo a single edit. Save a separate repaired copy to keep styles. [Replay the public example](https://jsksjosk199-lang.github.io/caption-pace/guides/subtitle-blank-lines/) where removing one blank line took a batch from 19 to 20 readable tracks.

## Turn YouTube auto-captions into a transcript

If a line keeps coming back at the top of the next caption, [open the working example](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/). The [sample](examples/rolling.vtt) has six displayed lines but only three lines of speech. Drop your own UTF-8 file (up to 5 MiB) or paste over the sample, review the crossed-out lines and restore any intentional repeats. Copy the transcript or download TXT, SRT or VTT.

**Check the result before downloading.** Expand **Check timing and reading speed**, then restore the sample line at **00:00:04.000**. The restored cue lasts just 10 ms. Select its timestamp to find it in the original, or remove it again and watch the warnings clear. Save a standalone HTML report for your editor. It includes the cleaned subtitles.

**The number 42 appears three times.** [Try a space-padded WebVTT](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=padding). Keep the number once and both calls of “Stand by” across a blank screen. [See the 3,180-cue comparison](docs/webvtt-display-rows.md).

[Download the English cleaner](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-cleaner.en.html) · [中文离线版](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-cleaner.zh-CN.html) · [Release, Python tools and checksums](https://github.com/jsksjosk199-lang/caption-pace/releases/tag/v0.10.1). Open either HTML file directly in your browser.

## Save a quote or find it again later

[Try the two calls of “Wait!”](https://jsksjosk199-lang.github.io/caption-pace/notes/?lang=en&example=train) Restore the crossed-out line in cue 2 to see why “We missed the train” appears twice. The two calls of “Wait!” at 00:06 and 00:08 keep their own timestamps.

[Make a quote card or take notes](https://jsksjosk199-lang.github.io/caption-pace/notes/?lang=en). Open one UTF-8 SRT or WebVTT file (up to 5 MiB and 20,000 cues). Search for a phrase and select lines. Save one quote as a PNG, or export the selection in file order as Markdown or plain text. Add the matching YouTube URL for links back to those moments.

**Share demo** only copies a link to the built-in sample. For offline use, expand **Formats, repeated lines and privacy** and download the HTML. [Single-file source](site/notes/index.html)

## Clean files with Python or yt-dlp

Download [caption-pace.pyz](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace.pyz) and run it with Python 3.10+. No installation step. Replace the two filenames with yours.

~~~sh
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt --dry-run
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt
~~~

The first command previews counts. The second saves TXT, SRT and VTT copies alongside each original. Existing files are protected. For a subtitle job in yt-dlp, [install the optional postprocessor and run its two-track offline test](docs/yt-dlp.md).

From a source checkout, use Python or Node.js 22+.

~~~sh
python -m caption_pace clean examples/rolling.vtt --format txt --stdout
node tools/clean-captions.mjs examples/rolling.vtt txt
node tools/clean-captions.mjs examples/rolling.vtt srt > cleaned.srt
~~~

The command writes the result to stdout and counts to stderr. Choose a new output path to preserve the original. Review the result before publishing. [How the line matching works and what exports leave out](docs/rolling-captions.md).

## Check timing and readability

[See a 140 ms overlap](https://jsksjosk199-lang.github.io/caption-pace/?example=overlap) and [check the corrected example](https://jsksjosk199-lang.github.io/caption-pace/?example=fixed) in the browser. [Get the offline checker](#offline-checker) to open it from disk.

[![Open the live example showing a 140 ms overlap in both SRT and WebVTT](docs/browser-checker.png)](https://jsksjosk199-lang.github.io/caption-pace/?example=overlap)

[**Check captions in GitHub Actions**](docs/github-actions.md). Run a report-only audit or block a pull request based on the findings.

[**Check staged captions with pre-commit**](docs/pre-commit.md). Catch timing and readability findings before committing SRT or WebVTT files.

Check SRT and WebVTT for fast reading, overlaps, short gaps and timing problems. Filter by track, issue or cue text. Send a self-contained, searchable HTML review to a colleague or export JSON for automation. Both exports include cue text. The HTML opens without a video, Python or a server.

Use it on editor exports, translated tracks, or caption files in a pull request. The same checks produce JSON and a CI exit status.

[Calculate reading time for one cue](https://jsksjosk199-lang.github.io/caption-pace/guides/subtitle-reading-speed/). Paste two neighboring cues to check how much time the first one has. Compare a line break with a shorter edit, or [check the Chinese and French CLI examples](examples/localized-subtitle-qa/README.md).

**For editing and localization teams:** use the Simplified Chinese or English review profile, then send a standalone HTML review with the flagged cues and timing. The profiles are configurable starting points, not formal delivery certification. If you need repeatable subtitle QA, team-specific thresholds or batch integration, [describe a small workflow pilot](https://github.com/jsksjosk199-lang/jsksjosk199-lang/issues/new?template=collaboration.yml) using a public or synthetic example. The checker remains open source; keep unpublished subtitle text and client material out of public issues.

**Why did a 1.6 s minimum leave a 40 ms gap?** [Compare four exports](https://jsksjosk199-lang.github.io/caption-pace/guides/agent-video-toolkit/) · [Commands and practice files](docs/workflows/digital-samba-agent-video-toolkit.md). Caption Pace appears in [Agent Video Toolkit’s community add-ons](https://github.com/digitalsamba/agent-video-toolkit#community-add-ons) ([PR #301](https://github.com/digitalsamba/agent-video-toolkit/pull/301)). We ran the examples here. The [upstream maintainer](https://github.com/digitalsamba/agent-video-toolkit/issues/300#issuecomment-7510171959) confirmed the listing without reviewing the tool.

**One sentence repeated for each highlighted word?** [Turn 12 Whisper cues into 3](https://jsksjosk199-lang.github.io/caption-pace/whisper-highlights/) and keep the line spoken twice. Export SRT, VTT or TXT. [Reproduce the comparison and review timing](docs/workflows/whisper.md).

[Review faster-whisper segments](docs/workflows/faster-whisper.md) with a helper that consumes the segment iterable once and exports both SRT and WebVTT.

## Review a finding against video

[Try the video example](https://jsksjosk199-lang.github.io/caption-pace/?example=video) and select **00:00:01.760** to see the overlap. To review your own subtitles, check the files, then open **Local video preview** and choose the matching MP4 or WebM. The video stays in the tab and is excluded from HTML and JSON reports.

## Offline checker

Download the [English HTML](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-offline.en.html), [Simplified Chinese HTML](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-offline.zh-CN.html), or [both languages in a ZIP](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-offline.zip). Open the HTML in your browser to check and export captions even when the first launch is offline. The ZIP includes both files. Extract it before opening them.

To build the two pages from source, run `python site/build-offline.py --output dist` from the repository root.

## CLI and offline HTML report

Run Caption Pace on a local subtitle file with `uvx`. The first run fetches the pinned wheel from GitHub. [Install uv to get `uvx`](https://docs.astral.sh/uv/getting-started/installation/)

~~~sh
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption_pace-0.10.1-py3-none-any.whl caption-pace episode.srt --format html -o review.html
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

The parser extracts timed text and common markup for review. For interactive reports, source file arguments and cue text are included in the HTML. Use relative input paths if you plan to share a report. Files are capped at 10 MiB each. The checker reads the source files without modifying them. The separate browser cleaner accepts one UTF-8 file up to 5 MiB and exports a new copy.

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
