"""Run the repository's subtitle auditor without installing it."""

from dataclasses import asdict
from fnmatch import fnmatchcase
import json
import os
from pathlib import Path
import stat
import sys
from tempfile import NamedTemporaryFile

# GitHub's isolated Python bootstrap starts outside the checkout. Import
# the action's own package, even when its caller is a different repository.
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from caption_pace.audit import analyze
from caption_pace.cli import PROFILES, SRT_ENCODINGS, _read

SUBTITLE_FORMATS = {".srt", ".vtt"}
GLOB_MARKERS = "*?["
REPARSE_POINT = getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0)
WINDOWS_DEVICES = {"CON", "AUX", "NUL", "PRN", "CONIN$", "CONOUT$"} | {
    prefix + number for prefix in ("COM", "LPT") for number in "123456789¹²³"
}


def path_parts(value, *, allow_glob=False):
    if not value or "\\" in value or any(ord(char) < 32 or ord(char) == 127 for char in value):
        raise ValueError("Use a repository-relative path with forward slashes.")
    parts = value.split("/")
    for part in parts:
        stem = part.split(".", 1)[0].rstrip().upper()
        if (part in {"", ".", ".."} or part.casefold() == ".git" or part.endswith((".", " "))
                or any(char in '<>:"|' for char in part) or stem in WINDOWS_DEVICES):
            raise ValueError("Use a repository-relative path without parent or Git metadata components.")
        if not allow_glob and any(char in part for char in GLOB_MARKERS):
            raise ValueError("Use a literal path for the JSON report.")
        if "**" in part and part != "**":
            raise ValueError("Use ** as a whole path component for recursive matching.")
    return parts


def file_info(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return None
    if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & REPARSE_POINT:
        raise ValueError("Symbolic links and redirected paths are not accepted.")
    return info


def checked_path(root, parts):
    path = root
    for index, part in enumerate(parts, start=1):
        path = path / part
        info = file_info(path)
        if info is None:
            return root.joinpath(*parts), None
        if index < len(parts) and not stat.S_ISDIR(info.st_mode):
            raise ValueError("A path component is not a directory.")
    return path, info


def matches(root, parts):
    if not any(char in part for part in parts for char in "*?"):
        literal, info = checked_path(root, parts)
        if info is not None and stat.S_ISREG(info.st_mode):
            return [literal] if literal.suffix.lower() in SUBTITLE_FORMATS else []
    if not any(char in part for part in parts for char in GLOB_MARKERS):
        return []
    if parts[-1] == "**":
        parts = [*parts, "*"]

    queue = [(root, 0)]
    visited = set()
    files = set()
    while queue:
        directory, index = queue.pop()
        node = (directory, index)
        if node in visited:
            continue
        visited.add(node)
        pattern = parts[index]
        recursive = pattern == "**"
        terminal = index == len(parts) - 1
        if recursive:
            queue.append((directory, index + 1))
        candidates = (directory.iterdir() if recursive or any(char in pattern for char in GLOB_MARKERS)
                      else (directory / pattern,))
        for entry in candidates:
            if entry.name.casefold() == ".git" or not (recursive or fnmatchcase(entry.name, pattern)):
                continue
            try:
                info = file_info(entry)
            except ValueError:
                # Skip a globbed link without listing its destination directory.
                continue
            if info is None:
                continue
            if not terminal and stat.S_ISDIR(info.st_mode):
                queue.append((entry, index if recursive else index + 1))
            elif terminal and stat.S_ISREG(info.st_mode) and entry.suffix.lower() in SUBTITLE_FORMATS:
                files.add(entry)
    return sorted(files, key=lambda path: path.relative_to(root).as_posix())


def report_destination(root, output):
    parts = path_parts(output)
    if not parts[-1].lower().endswith(".json"):
        raise ValueError("The output path must end in .json.")
    path, info = checked_path(root, parts)
    if info is not None and not stat.S_ISREG(info.st_mode):
        raise ValueError("The output must be a regular JSON file.")
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def write_report(root, files, path, limits, srt_encoding):
    scratch = None
    findings = 0
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent, delete=False) as out:
            scratch = Path(out.name)
            out.write('{"schema_version": 1, "limits": ')
            json.dump(asdict(limits), out, ensure_ascii=False, allow_nan=False)
            out.write(', "files": [\n')
            for index, file in enumerate(files):
                relative = file.relative_to(root).as_posix()
                item = analyze(_read(file, srt_encoding), file.suffix.lower()[1:], relative, limits)
                findings += len(item["findings"])
                if index:
                    out.write(",\n")
                json.dump(item, out, ensure_ascii=False, allow_nan=False, indent=2)
            out.write("\n]}\n")
        os.replace(scratch, path)
        return findings
    finally:
        if scratch is not None:
            scratch.unlink(missing_ok=True)


def write_outputs(**values):
    commit = os.environ.get("GITHUB_OUTPUT")
    if commit:
        with Path(commit).open("a", encoding="utf-8", newline="\n") as out:
            for key, value in values.items():
                out.write(f"{key.replace('_', '-')}={value}\n")


def main():
    try:
        output = os.environ.get("CAPTION_PACE_OUTPUT", "caption-pace-report.json")
        gate = os.environ.get("CAPTION_PACE_FAIL", "true").strip().casefold()
        if gate not in {"true", "false"}:
            raise ValueError("fail-on-findings must be true or false.")
        profile = os.environ.get("CAPTION_PACE_PROFILE", "general").strip().casefold()
        if profile not in PROFILES:
            raise ValueError("profile must be general, en-us, or zh-hans.")
        srt_encoding = os.environ.get("CAPTION_PACE_SRT_ENCODING", "utf-8").strip().casefold()
        if srt_encoding not in SRT_ENCODINGS:
            raise ValueError("srt-encoding must be utf-8, gb18030, or big5.")
        root = Path(os.environ["GITHUB_WORKSPACE"]).resolve(strict=True)
        if not root.is_dir():
            raise ValueError("The workspace must be a directory.")
        files = matches(root, path_parts(os.environ.get("CAPTION_PACE_PATH", ""), allow_glob=True))
        if not files:
            raise ValueError("No regular .srt or .vtt files matched path.")
        destination = report_destination(root, output)
        count = write_report(root, files, destination, PROFILES[profile], srt_encoding)
        result = int(count > 0)
        write_outputs(report=destination.relative_to(root).as_posix(), files=len(files), findings=count, exit_code=result)
        print(f"Caption Pace: checked {len(files)} file(s), found {count} issue(s).")
        return result if gate == "true" else 0
    except (KeyError, OSError, ValueError) as error:
        # repr() escapes line breaks from filenames before GitHub sees logs.
        print(f"Caption Pace: {str(error)!r}", file=sys.stderr)
        try:
            write_outputs(exit_code=2)
        except OSError:
            pass
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
