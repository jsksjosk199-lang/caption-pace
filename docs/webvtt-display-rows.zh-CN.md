# 看似空白的一行，为什么会让 VTT 少一句话？

[试试 42 和两声“准备”](https://jsksjosk199-lang.github.io/caption-pace/zh/youtube-subtitle-cleaner/?example=padding) · [七组离线练习](https://jsksjosk199-lang.github.io/caption-pace/zh/practice/) · [English](webvtt-display-rows.md)

示例中的数字 42 滚动出现三次，文稿里只留一次。“准备。”重复说了两遍，两次中间有一个 10 毫秒的清屏画面。下载 SRT，确认第一声在 2.000 秒结束，第二声在 2.010 秒开始。点“全部保留”可以恢复两行滚动显示，清屏留下的空隙仍在。

## 空行和空格行

[WebVTT 解析规则](https://www.w3.org/TR/webvtt1/#parsing)用完全没有字符的行结束字幕块。YouTube 导出的文件有时用单独一行空格占住显示位置，下一行才是台词。如果先去掉行首和行尾的空格，台词就可能和时间码分家。

从 0.10.1 起，清理器识别一种特定的空白画面。它必须是没有标识的 WebVTT 字幕，只含空格或制表符，恰好持续 10 毫秒，且起止时间分别与前后两条有文字的字幕相接。清理器保留空隙，单独报告数量，并在这里中断重复行匹配。其他缺少台词的字幕仍须人工检查。检查器读原件时仍会标出空白和时长问题。SRT 的分隔规则不变。

## 在三份公开样本上复现

| 公开测试文件 | 输入字幕条数 | 可见行数 | 去掉的滚动行 | 另计的空白画面 | 输出条数 |
|---|---:|---:|---:|---:|---:|
| [sample_youtube.vtt](https://github.com/Crowdscriber/caption-parser/blob/4a5ad9f40636c0ac1c92fcdff0886d263729e879/src/test/resources/vtt_files/sample_youtube.vtt) | 899 | 1,322 | 872 | 13 | 450 |
| [sample_youtube_dedupe_tricky.vtt](https://github.com/Crowdscriber/caption-parser/blob/4a5ad9f40636c0ac1c92fcdff0886d263729e879/src/test/resources/vtt_files/sample_youtube_dedupe_tricky.vtt) | 2,251 | 3,372 | 2,246 | 2 | 1,126 |
| [sample_youtube_subtitle_is_number.vtt](https://github.com/Crowdscriber/caption-parser/blob/4a5ad9f40636c0ac1c92fcdff0886d263729e879/src/test/resources/vtt_files/sample_youtube_subtitle_is_number.vtt) | 30 | 45 | 29 | 0 | 16 |

下载上表链接中的原始 VTT，保持文件名和字节不变。用 Python 3.10 或更高版本，在本项目源码根目录运行下方命令。去掉最后的 --dry-run 可另存 TXT、SRT 和 WebVTT，原件不变。

~~~sh
python -m caption_pace clean sample_youtube.vtt sample_youtube_dedupe_tricky.vtt sample_youtube_subtitle_is_number.vtt --dry-run
~~~

对照 v0.10.0，前两份最初都在第 13 行被拒绝。第三份在两个版本都能处理，单独成行的数字保留一次。我们还用 Chrome 和 WebKit 的原生字幕轨道读取三份原件，核对全部 3,180 条的起止时间和可见文字。三份样本都是一段显示和一个 10 毫秒的过渡画面交替出现。第三份从过渡画面开始，所以第一条有字的字幕必须保留。

这些测试材料来自 Crowdscriber 的 caption-parser 仓库，链接固定到同一次提交。本项目没有打包第三方字幕。以上结果只核对文件结构、文字与时间。请对照原视频确认说话次数、读速和最终的时间安排。
