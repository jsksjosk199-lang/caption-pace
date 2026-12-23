# Clean subtitle copies from yt-dlp

Caption Pace is an independent postprocessor for subtitles you have permission to process. It works from the VTT or SRT files that yt-dlp writes. It does not fetch subtitles, edit video or require FFmpeg for the cleanup step.

[Try two caption files in your browser](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=batch) · [中文说明](yt-dlp.zh-CN.md) · [Download the plugin ZIP](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.0/caption-pace-yt-dlp.zip)

## Already have the subtitle files?

You can skip the plugin. Download [caption-pace.pyz](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.0/caption-pace.pyz) and run with Python 3.10 or newer. For a source checkout, replace `python caption-pace.pyz` with `python -m caption_pace`.

~~~sh
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt --dry-run
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt
python caption-pace.pyz clean lesson.en.vtt --format txt --stdout
~~~

The second command writes three files per track. For lesson.en.vtt you get lesson.en.clean.txt, lesson.en.clean.srt and lesson.en.clean.vtt. Use `--format srt` for just one type or `--output-dir reviews` for an existing folder. The last command sends only the transcript to standard output. Counts and warnings go to standard error.

The clean command returns 0 for a successful run, 2 if it skipped any input. It keeps processing other files. If a destination already exists, that input is skipped to protect local edits. Files ending in .clean.srt or .clean.vtt are skipped to avoid repeated cleanup. Use UTF-8 files up to 5 MiB each.

## Add the postprocessor to a job

1. Put **caption-pace-yt-dlp.zip** inside an otherwise empty folder named **plugins**. Leave it zipped. Plugins run code in your yt-dlp process. Inspect [the entry point](../integrations/yt-dlp/captionpace.py) and [the shared cleaner](../caption_pace/cleaner.py) before loading one.
2. Run from the directory containing **plugins**. Append these options to a job that already writes SRT or VTT subtitles. For example files from a local checkout, see the offline test below.

~~~text
--no-plugin-dirs --plugin-dirs ./plugins --sub-format vtt/srt --use-postprocessor "CaptionPace:when=before_dl"
~~~

The first option disables other plugin directories for this invocation. The plugin path points at the **folder containing the ZIP**. Keep your existing subtitle selection, including either `--write-subs` or `--write-auto-subs`. The before_dl stage sees the subtitle files even with `--skip-download`. It runs before any later conversion or embedding step.

3. Look for the **[CaptionPace]** message and the three new copies next to the final subtitle path. A separate subtitle folder is supported. The plugin keeps yt-dlp's original subtitle selection. Embedding, moving or deleting originals with other options remains under yt-dlp's control.

Invalid, unsupported or conflicting tracks produce a warning. A successful yt-dlp exit by itself does not prove that copies were written. For strict error handling, use the standalone clean command on existing files.

## Reproduce the two-track test without a video

From this repository, use Python 3.10+ with the yt-dlp Python package installed in the same environment.

~~~sh
python tools/build-portable.py --output dist
python tools/try-yt-dlp.py dist/caption-pace-yt-dlp.zip
~~~

The test loads two synthetic tracks from a local info file in a temporary directory. The rolling English VTT goes from six lines to three. Both separate Chinese calls of “等等！” survive. The test checks both originals, the six copies and a cue ending at 4.010 seconds. No video URL is needed from you.

## What to review

- This is a line-based heuristic. It compares overlapping whole lines in adjacent rolling displays. It cannot hear whether the speaker intended a repeat.
- Copies omit style, layout, cue IDs and per-word timestamps. The original file is the reference for editing.
- To restore a cut, open the original in the [single-file cleaner](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/). To inspect timing, run `python caption-pace.pyz lesson.en.clean.srt --format html -o review.html`. The report includes the caption text.

[Matching details](rolling-captions.md) · [Report a problem with a synthetic example](https://github.com/jsksjosk199-lang/caption-pace/issues/new/choose) · [yt-dlp plugin documentation](https://github.com/yt-dlp/yt-dlp#plugins)
