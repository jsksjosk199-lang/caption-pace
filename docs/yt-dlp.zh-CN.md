# 本地字幕去重与 yt-dlp 插件

手里已经有 SRT 或 VTT，可以[直接在中文网页试两份字幕](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/?example=batch)。网页会在本机处理文件。经常用命令行的人可以选择下面两种用法。

[English](yt-dlp.md) · [下载 Python 单文件版](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace.pyz) · [下载 yt-dlp 插件 ZIP](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-yt-dlp.zip)

## 已有字幕，直接整理

需要 Python 3.10 或更新版本。把下载的 caption-pace.pyz 和字幕放在同一目录，在该目录运行。命令里的文件名请换成自己的。

~~~sh
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt --dry-run
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt
~~~

第一条只显示去重数量。第二条会在每份原件旁生成 TXT 文稿、SRT 和 VTT 字幕。以 lesson.en.vtt 为例，新文件是 lesson.en.clean.txt、lesson.en.clean.srt 和 lesson.en.clean.vtt。

- 只要文稿时加 `--format txt`。要直接输出文字，用 `python caption-pace.pyz clean lesson.en.vtt --format txt --stdout`。
- 改存其他位置时加 `--output-dir reviews`，要先建好文件夹。
- 去重命令接受 UTF-8 编码的 SRT 或 VTT，每份最多 5 MiB。遇到重名副本、已经处理过的 .clean.srt 或 .clean.vtt、无法读取的字幕，会跳过该文件并继续处理其他文件。
- 全部成功返回 0，有文件被跳过时返回 2。检查读速使用另一条命令，发现问题返回 1。

## 让 yt-dlp 写出字幕时顺便整理

Caption Pace 是独立插件，只处理本次任务已经写出的 SRT 或 VTT。去重步骤本身无需 FFmpeg。请只处理你有权使用的字幕。

1. 新建一个空文件夹 plugins，放入 caption-pace-yt-dlp.zip，保留 ZIP 格式。插件会在本机执行代码，可先查看[入口](../integrations/yt-dlp/captionpace.py)和[去重逻辑](../caption_pace/cleaner.py)。
2. 从 plugins 的上一级目录运行。保留原命令里的字幕语言和 `--write-subs` 或 `--write-auto-subs`，追加下面这组选项。

~~~text
--no-plugin-dirs --plugin-dirs ./plugins --sub-format vtt/srt --use-postprocessor "CaptionPace:when=before_dl"
~~~

3. 从终端找带有 [CaptionPace] 的提示，到字幕的最终保存目录中查看三个新文件。

这次运行只会加载指定目录里的插件。before_dl 阶段能读到已经写出的字幕，使用 `--skip-download` 时也能工作。后续的转换、嵌入或删除由 yt-dlp 的其他设置决定，插件不会改变原来用于嵌入的字幕。

某条字幕格式不支持、文件损坏或输出重名时，插件会提示并跳过。即使 yt-dlp 正常退出，也请核对副本。要在脚本里严格判断成功与否，可以对本地文件使用上面的 clean 命令。

## 用两份自编字幕验证

下载本仓库源码，在项目根目录操作。当前 Python 环境需要已经安装 yt-dlp。下面的演示从本地临时文件读取自编字幕，不需要提供账号或视频链接。

~~~sh
python tools/build-portable.py --output dist
python tools/try-yt-dlp.py dist/caption-pace-yt-dlp.zip
~~~

第一份英文 VTT 里，滚动显示的 6 行会整理成 3 行。第二份中文 SRT 里，人物连续说了两次“等等！”，两句都保留。脚本核对两份原件、六个副本和 4.010 秒的结束时间后，会输出 OK。

## 哪些地方需要人工复核

程序按相邻字幕的完整行进行匹配，无法听出说话人的意图。导出会省略样式、位置和逐词时间。请保留原件。要恢复某一行，用[单份字幕工具](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/)打开原件。要检查结果，运行 `python caption-pace.pyz lesson.zh.clean.srt --profile zh-hans --format html -o review.html`。请按实际语言选择读速预设，报告包含完整字幕，分享前请先核对。

[用自编片段反馈问题](https://github.com/jsksjosk199-lang/caption-pace/issues/new/choose) · [yt-dlp 插件说明](https://github.com/yt-dlp/yt-dlp#plugins)
