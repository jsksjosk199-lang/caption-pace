# Review Agent Video Toolkit subtitles with Caption Pace

[中文](digital-samba-agent-video-toolkit.zh-CN.md) · [Compare four timelines](https://jsksjosk199-lang.github.io/caption-pace/guides/agent-video-toolkit/) · [Download the four exercises](https://jsksjosk199-lang.github.io/caption-pace/guides/agent-video-toolkit/Caption-Pace-Timing-Lab.zip)

A cue can stay on screen long enough and still leave too little space before the next cue. These four exports use the same two sentences. The next cue starts at 2.000 s every time.

| Export | First cue ends | Blank interval | First cue, chars/s | Findings per track |
| --- | ---: | ---: | ---: | --- |
| Default words | 0.400 s | 1,600 ms | 55 | Fast reading and short duration |
| Change only word 4's end to 1,600 ms | 1.600 s | 400 ms | 13.75 | None |
| Reading mode | 1.900 s | 100 ms | 11.579 | None |
| Reading mode with a 1.6 s minimum | 1.960 s | 40 ms | 11.224 | Short gap |

The [exporter](https://github.com/digitalsamba/agent-video-toolkit/blob/5643feb95b189c2a5cbf82e0f8653bd7a1fe8204/tools/captions.py#L327-L354) tries to hold a reading cue for up to 900 ms after satisfying its minimum. The next cue limits that extension. Here the first cue ends 40 ms before the next one. Caption Pace's general preset flags positive gaps under 80 ms. Neither cue overlaps the other.

## Check the ready-made files

Extract the ZIP and open `en.html`. Each of the four folders includes two exported tracks, their original word timings, an HTML report and machine-readable JSON. All dialogue is invented. No audio, video, model or API key is needed to inspect these files.

To repeat the checks, place [caption-pace.pyz](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.0/caption-pace.pyz) in a fresh folder beside copies of `demo.srt` and `demo.vtt` from any one exercise. With Python 3.10 or newer, run this command.

~~~sh
python caption-pace.pyz demo.srt demo.vtt --format html -o review.html
~~~

Or, with [uvx](https://docs.astral.sh/uv/getting-started/installation/) and a connection for the first package download, run the following command.

~~~sh
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.0/caption_pace-0.10.0-py3-none-any.whl caption-pace demo.srt demo.vtt --format html -o review.html
~~~

Exit code `1` means a report was written with findings. Exit code `0` means the selected checks passed. The report includes the dialogue. Share it only with people allowed to see that track.

## Reproduce the exports

Use [Agent Video Toolkit v0.32.0](https://github.com/digitalsamba/agent-video-toolkit/releases/tag/v0.32.0) with its Python dependencies. The saved-JSON export path imports `python-dotenv` via the voiceover module. Save the [sample JSON](../../examples/digital-samba-captions.json) as `demo.captions.json` in the toolkit checkout. Keep the suffix. Export each variation on its own copy since the exporter reuses the same output names.

1. For the default export run `python tools/captions.py demo.captions.json --srt --vtt`.
2. In a copy of the invented JSON, set only the fourth word's `endMs` to `1600`, then run the same command.
3. Use the original JSON again. Add `--cue-style reading` to the first command.
4. Keeping the original JSON, add `--cue-style reading --min-duration 1.6` to the first command.

Recheck the exported tracks after every change. With the fourth pair, add `--min-gap-ms 40` to the Caption Pace check if the delivery brief allows a 40 ms gap. This clears the finding without changing either file. With real speech, compare the cut with the sound and picture before changing word timings or delivery limits.

## What was verified

We used the [released exporter](https://github.com/digitalsamba/agent-video-toolkit/blob/5643feb95b189c2a5cbf82e0f8653bd7a1fe8204/tools/captions.py) with the synthetic JSON and [Caption Pace v0.10.0](https://github.com/jsksjosk199-lang/caption-pace/releases/tag/v0.10.0) on both formats. The standalone Python application and the wheel produced byte-identical English HTML in all four runs. The exercise retains the released JSON and renders it with the current HTML template, which adjusts only singular and plural labels. This is our compatibility test. The [upstream listing](https://github.com/digitalsamba/agent-video-toolkit/pull/301) does not imply a review or endorsement.
