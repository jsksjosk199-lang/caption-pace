# Check captions in GitHub Actions

Run Caption Pace in a pull request when the changed files include SRT or WebVTT subtitles. The action works on the runner, uses the existing Python checker, and writes a JSON report and finding count.

## Start in report-only mode

Save this as `.github/workflows/subtitle-review.yml`:

~~~yaml
name: Subtitle review

on:
  pull_request:
    paths:
      - 'captions/**/*.srt'
      - 'captions/**/*.vtt'

permissions:
  contents: read

jobs:
  captions:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
      - uses: actions/setup-python@v6
        with:
          python-version: '3.12'
      - uses: jsksjosk199-lang/caption-pace@v0.8.0
        id: captions
        with:
          path: 'captions/**/*'
          fail-on-findings: 'false'
      - name: Show finding count
        env:
          FINDINGS: ${{ steps.captions.outputs.findings }}
        run: echo "$FINDINGS finding(s)"
~~~

The action checks supported subtitle files that match in the whole checkout for the supplied pattern, including those a PR did not change. Use a more specific glob or literal path to narrow the audit. Set `fail-on-findings: 'true'` when the checks should fail the workflow. Some overlapping cues are deliberate, so try report-only mode before enabling a required check.

## Inputs and outputs

| Input | Default | Details |
| --- | --- | --- |
| `path` | Required | One checkout-relative SRT/WebVTT path or slash-delimited glob |
| `fail-on-findings` | `true` | Use `false` for a report-only run |
| `profile` | `general` | Also supports `en-us` and `zh-hans` |
| `srt-encoding` | `utf-8` | Use `gb18030` or `big5` for known SRT encoding if UTF-8 decoding fails. WebVTT stays UTF-8. |
| `output` | `caption-pace-report.json` | A checkout-relative JSON destination |

Each successful report step provides `report`, `files`, `findings`, and `exit-code`. An audit exit code of 0 means clean, and 1 means findings. A bad input fails the action even in report-only mode. The JSON report contains cue text. Add an upload step only if that report can be shared with people who can access workflow artifacts.

To reproduce your first finding yourself, try the [subtitle overlap walkthrough](https://jsksjosk199-lang.github.io/caption-pace/guides/subtitle-overlap/).
