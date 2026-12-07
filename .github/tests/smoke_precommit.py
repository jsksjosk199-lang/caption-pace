"""Exercise Caption Pace as an installed Git hook in an isolated repository."""

import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


SOURCE = Path(__file__).resolve().parents[2]
HOOK = "caption-pace"
SRT = "1\n00:00:00,000 --> 00:00:01,900\nWait at the gate.\n\n2\n00:00:01,760 --> 00:00:03,900\nI can see the bus.\n"
VTT = "WEBVTT\n\n00:00.000 --> 00:01.900\n请在站台等我。\n\n00:01.760 --> 00:03.900\n我看到公交车了。\n"


def run(args, directory, environment, expected=0):
    completed = subprocess.run(args, cwd=directory, env=environment, text=True, encoding="utf-8", errors="replace",
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=180)
    if completed.returncode != expected:
        raise RuntimeError(f"{args!r} returned {completed.returncode}, expected {expected}\n{completed.stdout}")
    return completed.stdout


def init_git(directory, environment):
    directory.mkdir()
    run(["git", "init", "--quiet"], directory, environment)
    for setting, value in [("user.name", "Caption Pace Test"), ("user.email", "test@example.invalid"),
                           ("commit.gpgsign", "false"), ("core.autocrlf", "false")]:
        run(["git", "config", "--local", setting, value], directory, environment)


def snapshot(directory, environment):
    init_git(directory, environment)
    tracked = run(["git", "ls-files", "-z"], SOURCE, environment).strip("\0").split("\0")
    for name in sorted({*tracked, ".pre-commit-hooks.yaml"}):
        path = Path(name)
        if path.is_absolute() or ".." in path.parts:
            raise RuntimeError(f"Unexpected path in Caption Pace source: {name}")
        source = SOURCE / path
        if not source.is_file():
            raise RuntimeError(f"Missing Caption Pace source file: {source}")
        target = directory / path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    run(["git", "add", "--all"], directory, environment)
    run(["git", "commit", "--quiet", "-m", "Snapshot Caption Pace for integration test"], directory, environment)
    return directory.as_uri(), run(["git", "rev-parse", "HEAD"], directory, environment).strip()


def configuration(directory, repository, revision, hook_args=None):
    hook = {"id": HOOK}
    if hook_args is not None:
        hook["args"] = hook_args
    data = {"repos": [{"repo": repository, "rev": revision, "hooks": [hook]}]}
    (directory / ".pre-commit-config.yaml").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def check(condition, message, output):
    if not condition:
        raise RuntimeError(f"{message}\n{output}")


def exercise(directory, repository, revision, environment):
    init_git(directory, environment)
    configuration(directory, repository, revision)
    pre_commit = [sys.executable, "-m", "pre_commit"]
    run([*pre_commit, "install"], directory, environment)

    (directory / "editor notes.txt").write_text("Notes are not subtitles.\n", encoding="utf-8")
    run(["git", "add", "--", ".pre-commit-config.yaml", "editor notes.txt"], directory, environment)
    output = run(["git", "commit", "-m", "Stage unrelated files"], directory, environment)
    check("Skipped" in output and "(no files to check)" in output, "Unrelated files did not skip Caption Pace", output)

    paths = {"editing notes.SRT": SRT, "--draft.vtt": VTT}
    for filename, subtitle in paths.items():
        (directory / filename).write_text(subtitle, encoding="utf-8", newline="\n")
    run(["git", "add", "--", *paths], directory, environment)
    before = run(["git", "rev-parse", "HEAD"], directory, environment)
    output = run(["git", "commit", "-m", "Attempt to commit overlaps"], directory, environment, expected=1)
    check("Failed" in output and "140 ms" in output and all(name in output for name in paths),
          "The commit did not fail with overlap findings for both subtitle tracks", output)
    check(run(["git", "rev-parse", "HEAD"], directory, environment) == before,
          "The failed hook unexpectedly created a commit", output)
    check(all((directory / name).read_bytes() == original.encode("utf-8") for name, original in paths.items()),
          "The audit hook modified a subtitle file", output)

    for filename, subtitle in paths.items():
        (directory / filename).write_text(subtitle.replace("00:00:01,760", "00:00:02,000")
                                         .replace("00:01.760", "00:02.000"), encoding="utf-8", newline="\n")
    run(["git", "add", "--", *paths], directory, environment)
    output = run(["git", "commit", "-m", "Commit corrected subtitle files"], directory, environment)
    check("Passed" in output and run(["git", "rev-parse", "HEAD"], directory, environment) != before,
          "The corrected subtitle commit did not pass", output)

    configuration(directory, repository, revision, ["--min-duration-ms", "2250", "--"])
    output = run([*pre_commit, "run", HOOK, "--all-files"], directory, environment, expected=1)
    check("Failed" in output and "short-duration" in output and all(name in output for name in paths),
          "A custom threshold did not reach the CLI for both files", output)
    print("Verified an installed Git pre-commit hook: unrelated files skip, SRT and VTT overlaps block, "
          "corrected captions commit, and custom thresholds pass through.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", help="Published hook repository URL. Defaults to a temporary snapshot of the local tree.")
    parser.add_argument("--rev", help="Version or commit for --repo.")
    args = parser.parse_args()
    if bool(args.repo) != bool(args.rev):
        parser.error("--repo and --rev must be supplied together")
    if importlib.util.find_spec("pre_commit") is None:
        parser.error("run with the Python interpreter that has pre-commit installed")

    with tempfile.TemporaryDirectory(prefix="caption-pace-hook-") as temporary:
        root = Path(temporary).resolve()
        empty_config = root / "empty-git-config"
        empty_config.touch()
        ignored = {"GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT",
                   "GIT_CONFIG_SYSTEM", "GIT_CONFIG", "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_TEMPLATE_DIR",
                   "GH_TOKEN", "GITHUB_TOKEN"}
        environment = {key: value for key, value in os.environ.items() if key not in ignored}
        environment.update(PRE_COMMIT_HOME=str(root / "cache"), PYTHONUTF8="1", PYTHONIOENCODING="utf-8",
                           GIT_CONFIG_GLOBAL=str(empty_config), GIT_CONFIG_NOSYSTEM="1", GIT_TERMINAL_PROMPT="0",
                           PIP_NO_INPUT="1", PIP_DISABLE_PIP_VERSION_CHECK="1")
        repository, revision = (args.repo, args.rev) if args.repo else snapshot(root / "provider", environment)
        exercise(root / "consumer", repository, revision, environment)


if __name__ == "__main__":
    main()
