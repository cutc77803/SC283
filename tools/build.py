"""Build reproducible unsigned local candidates from one source tree."""
from pathlib import Path
import json, zipfile, hashlib, os, sys
root=Path(__file__).resolve().parent.parent
os.chdir(root)
sys.stdout.reconfigure(encoding='utf8')
out=Path('dist')
chrome_only='--chrome-only' in sys.argv[1:]
out.mkdir(exist_ok=True,parents=True)
def files(path):
    return {p.relative_to(path).as_posix(): p.read_bytes() for p in Path(path).rglob('*') if p.is_file() and not p.name.startswith('.')}
def archive(name,items):
    with zipfile.ZipFile(out/name,'w') as z:
        for path,data in sorted(items.items()):
            item=zipfile.ZipInfo(path,(2026,1,1,0,0,0))
            item.create_system=3
            item.external_attr=0o100644<<16
            z.writestr(item,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=8)
    with zipfile.ZipFile(out/name) as z:
        if z.testzip() is not None:
            raise ValueError(f'Corrupt build: {name}')
    print(name,hashlib.sha256((out/name).read_bytes()).hexdigest())

def firefox_files(src,overlay):
    manifest=json.loads(src['manifest.json'])
    # A Firefox event page loads the same modules as the Chromium worker.
    # Only the directory picker is replaced by the downloads API.
    if src.keys() & overlay.keys() != {'folders.js'}:
        raise ValueError('Unexpected Firefox source override')
    if set(manifest['permissions']) != {'storage','alarms','favicon'}:
        raise ValueError('Review browser permissions before building for Firefox')
    manifest.pop('minimum_chrome_version')
    worker=manifest['background']['service_worker']
    manifest.update(background={'scripts':[worker],'type':manifest['background']['type']},
        icons={'128':'sc283.svg'},permissions=['storage','alarms','downloads','search'],
        browser_specific_settings={'gecko':{'id':'sc283-newtab@sc283.local','strict_min_version':'142.0',
        'data_collection_permissions':{'required':['websiteContent']}}})
    firefox={**src,**overlay}
    for path in [worker,'sc283.svg','performance.css','downloads.js']:
        if path not in firefox:
            raise ValueError(f'Missing Firefox file: {path}')
    firefox['manifest.json']=(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode()
    page=manifest['chrome_url_overrides']['newtab']
    if firefox[page].count(b'</head>') != 1:
        raise ValueError(f'Cannot add Firefox stylesheet to {page}')
    firefox[page]=firefox[page].replace(b'</head>',b' <link rel="stylesheet" href="performance.css">\n</head>')
    return firefox

src=files('SC283')
manifest=json.loads(src['manifest.json'])
name='SC283-v'+manifest['version']
overlay=files('firefox')
if not chrome_only:
    ff=out/('Firefox-v'+manifest['version'])
    firefox=firefox_files(src,overlay)
    # Do not write a partial build over a directory containing unrelated files.
    if files(ff).keys()-firefox.keys():
        raise ValueError(f'Unexpected file in output folder: {ff}')
chrome={'SC283/'+key:v for key,v in src.items()}
for doc in ['README.md','PRIVACY.md']:
    if Path(doc).exists():chrome[doc]=Path(doc).read_bytes()
archive(name+'.zip',chrome)
if not chrome_only:
    for path,data in firefox.items():
        dest=ff/path
        dest.parent.mkdir(exist_ok=True,parents=True)
        dest.write_bytes(data)
    if files(ff)!=firefox:
        raise ValueError(f'Firefox output differs from package: {ff}')
    archive(name+'-Firefox-unsigned.xpi',firefox)
source={**{'SC283/'+k:v for k,v in src.items()},**{'firefox/'+k:v for k,v in overlay.items()}}
for folder in ['tests','tools']:
    source.update({folder+'/'+k:v for k,v in files(folder).items() if '__pycache__' not in k})
for p in ['README.md','package.json','package-lock.json','REVIEW.md','PRIVACY.md']:
    if Path(p).exists():source[p]=Path(p).read_bytes()
archive(name+'-source.zip',source)
