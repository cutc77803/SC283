"""Prepare the reviewed, locally loaded HTML sanitizer. Use npm ci --ignore-scripts first."""
from pathlib import Path
import shutil
base=Path(__file__).resolve().parent.parent
source=base/'node_modules/dompurify'
target=base/'SC283/vendor'
target.mkdir(exist_ok=True)
original=(source/'dist/purify.js').read_text('utf8')
# SC283 only uses HTML DOMParser. Fail closed instead of reparsing the same
# untrusted string through an innerHTML fallback for unsupported parsers.
start=original.index('if (!doc || !doc.documentElement) {',original.index('const _initDocument ='))
end=original.index('const body = doc.body || doc.documentElement;',start)
assert 'doc.documentElement.innerHTML = dirtyPayload' in original[start:end]
patched=original[:start]+"""// SC283 modification: fail closed when DOMParser is unavailable.
            if (!doc || !doc.documentElement) throw new Error('Cannot parse template');
            """+original[end:]
(target/'purify.js').write_bytes(patched.encode())
shutil.copyfile(source/'LICENSE',target/'LICENSE.txt')
