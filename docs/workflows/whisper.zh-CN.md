# 把 Whisper 逐词高亮合回普通字幕

[试用 12 条字幕的例子](https://jsksjosk199-lang.github.io/caption-pace/zh/whisper-highlights/) · [English](whisper.md)

开启 `--word_timestamps True --highlight_words True` 后，Whisper 会把当前读到的词加上下划线。四个词的一句话可能连续出现四次。只删掉下划线标签，文稿里还会留下四句话。

这次用本机合成语音念了三句英文，前两句都是 “Please close the door.”，最后一句是 “The baby is sleeping.”。把约 8.3 秒的音频交给 Whisper `tiny.en` 在本机识别，得到三段、十二个词。[词级时间样本](../../examples/whisper-word-times.json)保留了识别结果里的两处零时长。

| 原始字幕 | 合并后 | 显示时间 |
| --- | --- | --- |
| 第 1–4 条 | Please close the door. | 0.000–2.900 秒 |
| 第 5–8 条 | Please close the door. | 2.900–5.480 秒 |
| 第 9–12 条 | The baby is sleeping. | 5.500–6.880 秒 |

## 只剩 SRT 或 WebVTT

用[逐词高亮工具](https://jsksjosk199-lang.github.io/caption-pace/zh/whisper-highlights/)打开文件，或粘贴带时间码的字幕。每次处理一份 UTF-8 文件，最多 5 MiB、20,000 条。输入只在本页处理。需要断网使用时，可以下载独立 HTML 文件。

1. 在示例中点「下一组」，取消勾选「合并这一组」。第二遍话恢复为四条，其他两组保持合并。
2. 这一组里有一条开始和结束时间相同。此时仍然能导出 TXT。要下载带时间码的字幕，请合并这组，或先修正零时长。
3. 重新勾选并点「查看 SRT」。前两句文字相同，时间不同。核对后可以另存为原格式的副本。

合并要求整句文字一致、时间连续、一个下划线从头走到尾。相邻高亮之间可以夹一条文字相同且没有下划线的停顿。单独高亮一个词、只有半段高亮、带说话人标签或自定义位置，都保留原样。合并后去掉本组的移动下划线，连续编号的 SRT 重新编号。未匹配的字幕在带时间码的副本里保留样式。编辑过的字幕请逐组复核。

## 还留着 Whisper JSON

有原始结果时，可以直接关闭高亮重新导出。在已安装 `openai-whisper` 的环境中，从仓库根目录运行下面的代码。它会新建 `whisper-comparison` 目录，已经存在同名目录时停止。代码中的两个 WAV 文件名只用于命名导出文件。复现导出无需录音、模型或密钥。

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

在 Windows 上用 `openai-whisper` 20250625 导出后，把 `moving.srt` 和 `moving.vtt` 分别合并，再和 `plain.srt`、`plain.vtt` 对照。默认设置、每行最多四个词、最多两行且每行宽度为 12，共六份输出逐字节一致。

第三句前仍有 20 毫秒的间隔。[时间轴检查器](https://jsksjosk199-lang.github.io/caption-pace/zh/)会提醒复核。是否调整应对照原声和画面判断。这段合成语音用于复现导出差异，无法由此推断其他录音的识别准确率。

[浏览器源码](../../site/whisper-highlights.js) · [测试用例](../../tests/test_whisper_highlights.mjs)。在 Node 22 及以上版本运行 `node --test tests/test_whisper_highlights.mjs`。用 `python site/build-offline.py --output dist --with-highlights` 构建中英文离线页。原有的滚动字幕工具和 Python `clean` 命令仍按各自的规则运行。
