"""Build reproducible unsigned local candidates from one source tree."""
from pathlib import Path
import argparse, json, zipfile, hashlib, os, sys
root=Path(__file__).resolve().parent.parent
os.chdir(root)
sys.stdout.reconfigure(encoding='utf8')
out=Path('dist')
parser=argparse.ArgumentParser(description=__doc__)
target=parser.add_mutually_exclusive_group()
target.add_argument('--chrome-only',action='store_true')
target.add_argument('--firefox-only',action='store_true')
args=parser.parse_args()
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
    overlay=overlay.copy()
    config=json.loads(overlay.pop('build.json'))
    page=manifest['chrome_url_overrides']['newtab']
    # A Firefox event page loads the same modules as the Chromium worker.
    # Only the directory picker is replaced by the downloads API.
    if src.keys() & overlay.keys() != {'folders.js'}:
        raise ValueError('Unexpected Firefox source override')
    if set(manifest['permissions']) != {'storage','alarms','favicon'}:
        raise ValueError('Review browser permissions before building for Firefox')
    manifest.pop('minimum_chrome_version')
    worker=manifest['background']['service_worker']
    manifest.update(version=config['version'],chrome_settings_overrides={'homepage':page},
        background={'scripts':[worker],'type':manifest['background']['type']},
        icons={'128':'sc283.svg'},permissions=['storage','alarms','downloads','search'],
        browser_specific_settings={'gecko':{'id':'sc283-newtab@sc283.local','strict_min_version':'142.0',
        'data_collection_permissions':{'required':['websiteContent']}}})
    firefox={**src,**overlay}
    for path in [worker,'sc283.svg','performance.css','downloads.js']:
        if path not in firefox:
            raise ValueError(f'Missing Firefox file: {path}')
    firefox['manifest.json']=(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode()
    for locale,description in config['descriptions'].items():
        path=f'_locales/{locale}/messages.json'
        messages=json.loads(src[path])
        messages['desc']['message']=description
        firefox[path]=(json.dumps(messages,ensure_ascii=False,indent=2)+'\n').encode()
    if firefox[page].count(b'</head>') != 1:
        raise ValueError(f'Cannot add Firefox stylesheet to {page}')
    firefox[page]=firefox[page].replace(b'</head>',b' <link rel="stylesheet" href="performance.css">\n</head>')
    return firefox

src=files('SC283')
manifest=json.loads(src['manifest.json'])
name='SC283-v'+manifest['version']
overlay=files('firefox')
if not args.chrome_only:
    firefox=firefox_files(src,overlay)
    ff_version=json.loads(firefox['manifest.json'])['version']
    ff=out/('Firefox-v'+ff_version)
    # Do not write a partial build over a directory containing unrelated files.
    if files(ff).keys()-firefox.keys():
        raise ValueError(f'Unexpected file in output folder: {ff}')
if not args.firefox_only:
    chrome={'SC283/'+key:v for key,v in src.items()}
    for doc in ['README.md','PRIVACY.md']:
        if Path(doc).exists():chrome[doc]=Path(doc).read_bytes()
    archive(name+'.zip',chrome)
if not args.chrome_only:
    for path,data in firefox.items():
        dest=ff/path
        dest.parent.mkdir(exist_ok=True,parents=True)
        dest.write_bytes(data)
    if files(ff)!=firefox:
        raise ValueError(f'Firefox output differs from package: {ff}')
    archive('SC283-v'+ff_version+'-Firefox-unsigned.xpi',firefox)
if args.firefox_only:
    sys.exit(0)
source={**{'SC283/'+k:v for k,v in src.items()},**{'firefox/'+k:v for k,v in overlay.items()}}
for folder in ['tests','tools']:
    source.update({folder+'/'+k:v for k,v in files(folder).items() if '__pycache__' not in k})
for p in ['README.md','package.json','package-lock.json','REVIEW.md','PRIVACY.md']:
    if Path(p).exists():source[p]=Path(p).read_bytes()
archive(name+'-source.zip',source)
