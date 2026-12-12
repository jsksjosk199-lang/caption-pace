# Rolling captions to plain dialogue

[Try the browser cleaner](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/) · [中文版](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/) · [Synthetic WebVTT](../examples/rolling.vtt)

A rolling display carries a line from the previous screen into the next. A transcript that simply joins every cue repeats that line. This pattern is described in [yt-dlp issue #1734](https://github.com/yt-dlp/yt-dlp/issues/1734). Caption Pace works on a subtitle file you already have.

| Time in the example | Lines displayed | Text kept |
| --- | --- | --- |
| 0.000–2.000 | A | A |
| 2.000–4.000 | A and B | B |
| 4.000–4.010 | B | Previous B extended to 4.010 |
| 4.010–6.500 | B and C | C |

## What the cleaner considers a repeat

- Compare consecutive original cues with increasing start times, nondecreasing end times and a gap or overlap of at most 250 ms. Skip pairs containing explicit WebVTT voice markup.
- Compare the last one to eight visible lines of one cue against the start of the next. Ignore differences in whitespace and Unicode composition. Case and punctuation must match.
- Drop the longest matching prefix when new lines follow it. Keep adjacent identical standalone sentences. An unchanged cue between two matching windows can be merged into its predecessor if it lasts at most 250 ms or follows a longer window that has shed a line.
- Review the highlighted cuts before publishing. **Restore** puts an original line group back. **Keep all lines** disables deduplication while retaining plain-text conversion. A fresh input resets your review.

## Outputs and limits

Use one UTF-8 SRT or WebVTT file up to 5 MiB. Malformed timing blocks stop the export. Save to a different filename from the input. The cleaner does not fetch videos, transcribe audio, infer punctuation, re-time dialogue against sound or fix all overlaps.

TXT contains the dialogue in order. SRT and VTT keep cue times except for merged bridge cues. Styling, placement, inline word timing, cue identifiers, comments and metadata are omitted. Explicit WebVTT voice names become bracketed text. Check timed exports in the [subtitle checker](https://jsksjosk199-lang.github.io/caption-pace/).

The browser offers per-cue review. The Node.js command applies the default cuts. Run it from a checkout with Node.js 22+.

~~~sh
node tools/clean-captions.mjs examples/rolling.vtt txt
node tools/clean-captions.mjs examples/rolling.vtt vtt > clean.vtt
node --test tests/cleaner.mjs
~~~

Standard output contains only the result. Counts and errors go to standard error. Invalid input or usage returns status 2. A shell can truncate a redirected destination even if the command fails, so always use a new path.

## Open the cleaner offline

Choose the English or Simplified Chinese cleaner HTML from the [project releases](https://github.com/jsksjosk199-lang/caption-pace/releases) and open it in a modern browser. Each file includes the parser, interface, styles and sample. Opening navigation links requires a connection. The demo link always points to the public sample.

To reproduce both files from a checkout, use Python 3.10+.

~~~sh
python site/build-offline.py --output dist --with-cleaner
~~~

The cleaned file downloads use new filenames. The two cleaner builds are named `caption-pace-cleaner.en.html` and `caption-pace-cleaner.zh-CN.html`. The existing `caption-pace-offline.*` files are the timing checkers.
