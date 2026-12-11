# Localized subtitle QA: review the language, not just the timestamps

This is a reproducible first-party demonstration using invented subtitles.
A generic reading-speed threshold can pass a crowded caption that needs
revision for a particular delivery language or client. Caption Pace checks
the actual text and timestamps; it does not translate or rewrite subtitles.

**Measured with Caption Pace 0.9.1**, at source commit
[`8404520`](https://github.com/jsksjosk199-lang/caption-pace/commit/8404520422d5ef232a4efee50c6fb32f52fbaeca).
All inputs are synthetic. No upstream code, customer footage, or third-party
subtitle file was run or copied.

## Observed result

| Synthetic file and selected threshold | First cue | Findings | CLI exit |
| --- | ---: | --- | ---: |
| [Chinese draft](zh-draft.srt), general profile (18 CPS / 42 chars) | 20 chars / 1.2 s = 16.667 CPS | 0 | 0 |
| Same Chinese draft, `zh-hans` (9 CPS / 16 chars) | 16.667 CPS | 1 fast-reading, 1 long-line | 1 |
| [Reviewed Chinese text](zh-reviewed.srt), `zh-hans` | 10 chars / 1.2 s = 8.333 CPS | 0 | 0 |
| [French draft](fr-draft.srt), general profile (18 CPS) | 31 chars / 1.8 s = 17.222 CPS | 0 | 0 |
| Same French draft, explicit 15 CPS maximum | 17.222 CPS | 1 fast-reading | 1 |
| [Reviewed French text](fr-reviewed.srt), explicit 15 CPS maximum | 22 chars / 1.8 s = 12.222 CPS | 0 | 0 |

The example preserves every cue timestamp and changes only the first cue's
invented wording in each track. Both reviewed tracks passed the selected
automated checks. This is **not** evidence of semantic translation accuracy,
audio sync, or formal compliance. The 15 CPS limit is an illustrative project
requirement, not a claim about a national or platform standard. Select the
delivery thresholds your team actually uses. Character counting follows
Caption Pace's documented heuristic.

Download and open the generated reports locally: [Chinese profile review](review-zh.html) ·
[15 CPS review](review-fr.html). Each report contains both the draft and
reviewed track, original cue text, timings and findings.
[Recorded machine-readable results](results.json).

## Reproduce from the checkout

Requires Python 3.10+. Run from the repository root; no network is required
by the checker.

```sh
python -m caption_pace examples/localized-subtitle-qa/zh-draft.srt --profile general
python -m caption_pace examples/localized-subtitle-qa/zh-draft.srt --profile zh-hans
python -m caption_pace examples/localized-subtitle-qa/zh-reviewed.srt --profile zh-hans

python -m caption_pace examples/localized-subtitle-qa/fr-draft.srt --profile general
python -m caption_pace examples/localized-subtitle-qa/fr-draft.srt --max-cps 15
python -m caption_pace examples/localized-subtitle-qa/fr-reviewed.srt --max-cps 15
```

Exit 1 is expected for the two drafts with the stricter criteria. It means
the audit found something to review, not a crash. The two corrected tracks
return 0. To produce a single shareable Chinese review:

```sh
python -m caption_pace examples/localized-subtitle-qa/zh-draft.srt examples/localized-subtitle-qa/zh-reviewed.srt --profile zh-hans --format html -o review.html
```

The comparison report exits 1 because it includes the original flagged
draft. The HTML file is still written. Open the report, filter for
fast-reading or long-line, inspect the cue text and its source line, and
send it only to an authorized editor because it contains the subtitle text.

For your actual project, review the meaning and natural flow of any edits,
then check timing against the source video/audio. The checker does not
automatically shorten or merge translated cues.

## Why this workflow matters

Two independent public feature requests illustrate the need for
language-specific or configurable reading limits:

- [creator-skills #5](https://github.com/AI-Talentlabs/creator-skills/issues/5):
  its English defaults are too permissive for Simplified Chinese captions.
  Caption Pace already includes a review-oriented Chinese preset; this demo
  does not implement the requested Malay profile or modify creator-skills.
- [gemini-srt-translator #112](https://github.com/MaKTaiL/gemini-srt-translator/issues/112):
  a translator wants to constrain CPS and identifies the need for shortening
  after translation. Caption Pace can audit the resulting SRT against the
  chosen limit; it does not perform the requested AI rewriting.

These are public problem statements, not customers, integrations, reviews
or endorsements. No external repository was changed for this demonstration.

## 中文说明

普通检查可能认为一条 1.2 秒、20 字的中文字幕没有问题；选择简体中文预设后，
同一条字幕会提示读速过快和行过长。保留原时间轴，只将这条自编字幕精简到 10 字，
再检查，就通过了这组自动规则。法语例子演示怎样指定项目需要的 15 CPS 阈值，
而不需要把该值当成所有语言的统一标准。

可下载上面的两份独立 HTML 审阅报告，编辑无需安装 Python 就可以打开复查。
所有样例均为自编，验收还需要人工确认翻译、画面和声音。想把这种复查做成批量
交付流程，可以[描述小范围合作需求](https://github.com/jsksjosk199-lang/jsksjosk199-lang/issues/new?template=collaboration.yml)，
仅描述公开或合成场景；不要提交未发布的字幕、客户文件或账号资料。
