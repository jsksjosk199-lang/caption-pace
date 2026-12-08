"""Verify a report-only scan and the two expected action failures on a runner."""

import json
import os
from pathlib import Path


def main():
    assert os.environ["CAPTION_FILES"] == "2"
    assert os.environ["CAPTION_FINDINGS"] == "9"
    assert os.environ["CAPTION_AUDIT_STATUS"] == "1"
    assert os.environ["GATE_OUTCOME"] == "failure"
    assert os.environ["INVALID_OUTCOME"] == "failure"
    assert os.environ["ENCODING_OUTCOME"] == "success"
    report = Path(os.environ["CAPTION_REPORT"])
    assert report.resolve() == Path("caption-smoke-report.json").resolve()
    data = json.loads(report.read_text(encoding="utf-8"))
    assert data["schema_version"] == 1
    assert sum(item["cue_count"] for item in data["files"]) == 8
    assert sum(len(item["findings"]) for item in data["files"]) == 9
    assert not Path("caption-smoke-invalid.json").exists()
    gated = json.loads(Path("caption-smoke-gate.json").read_text(encoding="utf-8"))
    assert len(gated["files"][0]["findings"]) == 5
    legacy = json.loads(Path("caption-smoke-encoding.json").read_text(encoding="utf-8"))
    assert legacy["files"][0]["cues"][0]["text"] == "中文"
    print("Verified first-party composite action outputs, JSON report and gating.")


if __name__ == "__main__":
    main()
