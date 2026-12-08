# Review captions after an Agent Video Toolkit export

Agent Video Toolkit can turn a saved caption JSON file into SRT and WebVTT. Use Caption Pace on the exported files to check display duration, reading speed and line length before publishing. The HTML report lets an editor find the relevant cue and source timing.

## Run the example

Use a working [Agent Video Toolkit checkout](https://github.com/digitalsamba/agent-video-toolkit) and [install uv to get `uvx`](https://docs.astral.sh/uv/getting-started/installation/) if needed. Save the [synthetic caption JSON](../../examples/digital-samba-captions.json) in the toolkit checkout as `demo.captions.json`. The toolkit uses the `.captions.json` suffix to select its existing-caption export path.

Run these commands in the toolkit checkout:

```sh
python tools/captions.py demo.captions.json --srt --vtt
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.7.1/caption_pace-0.7.1-py3-none-any.whl caption-pace demo.srt demo.vtt --format html -o subtitle-review.html
```

Open `subtitle-review.html` in a browser. Both tracks have two cues. Each flags the first cue's 400 ms duration and fast reading speed. Caption Pace writes the report and returns exit code 1 when there are findings.

Change the final word of the first cue (`legible.`) to end at `1600` ms in `demo.captions.json`. Export and check again. Both findings clear and the checker returns 0. The example uses saved, synthetic word timings. No video or transcription is needed, and the subtitle files stay on your machine. The first `uvx` run downloads the pinned installation package from GitHub.

## Review a real export

Use your own SRT or WebVTT from the toolkit. If you adjust a cue, watch the affected part of the video to verify the new timing, readability and alignment with the audio. The HTML report contains the subtitle text, so share it only with people who can read that track.

The before-and-after results were verified with the [toolkit's export command at commit `9c1d36c`](https://github.com/digitalsamba/agent-video-toolkit/blob/9c1d36c7d919bc2eeff86af3a48c7c63bcfea13e/tools/captions.py) and the public Caption Pace v0.7.1 package.
