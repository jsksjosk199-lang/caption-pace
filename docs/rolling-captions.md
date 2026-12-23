# Rolling captions to plain dialogue

[Try the browser cleaner](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/) · [中文版](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/) · [Synthetic WebVTT](../examples/rolling.vtt)

A rolling display carries a line from the previous screen into the next. A transcript that simply joins every cue repeats that line. This pattern is described in [yt-dlp issue #1734](https://github.com/yt-dlp/yt-dlp/issues/1734). Caption Pace works on a subtitle file you already have.

| Time in the example | Lines displayed | Text kept |
| --- | --- | --- |
| 0.000–2.000 | A | A |
| 2.000–4.000 | A and B | B |
| 4.000–4.010 | B | Previous B extended to 4.010 |
| 4.010–6.500 | B and C | C |

## Test two different kinds of repetition

[Run the two-file example](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=batch). Both tracks are synthetic. The four cues above turn into three timed cues. The other file has two consecutive one-second cues that each say **Wait!**. Both stay in the transcript.

Choose **Download ZIP** to inspect all six files. Each track has a plain transcript and two timed versions. Filenames start with the input's position in the batch, so matching names stay distinct. Punctuation in names may change. The archive contains only the derived files. Keep the originals.

The batch accepts up to 20 UTF-8 SRT or VTT files, 5 MiB per file and 10 MiB total. Invalid tracks are listed separately and skipped. If every track fails, download stays disabled. The preview shows up to five lines per file. Batch processing applies all matches, independent of edits in the single-file view. Open one file on its own to restore a line or check timing.

## What the cleaner considers a repeat

- Compare consecutive original cues with increasing start times, nondecreasing end times and a gap or overlap of at most 250 ms. Skip pairs containing explicit WebVTT voice markup.
- Compare the last one to eight visible lines of one cue against the start of the next. Ignore differences in whitespace and Unicode composition. Case and punctuation must match.
- Drop the longest matching prefix when new lines follow it. Keep adjacent identical standalone sentences. An unchanged cue between two matching windows can be merged into its predecessor if it lasts at most 250 ms or follows a longer window that has shed a line.
- Review the highlighted cuts before publishing. **Restore** puts an original line group back. **Keep all lines** disables deduplication while retaining plain-text conversion. Editing only timestamps preserves restorations for matching cuts. Loading another file or changing the sequence of caption text starts a new review.

## Review a skipped file

[Try a broken SRT with a second, valid track](https://jsksjosk199-lang.github.io/caption-pace/youtube-subtitle-cleaner/?example=repair). An extra blank line after the first timestamp separates it from the word “Wait!”. Check the two neighboring lines, then select **Remove one blank line**. The ZIP now includes both tracks. **Undo repair** excludes the broken file again without renumbering the other track. Individual files work too.

The browser preview offers a change only when it finds a single likely boundary and can read the whole result. A missing separator may need to go before the next timestamp or before its SRT cue number. Check the preview, especially when a line of dialogue might be a cue identifier. Multiple errors, uncertain boundaries and invalid times may require a text editor. Typing or loading a new file clears the previous suggestion.

- **Save repaired SRT** or **Save repaired VTT** keeps the source timings, tags, positions and repeats. On a file import, it also keeps the UTF-8 BOM and line endings. A browser may normalize line endings when you paste.
- **Download ZIP** includes the cleaned TXT, SRT and VTT copies only. Check the result with the original video. A readable file can still have timing or reading-speed warnings.
- The Python CLI, yt-dlp plugin and Node command skip malformed tracks. Review or repair the source separately before running them again.

[Replay a 20-track check](https://jsksjosk199-lang.github.io/caption-pace/guides/subtitle-blank-lines/). The first run produced 57 outputs. Removing one empty line in a copy of one German SRT added three more while leaving the first 57 unchanged. All 802 cues in this sample had zero rolling-line cuts. This checks parsing and export consistency. The separate two-file example above tests rolling lines and intentional repetition. Running the public replay contacts GitHub for the pinned source files only after you choose it.

## Check the cleaned subtitles

Expand **Check timing and reading speed** to run the checker on the current cleaned export. Choose the reading profile that matches the dialogue. General, English (US) and Simplified Chinese use the same thresholds as the full checker. Treat the limits as prompts for human review. The profile stays selected when you load another file in the same tab.

Restore the 4.000–4.010 cue in the sample. Two findings appear for that cue. Its text is too quick to read and its duration is only 10 ms. Click a timestamp to select the original timing line even if earlier cues were merged. Change the time or remove the repeated line again to recheck. The checker leaves timestamps and text under your control.

The downloadable HTML report is built from the serialized WebVTT export. SRT uses the same cleaned text and timings. The report contains the cleaned text and file name. Review it before sharing. No local file contents are sent to a server.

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

## Python and yt-dlp

The Python command can make three local copies per input. The optional yt-dlp postprocessor uses the same Python module to process subtitle sidecars. [Setup and a reproducible two-track example](yt-dlp.md).

## Open the cleaner offline

Choose the English or Simplified Chinese cleaner HTML from the [project releases](https://github.com/jsksjosk199-lang/caption-pace/releases) and open it in a modern browser. Each file includes the parser, interface, styles and sample. Opening navigation links requires a connection. The demo link always points to the public sample.

To reproduce both files from a checkout, use Python 3.10+.

~~~sh
python site/build-offline.py --output dist --with-cleaner
~~~

The cleaned file downloads use new filenames. The two cleaner builds are named `caption-pace-cleaner.en.html` and `caption-pace-cleaner.zh-CN.html`. The existing `caption-pace-offline.*` files are the timing checkers.
