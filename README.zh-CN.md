# Caption Pace

**把重复的自动字幕整理成文稿，发布前再查一遍时间轴和读速。** 在浏览器本地处理 SRT 和 WebVTT，无需注册或上传文件。

[**试用两份字幕**](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/?example=batch) · [**单份去重**](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/) · [**时间轴检查**](https://jsksjosk199-lang.github.io/caption-pace/zh/) · [**字幕摘录**](https://jsksjosk199-lang.github.io/caption-pace/notes/?lang=zh) · [English](README.md)

[![滚动字幕从 6 行整理成 3 行，连续说两遍的“等等！”两句都保留。点击打开示例。](docs/batch-preview-zh.png)](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/?example=batch)

[看 18 秒演示](https://jsksjosk199-lang.github.io/caption-pace/zh/demo/cleaner/) · [下载两份原字幕和六份对照文件](https://jsksjosk199-lang.github.io/caption-pace/demo/cleaner/caption-pace-example-zh.zip) · [接入 yt-dlp](docs/yt-dlp.zh-CN.md) · [七组离线练习](https://jsksjosk199-lang.github.io/caption-pace/zh/practice/)

**一批字幕，一个 ZIP。** 一次拖入最多 20 份 UTF-8 字幕（单份不超过 5 MiB，合计不超过 10 MiB）。每份可读取的文件生成 TXT、SRT、VTT 三种副本。下载前能预览开头几行，也能看到哪些文件被跳过。批量处理会应用全部去重建议，需要逐行确认时请单独打开该文件。

**有一份被跳过了？** [试着改一行](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/?example=repair)。核对空行位置后可以确认、撤销，或另存保留样式的修正版。[重跑 20 份公开字幕](https://jsksjosk199-lang.github.io/caption-pace/zh/guides/subtitle-blank-lines/)，看看为什么只删一个空行，就能从 19 份导出到 20 份。

## 自动字幕转文稿

从 YouTube 导出的字幕，上一句经常又出现在下一条的开头。[打开中文示例](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/)，看看 6 行滚动字幕如何整理成 3 句话。

拖入一个 UTF-8 编码的 SRT 或 VTT 文件（最大 5 MiB），也可以直接粘贴字幕。逐条核对划线内容，有意重复的台词可以点「恢复」。处理完可复制文稿，或下载 TXT、SRT、VTT。导出会省略逐词时间、样式和位置等信息，请保留原件。

**不用下载再导入，就能查去重后的字幕。** 展开「检查时间轴和读速」，在示例里恢复 **00:00:04.000** 那行「等云散开。」。这条字幕只显示 10 毫秒，页面会提示读速过快、显示时间过短。点问题旁的时间码可定位到原文，再点「去掉」，两项提醒就会消失。可下载独立 HTML 报告交给剪辑师，报告中包含去重后的完整字幕。

**数字 42 出现三次，该保留几次？** [打开带空格行的 WebVTT](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/?example=padding)。同一个数字滚动显示，只留一次。两声“准备”中间有一个清屏画面，两次都保留。[三份公开样本，3,180 条字幕的逐条对照](docs/webvtt-display-rows.zh-CN.md)。

[下载中文去重工具](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-cleaner.zh-CN.html) · [English offline HTML](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-cleaner.en.html) · [正式版、Python 工具和校验值](https://github.com/jsksjosk199-lang/caption-pace/releases/tag/v0.10.1)。下载后用浏览器打开单个 HTML 文件即可。

## 从字幕摘一句原话

[试试两声「等等！」](https://jsksjosk199-lang.github.io/caption-pace/notes/?lang=zh&example=train)。点第 2 条的「恢复」，就能看到上一句「我们没赶上火车」又出现了。第 6 秒和第 8 秒的两声「等等！」各自占一条，都保留。

[制作台词卡或笔记](https://jsksjosk199-lang.github.io/caption-pace/notes/?lang=zh)。导入一份 UTF-8 的 SRT 或 WebVTT（最多 5 MiB、20,000 条），搜索并勾选原话。单句可另存 PNG，勾选多句可以按原顺序导出带时间戳的 Markdown 或 TXT。填入对应的 YouTube 链接，就能从笔记跳回原片。

页面上的「分享试用」只复制内置示例链接。要离线使用，展开页面底部的文件说明，下载 HTML 后直接打开。[查看单文件源码](site/notes/index.html)

## 用 Python 或 yt-dlp 处理字幕

下载 [caption-pace.pyz 单文件版](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace.pyz)，用 Python 3.10 或更新版本运行。把文件名换成自己的字幕。

~~~sh
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt --dry-run
python caption-pace.pyz clean lesson.en.vtt lesson.zh.srt
~~~

第一条预览去重数量，第二条在原件旁生成 TXT、SRT、VTT 三份副本。输出重名会跳过。已有 yt-dlp 工作流可以[安装可选插件并用两份自编字幕验证](docs/yt-dlp.zh-CN.md)。

下载源码后，在项目根目录用 Python 或 Node.js 22 以上版本运行示例。

~~~sh
python -m caption_pace clean examples/rolling.vtt --format txt --stdout
node tools/clean-captions.mjs examples/rolling.vtt txt
node tools/clean-captions.mjs examples/rolling.vtt srt > cleaned.srt
~~~

请把结果写入新文件。脚本默认应用所有匹配，逐条恢复请用网页版。[匹配规则与导出限制（英文）](docs/rolling-captions.md)

## 检查字幕时间和读速

[直接查看 140 毫秒的重叠](https://jsksjosk199-lang.github.io/caption-pace/zh/?example=overlap)，再[对照修正结果](https://jsksjosk199-lang.github.io/caption-pace/zh/?example=fixed)。也可以[下载离线检查器](#离线检查器)。

[![打开中文示例，查看 SRT 和 WebVTT 各一处 140 毫秒重叠](docs/browser-checker-zh.png)](https://jsksjosk199-lang.github.io/caption-pace/zh/?example=overlap)

[**接入 GitHub Actions**](docs/github-actions.md)。可先只生成报告，也可让有发现的检查阻止合并。

**[接入 pre-commit](docs/pre-commit.md)**。在提交 Git 之前自动检查已暂存的 SRT 或 WebVTT。用简体中文预设时，将 `args` 写为 `[--profile, zh-hans, --]`。

**[打开中文版字幕检查器](https://jsksjosk199-lang.github.io/caption-pace/zh/)**。选择你自己的字幕，或点 **试用示例** 看英文 SRT 和中文 WebVTT。字幕在当前浏览器标签页里读取，网页不会上传文件。结果可按字幕文件、问题类型和内容筛选，并下载 JSON 或独立的中文 HTML 报告。两种报告都包含原始字幕文字。

[读速计算器](https://jsksjosk199-lang.github.io/caption-pace/zh/guides/subtitle-reading-speed/) 支持粘贴一至两条带时间码的字幕。看同一句话分成两行、精简文字或延长时间，哪一种能放得下。[查看中文与法语的命令行对照](examples/localized-subtitle-qa/README.md)。

**字幕交付与本地化团队：** 可按简体中文或英文预设复查读速、重叠和时间结构，再把独立 HTML 审阅报告交给编辑。预设只是可调整的复查起点，不是正式交付合规认证。如果需要批量检查、团队专用阈值或交付流程接入，欢迎[提交小范围合作需求](https://github.com/jsksjosk199-lang/jsksjosk199-lang/issues/new?template=collaboration.yml)；只需说明非敏感场景和预期结果，勿在公开 Issue 上传未发布字幕或客户素材。开源工具仍可免费使用。

## 对照视频复查字幕

[打开视频示例](https://jsksjosk199-lang.github.io/caption-pace/zh/?example=video)，点 **00:00:01.760** 就能定位到两条字幕重叠的位置。检查自己的字幕时，在结果区展开**本地视频预览**，选择对应的 MP4 或 WebM。视频留在当前标签页，HTML 和 JSON 报告不会包含视频。

## 离线检查器

下载[中文版 HTML](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-offline.zh-CN.html)、[英文版 HTML](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-offline.en.html)或[双语 ZIP](https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption-pace-offline.zip)。用浏览器打开 HTML 即可检查字幕、导出报告，首次打开也支持断网。下载 ZIP 后先解压。

如需从源码生成双语离线页，在仓库根目录运行 `python site/build-offline.py --output dist`。

## 检查本地文件

用 `uvx` 检查本地字幕。首次运行会从 GitHub 下载指定版本的安装包。[安装 uv（含 uvx）](https://docs.astral.sh/uv/getting-started/installation/)

~~~sh
uvx --no-index --from https://github.com/jsksjosk199-lang/caption-pace/releases/download/v0.10.1/caption_pace-0.10.1-py3-none-any.whl caption-pace episode.srt --profile zh-hans --format html -o review.html
~~~

将 `episode.srt` 换成你的字幕路径，再用浏览器打开 `review.html`。退出码 `1` 表示报告已生成，里面有待复查的项目。

### 从源码运行样例

下面的命令从仓库根目录运行，需要 Python 3.10 或更新版本。样例故意保留了问题，因此生成报告后返回退出码 1。

~~~sh
python -m caption_pace examples/field-notes.vtt --profile zh-hans --format html -o review.html
~~~

用浏览器打开生成的 `review.html`。如果需要在 CI 里自动检查，改用 `--format json`。

**设了 1.6 秒，为什么只剩 40 毫秒？** [对照四次字幕导出](https://jsksjosk199-lang.github.io/caption-pace/zh/guides/agent-video-toolkit/) · [命令与练习文件](docs/workflows/digital-samba-agent-video-toolkit.zh-CN.md)。Caption Pace 已列入 [Agent Video Toolkit 的社区扩展](https://github.com/digitalsamba/agent-video-toolkit#community-add-ons)（[PR #301](https://github.com/digitalsamba/agent-video-toolkit/pull/301)）。案例由本项目维护方实测，对方[未评测此工具](https://github.com/digitalsamba/agent-video-toolkit/issues/300#issuecomment-7510171959)。

**Whisper 逐词高亮让一句话重复了四次？** [打开 12 条合成 3 条的例子](https://jsksjosk199-lang.github.io/caption-pace/zh/whisper-highlights/)。保留说过两遍的原话，另存 SRT、VTT 或 TXT。[用原始 JSON 重跑](docs/workflows/whisper.zh-CN.md) · [检查读速和重叠](docs/workflows/whisper.md)。

使用 faster-whisper 时，可以按[字幕段导出教程](docs/workflows/faster-whisper.md)一次读取结果，同时生成 SRT 和 WebVTT 后审阅。

WebVTT 使用 UTF-8。SRT 还可读取带 BOM 的 UTF-16。如果确定旧 SRT 使用 GB18030、GBK 或 Big5，可以在网页选好备用编码再打开文件，或给命令加 `--srt-encoding gb18030` 或 `--srt-encoding big5`。只有无 UTF BOM 且按 UTF-8 读取失败的 SRT 才会尝试备用编码。遇到不同软件的扩展字符解读不一致时，可在字幕编辑器里先另存为 UTF-8。

`general`、`en-us` 和 `zh-hans` 提供三套初始读速与行长阈值。你可以用 `--max-cps`、`--max-line-chars` 等参数改单项。它们用于提示可能需要人工复查的字幕。不同交付方可能有自己的标准，同屏对白也可能需要保留重叠。

如果遇到误报，请提交最小的合成字幕例子，并写明使用的阈值和预期结果。JSON 与 HTML 报告可能包含完整字幕文字。

[英文说明](README.md) · [提交问题](https://github.com/jsksjosk199-lang/caption-pace/issues/new/choose) · [版本发布](https://github.com/jsksjosk199-lang/caption-pace/releases)
