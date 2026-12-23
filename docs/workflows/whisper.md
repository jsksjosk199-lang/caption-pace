# Review Whisper's SRT and WebVTT exports

Whisper exports timed subtitle files. Open the exported SRT or WebVTT in [Caption Pace](https://jsksjosk199-lang.github.io/caption-pace/) to check reading speed, display duration, overlapping cues and line length. The browser can produce a searchable HTML review for a teammate.

To try the review without your own files, [open the video example](https://jsksjosk199-lang.github.io/caption-pace/?example=video) and choose **00:00:01.760** in a finding. To review an actual export, open its subtitle file and choose the matching local video under **Local video preview**.

## Keep two spoken repeats when removing word highlights

[Open the 12-cue example](https://jsksjosk199-lang.github.io/caption-pace/whisper-highlights/) · [中文](whisper.zh-CN.md)

Whisper can underline each word as it is spoken. With `--word_timestamps True --highlight_words True`, one short sentence can occupy four consecutive SRT cues. Stripping the tags alone leaves the sentence in all four.

For this example we ran Whisper `tiny.en` locally on 8.3 seconds of synthetic speech. The voice says “Please close the door.” twice and then “The baby is sleeping.” The output contains 12 words across three segments. We kept the [word timings](../../examples/whisper-word-times.json), including two words that start and end at the same instant.

| Original cues | After merging | Time span |
| --- | --- | --- |
| 1–4 | Please close the door. | 0.000–2.900 s |
| 5–8 | Please close the door. | 2.900–5.480 s |
| 9–12 | The baby is sleeping. | 5.500–6.880 s |

**If you have only SRT or WebVTT**, open one file in the [highlight tool](https://jsksjosk199-lang.github.io/caption-pace/whisper-highlights/) or paste its text. Review the underlines, then save a copy in the same format or a TXT transcript. The tool runs locally. Download the offline HTML to use it without a connection. The limit is one UTF-8 file up to 5 MiB and 20,000 cues.

Try **Next →** and clear **Merge this group**. The second pass expands into four cues. One has zero duration, so you can save TXT but the timed download waits for a complete merge or corrected input. Select the group again and switch to **Show SRT**. Both spoken lines retain their original start and end times.

The tool requires exact text and touching times. One underline must advance from the first word through the last, with at most one matching unmarked cue in each pause. It keeps ordinary repeated lines and skips partial sweeps, speaker tags and custom positions. A single underlined word on its own remains unchanged. Matching cues lose the moving underline. Sequential SRT cues are renumbered. Unmatched cues keep their markup in the timed copy. Check the preview, especially where editing or styling has changed the source.

**If you still have the JSON**, use Whisper's writer directly. Run this from the repository root in an environment with `openai-whisper` installed. It writes four files in a new `whisper-comparison` directory. The two WAV names specify output stems only. No recording, model or API key is needed for this export.

```python
import json
from pathlib import Path
from whisper.utils import get_writer

source = Path("examples/whisper-word-times.json")
result = json.loads(source.read_text(encoding="utf-8"))
output = Path("whisper-comparison")
output.mkdir()
for fmt in ("srt", "vtt"):
    write = get_writer(fmt, str(output))
    write(result, "moving.wav", options={"highlight_words": True})
    write(result, "plain.wav", options={"highlight_words": False})
```

For this fixture, merging `moving.srt` and `moving.vtt` produced byte-identical copies of `plain.srt` and `plain.vtt` on Windows with `openai-whisper` 20250625. The comparison also passed with a four-word cap and with two lines of width 12. The original 20 ms gap before the last cue is still present. [Review timing](https://jsksjosk199-lang.github.io/caption-pace/) separately against the audio. One synthetic clip demonstrates the export behavior and says little about general recognition accuracy.

The [source module](../../site/whisper-highlights.js) and [tests](../../tests/test_whisper_highlights.mjs) cover the browser tool. Run `node --test tests/test_whisper_highlights.mjs` with Node 22+ or build both offline languages with `python site/build-offline.py --output dist --with-highlights`. The general rolling-caption cleaner and the Python `clean` command use their existing rules.

## Export an existing Whisper result

If you already have Whisper installed and a JSON transcript, use its existing subtitle writers. Save the following as `export_captions.py` beside `recording.json` and run `python export_captions.py` in your Whisper environment.

```python
import json
from pathlib import Path
from whisper.utils import get_writer

source = Path("recording.json")
result = json.loads(source.read_text(encoding="utf-8"))
output = Path("review-input")
output.mkdir(exist_ok=True)
for format in ("srt", "vtt"):
    get_writer(format, str(output))(result, source.name)
```

This writes `review-input/recording.srt` and `review-input/recording.vtt`. You can open either file in the browser checker. To generate one report containing both formats with [uv](https://docs.astral.sh/uv/getting-started/installation/), run the pinned CLI.

```sh
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.9.1/caption_pace-0.9.1-py3-none-any.whl caption-pace review-input/recording.srt review-input/recording.vtt --format html -o review.html
```

The command writes `review.html` and returns 1 when it finds issues, 0 for a clean review, or 2 for an input error. The HTML includes subtitle text. Share it with people who can read that transcript.

## Reproduce the two-cue check

Save the [original synthetic transcript](../../examples/whisper-result.json) as `recording.json`, export, then review. Each format produces two cues with a 140 ms overlap, a 400 ms first cue and a reading-speed finding. The report is written with exit code 1.

Change the first segment's `end` to `1.6`, the second segment's `start` to `1.7`, and its `end` to `3.2`. Export again and rerun the check. Both tracks then have zero findings at the default thresholds and return 0. For your own recording, check any timing or wording change against the audio and picture.

The code above was run unchanged with the installed Whisper 20250625 package, Python 3.12.10 and the public Caption Pace v0.9.1 package. Both original and adjusted inputs produced the results described above. Whisper's complete [subtitle writer module at commit `8609812`](https://github.com/openai/whisper/blob/86098128c0b4f24f0e2aa2994de830614b474227/whisper/utils.py) was also checked separately. This exercise covers saved-result export and subtitle review. It did not run speech recognition or measure transcription accuracy.
