"""Update the browser copy of the CLI's standalone report shell."""

import json
from pathlib import Path


def main():
    directory = Path(__file__).resolve().parent
    template = directory.parent / "caption_pace" / "report.html"
    lines = template.read_text(encoding="utf-8").splitlines(keepends=True)
    generated = (
        "// Generated from caption_pace/report.html by site/build-report-template.py.\n"
        "export const REPORT_TEMPLATE = [\n"
        + "".join(f"  {json.dumps(line, ensure_ascii=False)},\n" for line in lines)
        + '].join("");\n'
    )
    (directory / "report-template.js").write_text(generated, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
