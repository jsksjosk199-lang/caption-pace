# Check captions before committing

Add Caption Pace to a repository that stores SRT or WebVTT subtitles and uses [pre-commit](https://pre-commit.com/). Use this as `.pre-commit-config.yaml`, or append the repository entry to an existing `repos` list.

```yaml
repos:
  - repo: https://github.com/jsksjosk199-lang/caption-pace
    rev: v0.8.0
    hooks:
      - id: caption-pace
```

Run `pre-commit install` from the repository root. The hook checks staged `.srt` and `.vtt` files, including uppercase extensions. It prints timing and readability findings and stops the commit when a caption needs review. Correct the caption, stage it again and retry. Use `pre-commit run caption-pace --all-files` to check existing files.

For a project that delivers in Simplified Chinese, set the profile with `args`. Keep `--` last so a filename that starts with a dash is recognized as a path.

```yaml
      - id: caption-pace
        args: [--profile, zh-hans, --]
```

To restrict the check to `captions/`, use `files: '(?i)^captions/.*\.(srt|vtt)$'`. The profile and the four thresholds are the same as the [CLI](../README.md#checks-and-defaults).

For a repository with older GB18030 or GBK SRT files, use `args: [--srt-encoding, gb18030, --]`. For Big5, use `big5` instead. Valid UTF-8 files in the same commit still use UTF-8.

The hook installs the Python CLI in its own pre-commit environment. The first run fetches and installs the pinned version. The checks run locally and read the files without rewriting them.
