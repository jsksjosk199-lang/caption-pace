"""Build single-file offline checkers from the two public site entry points."""

import argparse
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import re
from urllib.parse import urljoin


SITE = Path(__file__).resolve().parent
PUBLIC_SITE = "https://jsksjosk199-lang.github.io/caption-pace/"
OUTPUTS = {
    "en": ("index.html", "caption-pace-offline.en.html", " (Offline)"),
    "zh-CN": ("zh/index.html", "caption-pace-offline.zh-CN.html", "（离线版）"),
}
IDENTIFIER = r"[A-Za-z_$][\w$]*"
IMPORT = re.compile(r'^import\s+\{\s*(.*?)\s*\}\s+from\s+"\./([\w.-]+\.js)";$')
IMPORT_NAME = re.compile(rf"({IDENTIFIER})(?:\s+as\s+({IDENTIFIER}))?")
EXPORT = re.compile(rf"^export ((?:const|function) ({IDENTIFIER})\b)")
INLINE_SCRIPT_MARKUP = re.compile(r"</?script(?=[\s/>])|<!--", re.IGNORECASE)


def bundle_script(entry="app.js"):
    # Site modules deliberately use local named imports and named declarations.
    # Reject unsupported syntax instead of emitting a file that silently needs a server.
    modules = {}
    active = set()
    parts = []

    def visit(filename):
        if filename in active:
            raise ValueError(f"Circular site import: {filename}")
        if filename in modules:
            return modules[filename]
        active.add(filename)
        source = (SITE / filename).read_text(encoding="utf-8")
        if filename == "report-template.js":
            # The generated template holds markup in JSON strings. Keep literal
            # tag delimiters out of the surrounding inline script's HTML parser.
            source = source.replace("<", r"\x3c")
        if INLINE_SCRIPT_MARKUP.search(source) or re.search(r"\bimport\s*(?:\(|\.)", source):
            raise ValueError(f"Unsafe or unsupported inline source in {filename}")
        imports = []
        code = []
        exports = []
        for line in source.split("\n"):
            imported = IMPORT.fullmatch(line)
            exported = EXPORT.match(line)
            if imported:
                bindings, dependency = imported.groups()
                namespace, public = visit(dependency)
                names = []
                for specifier in bindings.split(","):
                    spec = IMPORT_NAME.fullmatch(specifier.strip())
                    if not spec or spec[1] not in public:
                        raise ValueError(f"Unsupported import in {filename}: {specifier}")
                    names.append(f"{spec[1]}: {spec[2]}" if spec[2] else spec[1])
                imports.append(f"const {{ {', '.join(names)} }} = {namespace};")
            elif exported:
                exports.append(exported[2])
                code.append(line.removeprefix("export "))
            elif re.match(r"^\s*(?:import|export)\b", line):
                raise ValueError(f"Unsupported module declaration in {filename}: {line}")
            else:
                code.append(line)
        namespace = f"siteModule{len(parts)}"
        parts.append("\n".join([
            f"// {filename}", f"const {namespace} = (() => {{", *imports, *code,
            f"return {{ {', '.join(exports)} }};", "})();",
        ]))
        active.remove(filename)
        modules[filename] = (namespace, exports)
        return modules[filename]

    visit(entry)
    return "\n" + "\n\n".join(parts) + "\n"


def replace_once(html, pattern, replacement):
    html, count = re.subn(pattern, replacement, html)
    if count != 1:
        raise ValueError(f"Expected exactly one matching site tag: {pattern}")
    return html


def csp_hash(text):
    return b64encode(sha256(text.encode("utf-8")).digest()).decode("ascii")


def offline_page(locale, script, style, notice):
    source, _, title_suffix = OUTPUTS[locale]
    html = (SITE / source).read_text(encoding="utf-8")
    other_locale = "zh-CN" if locale == "en" else "en"
    other_filename = OUTPUTS[other_locale][1]
    online = PUBLIC_SITE if locale == "en" else PUBLIC_SITE + "zh/"
    language_route = "zh/" if locale == "en" else "../"
    html = re.sub(r'^ +<link rel="(?:canonical|alternate|icon)"[^>]*>\n', "", html, flags=re.MULTILINE)
    html = re.sub(r'\s*<a\b(?=[^>]*\bid="offline-download")[^>]*>[^<]*</a>', "", html)

    def offline_href(match):
        href = match[1]
        if href == "./":
            return 'href="#workspace"'
        if href == language_route:
            return f'href="{other_filename}"'
        if href.startswith("#"):
            return match[0]
        return f'href="{urljoin(online, href)}"'

    html = re.sub(r'\bhref="([^"]*)"', offline_href, html)
    html = replace_once(html, r"</title>", lambda _: title_suffix + "</title>")
    policy = (f"default-src 'none'; script-src 'sha256-{csp_hash(script)}'; "
              f"style-src 'sha256-{csp_hash(style)}'; media-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'")
    html = replace_once(html, r'<meta http-equiv="Content-Security-Policy" content="[^"]*">',
                        lambda _: f'<meta http-equiv="Content-Security-Policy" content="{policy}">')
    html = replace_once(html, r'<link rel="stylesheet" href="[^"]*/styles\.css">',
                        lambda _: f"<style>{style}</style>")
    html = replace_once(html, r'<script type="module" src="(?:\.\./)?app\.js"></script>',
                        lambda _: f'<script type="module">{script}</script>')
    return f"{html.rstrip()}\n<!--\n{notice}\n-->\n"


def cleaner_pages(notice):
    """Inline the same modules as the web edition. Navigation links stay explicit."""
    script = bundle_script("cleaner-ui.js")
    style = "\n" + (SITE / "cleaner.css").read_text(encoding="utf-8").rstrip() + "\n"
    if re.search(r"</style(?=[\s/>])", style, re.IGNORECASE):
        raise ValueError("Cleaner CSS cannot be embedded safely")
    policy = (f"default-src 'none'; script-src 'sha256-{csp_hash(script)}'; "
              f"style-src 'sha256-{csp_hash(style)}'; connect-src 'none'; base-uri 'none'; form-action 'none'")
    pages = {}
    for locale, prefix in (("en", ""), ("zh-CN", "zh/")):
        route = prefix + "youtube-subtitle-cleaner/"
        html = (SITE / route / "index.html").read_text(encoding="utf-8")
        html = re.sub(r'^ +<link rel="icon"[^>]*>\n', "", html, flags=re.MULTILINE)
        html = replace_once(html, r'<meta http-equiv="Content-Security-Policy" content="[^"]*">',
                            lambda _: f'<meta http-equiv="Content-Security-Policy" content="{policy}">')
        html = replace_once(html, r'<link rel="stylesheet" href="[^"]*/cleaner\.css">',
                            lambda _: f"<style>{style}</style>")
        # Keep the canonical URL for Copy demo link. Resolve the visible navigation
        # links against the public site so the file also works on its own.
        html = re.sub(r'<a([^>]*?)href="(\.\./[^"]*)"',
                      lambda m: f'<a{m[1]}href="{urljoin(PUBLIC_SITE + route, m[2])}"', html)
        label = "（离线版）" if locale == "zh-CN" else " (Offline)"
        html = replace_once(html, r"</title>", lambda _: label + "</title>")
        # The checker module contains the report's own title and links. Only
        # rewrite the surrounding page before inserting that script verbatim.
        html = replace_once(html, r'<script type="module" src="[^"]*/cleaner-ui\.js"></script>',
                            lambda _: f'<script type="module">{script}</script>')
        pages[f"caption-pace-cleaner.{locale}.html"] = f"{html.rstrip()}\n<!--\n{notice}\n-->\n"
    return pages


def highlight_pages(notice):
    """Build the two self-contained Whisper pages from one bilingual template."""
    script = bundle_script("whisper-view.js")
    style = "\n" + (SITE / "whisper-view.css").read_text(encoding="utf-8").rstrip() + "\n"
    if re.search(r"</style(?=[\s/>])", style, re.IGNORECASE):
        raise ValueError("Highlight CSS cannot be embedded safely")
    policy = (f"default-src 'none'; script-src 'sha256-{csp_hash(script)}'; "
              f"style-src 'sha256-{csp_hash(style)}'; connect-src 'none'; base-uri 'none'; form-action 'none'")
    template = (SITE / "whisper-highlights" / "index.html").read_text(encoding="utf-8")
    pages = {}
    for locale, prefix in (("en", ""), ("zh-CN", "zh/")):
        filename = f"caption-pace-whisper.{locale}.html"
        canonical = PUBLIC_SITE + prefix + "whisper-highlights/"
        html = replace_once(template, r'<html lang="en">', lambda _: f'<html lang="{locale}">')
        if locale == "zh-CN":
            html = replace_once(html, r'<title>[^<]*</title>',
                                lambda _: '<title>Whisper 逐词高亮转普通字幕 · Caption Pace</title>')
            description = "把逐词高亮的 Whisper 字幕合成普通 SRT、WebVTT 或文稿。可逐组还原，保留说了两遍的话。无需上传字幕或音频。"
            html = replace_once(html, r'<meta name="description" content="[^"]*">',
                                lambda _: f'<meta name="description" content="{description}">')
        html = replace_once(html, r'<link rel="canonical" href="[^"]*">',
                            lambda _: f'<link rel="canonical" href="{canonical}">')
        html = replace_once(html, r'download="caption-pace-whisper\.en\.html"', lambda _: f'download="{filename}"')
        html = replace_once(html, r'<meta http-equiv="Content-Security-Policy" content="[^"]*">',
                            lambda _: f'<meta http-equiv="Content-Security-Policy" content="{policy}">')
        html = replace_once(html, r'<link rel="stylesheet" href="\.\./whisper-view\.css">',
                            lambda _: f"<style>{style}</style>")
        html = replace_once(html, r'<script type="module" src="\.\./whisper-view\.js"></script>',
                            lambda _: f'<script type="module">{script}</script>')
        pages[filename] = f"{html.rstrip()}\n<!--\n{notice}\n-->\n"
    return pages


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="folder for the English and Chinese HTML files")
    parser.add_argument("--with-cleaner", action="store_true", help="also build standalone subtitle cleaners")
    parser.add_argument("--with-highlights", action="store_true", help="also build standalone Whisper highlight tools")
    args = parser.parse_args()
    script = bundle_script()
    style = "\n" + (SITE / "styles.css").read_text(encoding="utf-8").rstrip() + "\n"
    notice = (SITE.parent / "LICENSE").read_text(encoding="utf-8").rstrip()
    if re.search(r"</style(?=[\s/>])", style, re.IGNORECASE) or any(marker in notice for marker in ("<!--", "-->", "--!>")):
        raise ValueError("Source CSS or license cannot be embedded safely")
    pages = {filename: offline_page(locale, script, style, notice)
             for locale, (_, filename, _) in OUTPUTS.items()}
    if args.with_cleaner:
        pages.update(cleaner_pages(notice))
    if args.with_highlights:
        pages.update(highlight_pages(notice))
    args.output.mkdir(parents=True, exist_ok=True)
    for filename, page in pages.items():
        (args.output / filename).write_text(page, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
