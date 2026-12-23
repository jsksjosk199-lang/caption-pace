# Why can a space hide a line of WebVTT dialogue?

[Try 42 and two calls of “Stand by”](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=padding) · [Seven offline exercises](https://jsksjosk199-lang.github.io/caption-pace/practice/) · [中文](webvtt-display-rows.zh-CN.md)

The number 42 rolls across three displays. The transcript keeps it once. Two calls of “Stand by.” have a 10 ms blank screen between them. Download the SRT and check that the first call ends at 2.000 s and the next starts at 2.010 s. **Keep all lines** restores two carried lines while preserving the gap.

## An empty line and a row of spaces

The [WebVTT parser](https://www.w3.org/TR/webvtt1/#parsing) ends a cue at an empty line. A YouTube export may also use a row of spaces to reserve a display line above the dialogue. Trimming first can detach the next line from its timecode.

Since 0.10.1 the cleaner recognizes one narrow case. An unnamed WebVTT cue contains only spaces or tabs, lasts exactly 10 ms and touches a text cue at each end. The cleaner leaves a gap, reports the number of blank screens separately and stops matching at each gap. Other missing dialogue still needs review. Checking the original file still flags empty and short cues. SRT separators are unchanged.

## Reproduce the three public samples

| Public test file | Input cues | Visible lines | Carried lines removed | Blank screens omitted | Output cues |
|---|---:|---:|---:|---:|---:|
| [sample_youtube.vtt](https://github.com/Crowdscriber/caption-parser/blob/4a5ad9f40636c0ac1c92fcdff0886d263729e879/src/test/resources/vtt_files/sample_youtube.vtt) | 899 | 1,322 | 872 | 13 | 450 |
| [sample_youtube_dedupe_tricky.vtt](https://github.com/Crowdscriber/caption-parser/blob/4a5ad9f40636c0ac1c92fcdff0886d263729e879/src/test/resources/vtt_files/sample_youtube_dedupe_tricky.vtt) | 2,251 | 3,372 | 2,246 | 2 | 1,126 |
| [sample_youtube_subtitle_is_number.vtt](https://github.com/Crowdscriber/caption-parser/blob/4a5ad9f40636c0ac1c92fcdff0886d263729e879/src/test/resources/vtt_files/sample_youtube_subtitle_is_number.vtt) | 30 | 45 | 29 | 0 | 16 |

Download the raw VTT files from the table without changing their bytes or names. Run this command with Python 3.10+ from the project root. Remove --dry-run to write TXT, SRT and WebVTT copies alongside the originals.

~~~sh
python -m caption_pace clean sample_youtube.vtt sample_youtube_dedupe_tricky.vtt sample_youtube_subtitle_is_number.vtt --dry-run
~~~

Version 0.10.0 rejected the first two files at line 13. The third passed in both versions and kept a standalone number once. We also checked the time bounds and visible text of all 3,180 original cues against the native text tracks in Chrome and WebKit. The files alternate between a longer display and a 10 ms update. The third sample begins on an update, so its first visible line must be retained.

The links point to one revision of Crowdscriber’s caption-parser repository. No third-party subtitles are bundled here. These tests cover the structure, text and times in those files. Review the video before deciding which repetitions, pacing or timing changes are appropriate.
