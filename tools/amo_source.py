"""Build a source-only AMO review archive and verify it in an empty workspace."""
import hashlib
import json
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
VERSION = json.loads((ROOT / "firefox/build.json").read_bytes())["version"]
NAME = f"SC283-v{VERSION}-Firefox"
PACKAGE = DIST / f"{NAME}-unsigned.xpi"
LIB = ROOT / "node_modules/dompurify"

REBUILD = """from pathlib import Path
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parent
for name in ("LICENSE", "dist/purify.js"):
    target = root / "node_modules/dompurify" / name
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / "third_party/dompurify" / name, target)
subprocess.run([sys.executable, "tools/vendor.py"], cwd=root, check=True)
subprocess.run([sys.executable, "tools/build.py", "--firefox-only"], cwd=root, check=True)
"""


def inputs():
    dep = json.loads((LIB / "package.json").read_bytes())["version"]
    if dep != json.loads((ROOT / "package.json").read_bytes())["devDependencies"]["dompurify"]:
        raise ValueError("Run npm ci --ignore-scripts to install the pinned DOMPurify version")
    yield "README.md", f"""# SC283 {VERSION} for Firefox desktop

## Offline build

Extract the complete archive to an empty directory. In that directory run
`python3 rebuild.py` with Python 3.10 or later. The build uses the standard
library and bundled inputs. It needs no network, node, npm or credentials.
It was tested with Python {sys.version.split()[0]} on Windows.

Compare `dist/Firefox-v{VERSION}/` against the unpacked XPI, excluding the
Mozilla signatures in META-INF. The unsigned archive is
`dist/{PACKAGE.name}`. Compression may vary with zlib.
The original unsigned SHA-256 is `{hashlib.sha256(PACKAGE.read_bytes()).hexdigest()}`.

## Build inputs

SC283 contains the readable JS modules, HTML, styles, localizations, data and
images. tools/build.py adapts the manifest, adds the Firefox stylesheet link
and applies the firefox/ overlay including the replacement for folders.js.
firefox/build.json supplies the Firefox version and localized descriptions.
Both Home and New Tab point to the bundled newtab.html. Firefox controls
the homepage change and retains the user's session restore preferences.
No extension scripts are minified or obfuscated.

The third_party/dompurify directory contains the unminified dist/purify.js,
source and licenses from the published npm package dompurify {dep}
(https://www.npmjs.com/package/dompurify/v/{dep}). The build uses that
published JS file as its input. tools/vendor.py applies one change to
reject an invalid DOMParser result instead of using an innerHTML fallback.

## Testing

Open a new tab, select a language or skip the introduction, and add a
bookmark. With normal homepage startup, restart Firefox to see the same
page and bookmark. No login is required. The English summary in
PRIVACY.md describes network requests. Firefox handles search and downloads.
""".encode()
    yield "rebuild.py", REBUILD.encode()
    for name in ("tools/build.py", "tools/vendor.py", "PRIVACY.md"):
        yield name, (ROOT / name).read_bytes()
    for directory in ("SC283", "firefox"):
        for path in (ROOT / directory).rglob("*"):
            rel = path.relative_to(ROOT)
            if path.is_file() and "vendor" not in rel.parts and not any(part.startswith(".") for part in rel.parts):
                yield rel.as_posix(), path.read_bytes()
    for name in ("LICENSE", "LICENSE-MPL", "package.json", "dist/purify.js", "src/license_header"):
        yield "third_party/dompurify/" + name, (LIB / name).read_bytes()
    for path in (LIB / "src").glob("*.ts"):
        yield "third_party/dompurify/src/" + path.name, path.read_bytes()


def main():
    work = ROOT / ".work"
    work.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=work, prefix="review-") as tmp:
        base = Path(tmp)
        bundle = base / f"{NAME}-review-source.zip"
        with zipfile.ZipFile(bundle, "w") as z:
            for name, data in sorted(inputs()):
                entry = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                z.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=8)
        with zipfile.ZipFile(bundle) as z:
            z.extractall(base / "review")
        subprocess.run([sys.executable, "rebuild.py"], cwd=base / "review", check=True)
        if (base / "review/dist" / PACKAGE.name).read_bytes() != PACKAGE.read_bytes():
            raise RuntimeError("The review sources do not reproduce the exact unsigned candidate")
        bundle.replace(DIST / bundle.name)
        print("Verified byte-for-byte rebuild from", bundle.name)


if __name__ == "__main__":
    main()
