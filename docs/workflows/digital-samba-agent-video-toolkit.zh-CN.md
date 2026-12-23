# 检查 Agent Video Toolkit 导出的字幕

[English](digital-samba-agent-video-toolkit.md) · [看四条时间轴](https://jsksjosk199-lang.github.io/caption-pace/zh/guides/agent-video-toolkit/) · [下载四组练习文件](https://jsksjosk199-lang.github.io/caption-pace/guides/agent-video-toolkit/Caption-Pace-Timing-Lab.zip)

一句话显示得够久，和下一句之间仍可能没有足够的空白。下面四组用了相同的两句台词，第二句都从第 2 秒开始。

| 导出方式 | 第一句结束 | 两句间隔 | 第一句每秒字符数 | 每份字幕的检查结果 |
| --- | ---: | ---: | ---: | --- |
| 默认按词导出 | 0.400 秒 | 1,600 毫秒 | 55 | 读速过快，时长过短 |
| 只把第 4 个词的结束时间改到 1,600 毫秒 | 1.600 秒 | 400 毫秒 | 13.75 | 未发现问题 |
| 阅读模式 | 1.900 秒 | 100 毫秒 | 11.579 | 未发现问题 |
| 阅读模式，最短显示 1.6 秒 | 1.960 秒 | 40 毫秒 | 11.224 | 间隔过短 |

[导出器的阅读模式](https://github.com/digitalsamba/agent-video-toolkit/blob/5643feb95b189c2a5cbf82e0f8653bd7a1fe8204/tools/captions.py#L327-L354)在达到最短显示时长后，还会尝试多停留 900 毫秒，遇到下一句就提前收尾。最后一组在 1.960 秒结束，离第二句只剩 40 毫秒。两句没有重叠，通用预设仍会提示间隔短于 80 毫秒。

## 直接看结果

完整解压后打开 `index.html`。每个文件夹都包含一份自编的词级时间数据、两份字幕和 HTML、JSON 两种报告。无需视频、音频、模型或密钥。

想用命令行复查，可以新建一个目录，把任意一组的 `demo.srt` 和 `demo.vtt` 复制进去，再把 [caption-pace.pyz](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.0/caption-pace.pyz) 放在同一个目录。用 Python 3.10 或更高版本运行下面这条命令。

~~~sh
python caption-pace.pyz demo.srt demo.vtt --format html -o review.html
~~~

装有 [uvx](https://docs.astral.sh/uv/getting-started/installation/) 时也可用下面这条命令。第一次需要联网下载指定版本的安装包。

~~~sh
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.0/caption_pace-0.10.0-py3-none-any.whl caption-pace demo.srt demo.vtt --format html -o review.html
~~~

退出码 `1` 表示报告已经生成，里面有待复核的项目。退出码 `0` 表示所选检查通过。报告包含完整台词，转交他人之前请确认分享范围。

## 从词级数据重新导出

准备好 [Agent Video Toolkit v0.32.0](https://github.com/digitalsamba/agent-video-toolkit/releases/tag/v0.32.0) 及其 Python 依赖。即使只导出已存好的 JSON，配音模块也会导入 `python-dotenv`。把[自编样例](../../examples/digital-samba-captions.json)保存到工具目录，命名为 `demo.captions.json`，保留完整后缀。每次导出都会使用相同文件名，请先复制练习文件，分别保存四组结果。

1. 默认导出用 `python tools/captions.py demo.captions.json --srt --vtt`。
2. 复制一份自编 JSON，只把第 4 个词的 `endMs` 改成 `1600`，再运行同一条命令。
3. 换回原始 JSON，在第一条命令后加 `--cue-style reading`。
4. 继续用原始 JSON，在第一条命令后加 `--cue-style reading --min-duration 1.6`。

每次导出后再检查两份字幕。最后一组如果允许 40 毫秒间隔，可以在 Caption Pace 检查命令后加 `--min-gap-ms 40`。两份字幕都保持不变，提示随检查条件改变。真实项目要按交付要求操作，调整前先听原声、看镜头切点。

## 核验范围

本项目使用[该版本的导出器](https://github.com/digitalsamba/agent-video-toolkit/blob/5643feb95b189c2a5cbf82e0f8653bd7a1fe8204/tools/captions.py)和 [Caption Pace v0.10.0](https://github.com/jsksjosk199-lang/caption-pace/releases/tag/v0.10.0) 亲自复查。四组测试里，独立 Python 应用与 wheel 生成的英文报告逐字节一致。练习包保留原始 JSON 检查结果，展示页用当前 HTML 模板渲染，只调整英文单复数。对方项目已把 Caption Pace [列入社区扩展](https://github.com/digitalsamba/agent-video-toolkit/pull/301)，没有评测本工具。
