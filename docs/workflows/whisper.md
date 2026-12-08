# Review Whisper's SRT and WebVTT exports

Whisper exports timed subtitle files. Open the exported SRT or WebVTT in [Caption Pace](https://jsksjosk199-lang.github.io/caption-pace/) to check reading speed, display duration, overlapping cues and line length. The browser can produce a searchable HTML review for a teammate.

To try the review without your own files, [open the video example](https://jsksjosk199-lang.github.io/caption-pace/?example=video) and choose **00:00:01.760** in a finding. To review an actual export, open its subtitle file and choose the matching local video under **Local video preview**.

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
