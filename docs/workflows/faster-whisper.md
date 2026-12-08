# Review faster-whisper segments as SRT and WebVTT

This optional example connects an existing [faster-whisper](https://github.com/SYSTRAN/faster-whisper#usage) transcription to Caption Pace. It exports segment-level captions for review, using faster-whisper's timestamp formatter. Caption Pace itself does not require faster-whisper.

## Export your existing result once

Copy the original [export_segments.py helper](../../examples/faster-whisper/export_segments.py) beside your transcription script. In your existing faster-whisper environment, call it after your existing transcription call:

```python
from export_segments import write_subtitles

# Keep your existing model and recording.
segments, info = model.transcribe("recording.wav")
write_subtitles(segments, "review-input")
```

Iterating `segments` performs faster-whisper's inference. The helper consumes it once and writes both `review-input/recording.srt` and `review-input/recording.vtt`. It preserves segment boundaries and overlaps, normalizes line endings, and escapes plain-text markup. It does not wrap long lines, highlight words or change timing automatically.

Choose an output directory where these filenames can be replaced: the helper overwrites existing `recording.srt` and `recording.vtt`. Empty results, unsupported cue text and invalid timestamps raise `ValueError` before either file is written. A filesystem error can still leave only one output.

## Open the files or make one report

Open either export in the [browser checker](https://jsksjosk199-lang.github.io/caption-pace/). Choose the matching video under **Local video preview**, then select a finding's timecode to review that moment. Your chosen files are processed in the tab. The separate [five-second video example](https://jsksjosk199-lang.github.io/caption-pace/?example=video) needs no installation.

For a report containing both formats, run the pinned CLI with [uv](https://docs.astral.sh/uv/getting-started/installation/):

```sh
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.9.1/caption_pace-0.9.1-py3-none-any.whl caption-pace review-input/recording.srt review-input/recording.vtt --format html -o review.html
```

Findings still write `review.html` and return 1. A clean report returns 0; an input error returns 2. The HTML includes subtitle text, so share it with intended readers.

## Reproduce without a model

In a checkout of this repository, with faster-whisper already installed, run:

```sh
python examples/faster-whisper/demo.py --output review-input
```

This constructs two invented `Segment` objects. Each exported format has two cues, with a 140 ms overlap, a 400 ms short cue and a reading-speed finding at the default thresholds. The review command above writes its report and returns 1.

To replace these invented files with adjusted timings and review again:

```sh
python examples/faster-whisper/demo.py --adjusted --output review-input
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.9.1/caption_pace-0.9.1-py3-none-any.whl caption-pace review-input/recording.srt review-input/recording.vtt --format html -o review.html
```

The first cue now ends at 1.6 seconds, and the second runs from 1.7 to 3.2. Both formats have zero findings and the review returns 0. Check real text or timing changes against the audio and picture; intentional simultaneous dialogue can require overlaps.

The complete installed faster-whisper 1.2.1 package, Python 3.12.10 and the public Caption Pace v0.9.1 package were used for this synthetic export-and-review test. The exporter was also checked for single iteration, minute rounding, hour timestamps, Unicode and multiline text, markup, empty results and invalid input. No model was downloaded or run, and this test did not recognize speech or verify audio/caption alignment. The helper is an independent example, not an upstream API or endorsement.
