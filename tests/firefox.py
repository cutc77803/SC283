"""Isolated Firefox. --home tests Home, --signed also tests startup, --upgrade starts with signed 2.8.3."""
import json, re, os, socket, subprocess, time, tempfile, base64, sys, uuid
from pathlib import Path
sys.stdout.reconfigure(encoding='utf8')
root=Path(__file__).resolve().parent.parent
work=root/'.work'
work.mkdir(exist_ok=True)
binary=os.environ.get('FIREFOX_BIN',r'C:\Program Files\Mozilla Firefox\firefox.exe')
extension_id='sc283-newtab@sc283.local'
uid=str(uuid.uuid4())
version=json.loads((root/'firefox/build.json').read_text('utf8'))['version']
signed='--signed' in sys.argv[1:]
upgrade='--upgrade' in sys.argv[1:]
previous=root/'dist'/'SC283-v2.8.3-Firefox-signed.xpi'
if upgrade and not previous.is_file():
    raise SystemExit(f'Missing {previous.name}. Download the previous release before testing upgrades.')
unsigned=root/'dist'/('SC283-v'+version+'-Firefox-unsigned.xpi')
xpi=unsigned.with_name(unsigned.name.replace('-unsigned.xpi','-signed.xpi')) if signed else unsigned
if signed:
    from signed_package import check_payload
    if not xpi.is_file():
        raise SystemExit(f'Missing {xpi.name}. Obtain the signed XPI from Mozilla first.')
    check_payload(unsigned,xpi)
if not xpi.is_file():
    raise SystemExit(f'Missing {xpi.name}. Run npm run build before testing Firefox.')
with socket.socket() as tmp:
    tmp.bind(('127.0.0.1',0))
    port=tmp.getsockname()[1]
temporary=tempfile.TemporaryDirectory(dir=work,prefix='test-ff-',ignore_cleanup_errors=True)
profile=Path(temporary.name)
prefs={'marionette.port':port,'extensions.webextensions.uuids':json.dumps({extension_id:uid}),
    'browser.shell.checkDefaultBrowser':False,'browser.startup.homepage_override.mstone':'ignore',
    'browser.newtabpage.activity-stream.feeds.telemetry':False,
    'datareporting.policy.dataSubmissionEnabled':False,
    'network.proxy.type':1,'network.proxy.http':'127.0.0.1','network.proxy.http_port':1,
    'network.proxy.ssl':'127.0.0.1','network.proxy.ssl_port':1,
    'intl.locale.requested':'zh-CN','browser.download.folderList':2,'browser.download.dir':str(profile)}
live=os.environ.get('SC283_FF_LIVE')=='1'
inspect_schedule=os.environ.get('SC283_CAL_LIVE')=='1'
cover=os.environ.get('SC283_TEST_COVER')=='1'
if not signed:
    if inspect_schedule:prefs['network.proxy.no_proxies_on']='fes.priconne-redive.jp,fes2027.g.kuroco.app,ch.nicovideo.jp'
    elif live:prefs['network.proxy.no_proxies_on']='api.fxtwitter.com,search.yahoo.co.jp'
    elif cover:prefs['network.proxy.no_proxies_on']='pbs.twimg.com'
(profile/'user.js').write_text(''.join('user_pref('+json.dumps(k)+', '+json.dumps(v)+');\n' for k,v in prefs.items()),'utf8')
log=(work/('firefox-signed.log' if signed else 'firefox-live.log' if live else 'firefox-ui.log')).open('wb')
# Marionette requires explicit permission to navigate to moz-extension: pages.
proc=None
def launch(*,normal_startup=False):
    global proc, sock, f, serial
    command=[binary,'-no-remote','-profile',str(profile),'-headless','--allow-system-access','-marionette']
    if not normal_startup:command.append('about:blank')
    proc=subprocess.Popen(command,env=dict(os.environ,MOZ_REMOTE_ALLOW_SYSTEM_ACCESS="1"),stdout=log,stderr=log)
    for _ in range(80):
        try:
            sock=socket.create_connection(('127.0.0.1',port),timeout=1)
            break
        except OSError:
            if proc.poll()!=None:raise RuntimeError('Firefox exited')
            time.sleep(.2)
    else: raise RuntimeError('Marionette unavailable')
    sock.settimeout(20)
    f=sock.makefile('rb')
    read()
    serial=0
    print('Firefox',call('WebDriver:NewSession',capabilities={'alwaysMatch':{}})['capabilities']['browserVersion'])

def read():
    head=bytearray()
    while True:
        b=f.read(1)
        if b==b':':break
        if not b:raise EOFError
        head.extend(b)
    return json.loads(f.read(int(head)))

def quit_browser():
    call('Marionette:Quit',flags=['eForceQuit'])
    proc.wait(timeout=15)
    f.close()
    sock.close()

try:
    def call(command,**args):
        global serial
        serial+=1
        payload=json.dumps([0,serial,command,args]).encode()
        sock.sendall(str(len(payload)).encode()+b':'+payload)
        while True:
            msg=read()
            if msg[:2]==[1,serial]:break
        if msg[2]:raise RuntimeError(msg[2])
        return msg[3]
    def script(src,*args):
        return call('WebDriver:ExecuteScript',script=src,args=args,newSandbox=True)['value']
    def promise(expr,*args):
        code='const done=arguments[arguments.length-1];Promise.resolve('+expr+').then(v=>done(v??true),e=>done({error:String(e)}))'
        result=call('WebDriver:ExecuteAsyncScript',script=code,args=args,newSandbox=True)['value']
        if isinstance(result,dict) and 'error' in result:raise RuntimeError(result)
        return result
    def wait(expr,seconds=6):
        end=time.monotonic()+seconds
        while time.monotonic()<end:
            if script('return !!('+expr+')'):return
            time.sleep(.1)
        print(script('return [location.href,document.title,document.body.innerText.slice(0,550)]'))
        raise AssertionError(expr)
    def click(sel):
        wait('document.querySelector('+json.dumps(sel)+')')
        script('document.querySelector(arguments[0]).click()',sel)
    def fill(sel,value):
        wait('document.querySelector('+json.dumps(sel)+')')
        script('''
            const field=document.querySelector(arguments[0])
            field.value=arguments[1]
            for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
        ''',sel,value)
    def input_file(field,data):
        script('''
            const input=document.getElementById(arguments[0]), files=new DataTransfer()
            files.items.add(new File([JSON.stringify(arguments[1])],'calendar.json',{type:'application/json'}))
            input.files=files.files
            setTimeout(()=>input.dispatchEvent(new Event('change',{bubbles:true})),0)
        ''',field,data)
    def accept_import():
        # File parsing and the native confirmation dialog are asynchronous.
        for _ in range(60):
            try:
                call('WebDriver:AcceptAlert')
                return
            except RuntimeError as err:
                if err.args[0].get('error')!='no such alert':raise
            time.sleep(.1)
        raise AssertionError('Missing portable backup confirmation')
    def shot(name):
        data=call('WebDriver:TakeScreenshot',full=False)['value']
        (work/(name+'.png')).write_bytes(base64.b64decode(data))
    def browser_command(code):
        # Test browser UI only in the disposable profile created above.
        call('Marionette:SetContext',value='chrome')
        try:
            return script(code)
        finally:
            call('Marionette:SetContext',value='content')
    launch()
    installed=call('Addon:Install',path=str(previous if upgrade else xpi),temporary=not (signed or upgrade))['value']
    assert installed==extension_id,installed
    print('Permanent install' if signed or upgrade else 'Temporary install',installed,'2.8.3' if upgrade else version)
    call('WebDriver:SetWindowRect',width=1350,height=940)
    base='moz-extension://'+uid+'/newtab.html'
    def open_extension(fragment=''):
        call('WebDriver:Navigate',url=base+fragment)
    open_extension()
    wait('document.querySelector("#introLang")')
    click('#skip')
    wait('!document.querySelector("#modal").open')
    assert script('return typeof browser')=='object'
    assert script('return browser.runtime.getManifest().version')==('2.8.3' if upgrade else version)
    if signed or upgrade or '--home' in sys.argv[1:]:
        def open_new_tab():
            before=set(call('WebDriver:GetWindowHandles'))
            promise('browser.tabs.create({}).then(tab=>tab.id)')
            for _ in range(50):
                opened=set(call('WebDriver:GetWindowHandles'))-before
                if opened:break
                time.sleep(.1)
            new_tab,=opened
            call('WebDriver:SwitchToWindow',handle=new_tab)
            wait('document.querySelector("#mix")',12)
            assert script('return location.href')==base
            return new_tab

        click('#addPin')
        fill('#pinForm [name=url]','https://example.org/restart')
        fill('#pinForm [name=pinTitle]','Restart check')
        click('#pinForm .primary')
        pin="""document.querySelector('#links a[href="https://example.org/restart"] b')?.textContent==="Restart check" """
        wait(pin)
        if upgrade:
            call('WebDriver:Navigate',url='about:blank')
            updated=call('Addon:Install',path=str(xpi),temporary=not signed)['value']
            assert updated==extension_id,updated
            print('Updated in place to',version)
            open_extension()
            wait(pin,12)
            assert script('return browser.runtime.getManifest().version')==version
            assert not script('return document.querySelector("#modal").open')
            print('PASS: saved bookmark and onboarding survived upgrade')
        home="return Services.prefs.getStringPref('browser.startup.homepage')"
        assert browser_command(home)==base
        if not signed:
            call('WebDriver:Navigate',url='about:blank')
            browser_command('window.BrowserCommands.home()')
            wait(pin,12)
            assert script('return location.href')==base
            print('PASS: Home opened SC283 without editing Firefox settings')
            original,=call('WebDriver:GetWindowHandles')
            browser_command('window.OpenBrowserWindow()')
            for _ in range(100):
                windows=set(call('WebDriver:GetWindowHandles'))-{original}
                if windows:break
                time.sleep(.1)
            window,=windows
            call('WebDriver:SwitchToWindow',handle=window)
            wait(pin,12)
            assert script('return location.href')==base
            print('PASS: a new Firefox window opened SC283')
            open_new_tab()
            wait(pin)
            print('PASS: new tabs still open SC283')
            sys.exit(0)
        original,=call('WebDriver:GetWindowHandles')
        sc283_tab=open_new_tab()
        wait(pin)
        call('WebDriver:SwitchToWindow',handle=original)
        call('WebDriver:CloseWindow')
        call('WebDriver:SwitchToWindow',handle=sc283_tab)

        # Close on a different page so session restore cannot mask a broken homepage.
        call('WebDriver:Navigate',url='about:blank')
        quit_browser()
        records=json.loads((profile/'extensions.json').read_bytes())['addons']
        entry,=[e for e in records if e['id']==extension_id]
        print('On disk', {k:entry.get(k) for k in ['version','signedState','active','location']})
        assert entry['version']==version and entry['signedState']>=2
        assert entry['active'] and entry['location']=='app-profile' and not entry['appDisabled']
        # From now on Firefox uses its own persisted extension UUID and registration.
        prefs.pop('extensions.webextensions.uuids')
        (profile/'user.js').write_text(''.join('user_pref('+json.dumps(k)+', '+json.dumps(v)+');\n' for k,v in prefs.items()),'utf8')
        # No command-line URL and no WebDriver navigation on this launch.
        launch(normal_startup=True)
        assert len(call('WebDriver:GetWindowHandles'))==1
        wait('document.querySelector("#mix")',12)
        assert script('return location.href')==base
        wait(pin,12)
        print('PASS: first tab is SC283 after restart without editing homepage settings')
        open_new_tab()
        assert script('return browser.runtime.id')==extension_id
        assert script('return browser.runtime.getManifest().version')==version
        wait(pin)
        print('PASS: Firefox restart without reinstall, new tab override and stored bookmark')
        sys.exit(0)
    personFile=(root/'SC283/cast.js').read_text('utf8')
    roster=[{'id':'283','handle':'shinyc_official'}]+[{'id':k,'handle':h} for k,h in re.findall(r'"id": "(\w+)".*?"handle": "(\w+)"',personFile)]
    assert len(roster)==29
    if inspect_schedule:
        sock.settimeout(95)
        call('WebDriver:SetTimeouts',script=90000)
        code=(root/'tests/check-live-schedule.js').read_text('utf8').replace('export async function','async function')
        print('Firefox',promise('('+code+')()'))
        call('Addon:Uninstall',id=extension_id)
        sys.exit(0)
    if live:
        sock.settimeout(925)
        call('WebDriver:SetTimeouts',script=900000)
        code=(root/'tests/live-firefox.js').read_text('utf8')
        paging=(root/'tests/live-paging.js').read_text('utf8').replace('export async function','async function')
        code=code.replace('  const read=',paging+'\n  const read=')
        result=promise('('+code+')(arguments[0],arguments[1])',roster,os.environ.get('SC283_PAGING')=='1')
        if result.get('stats'):
            print('Firefox real pagination',result['stats'])
            (work/'firefox-paging.json').write_text(json.dumps(result['stats']),'utf8')
        for key,file in [('cold','cold-firefox'),('final','live-firefox')]:
            (work/(file+'.json')).write_text(json.dumps(result[key]),'utf8')
            print(key,'accounts with posts',sum(bool(p['posts']) for p in result[key]),'profiles',sum(p['profile']=='ok' for p in result[key]))
        print('New tabs',result['newTabs'])
        assert result['newTabs']==0 and len(result['final'])==29
        call('Addon:Uninstall',id=extension_id)
        sys.exit(0)
    if cover:
        data=json.loads((work/'public-replay.json').read_text('utf8'))
        card=next(t for t in data['feeds']['KazanoHiori'] if t.get('repostBy') and t['id']=='2135540902147789029')
        assert card['media']==['https://pbs.twimg.com/media/HZq2MBha4AANNxP.jpg?name=orig']
        assert promise('browser.storage.local.set({autoFeed:false,feeds:{KazanoHiori:[arguments[0]]}})',card)
        time.sleep(.4)
        click('[data-profile=KazanoHiori]')
        click('[data-filter=repost]')
        def loaded(selector):
            for _ in range(80):
                size=script('const img=document.querySelector(arguments[0]);return img&&[img.naturalWidth,img.naturalHeight]',selector)
                if size and size[0]>0:return size
                time.sleep(.2)
            raise AssertionError('Could not load '+selector)
        print('Firefox card image',loaded('.post [data-photo] img'))
        shot('firefox-album-online')
        click('.post [data-photo]')
        size=loaded('.viewer img')
        assert size==[1200,1200],size
        print('Firefox preview',size)
        shot('firefox-viewer')
        call('Addon:Uninstall',id=extension_id)
        sys.exit(0)
    # Auto-detection is opt-in. Enable it only for this synthetic post.
    promise('browser.storage.local.set({calendarAuto:true})')
    extra=(root/'tests/check-iteration.js').read_text('utf8').replace('export async function','async function')
    print('Firefox',promise('('+extra+')()'))
    promise('browser.storage.local.set({calendarAuto:false})')
    time.sleep(.4)
    shot('firefox-prifes')
    click('#modal [data-cmd=close]')
    click('#calendar [data-cmd=exit]')
    click('#addPin')
    fill('#pinForm [name=url]','https://example.org/schedule')
    fill('#pinForm [name=pinTitle]','Firefox')
    click('#pinForm .primary')
    pin='document.querySelector(\'#links a[href="https://example.org/schedule"] .autoIcon\')?.textContent==="F"'
    wait(pin)
    click('[data-profile=MorinoRinze]')
    wait('document.querySelector("#postSearch")')
    print('Onboarding and profile OK')
    click('[data-cmd=xsettings]')
    wait('document.querySelector("#autoFeed") && !document.querySelector("#xDirect")')
    click('#autoFeed')
    wait('!document.getElementById("autoFeed").checked')
    time.sleep(.25)
    assert promise("browser.runtime.sendMessage({type:'home'})")['paused']
    assert promise("browser.storage.local.get('autoFeed')")['autoFeed']==False
    assert promise("browser.runtime.sendMessage({type:'feed'})")['paused']
    print('Firefox worker messaging and pause OK')
    click('[data-tab=home]')
    wait('document.querySelector("#resetLayout")')
    click('#minimalMode')
    click('[data-mini-preset="1"]')
    wait('document.getElementById("search").hidden && !document.getElementById("clock").hidden')
    click('[data-mini-preset="2"]')
    wait('document.getElementById("clock").hidden && document.querySelector("#dock").offsetWidth===0')
    assert script('return getComputedStyle(document.querySelector("#minimal")).opacity')=='1'
    click('[data-mini=dock]')
    wait('document.querySelector("#dock").offsetWidth>0')
    click('[data-mini-preset="0"]')
    wait('!document.getElementById("search").hidden && !document.getElementById("clock").hidden')
    click('[data-mini-preset="2"]')
    wait('document.getElementById("clock").hidden && document.querySelector("#dock").offsetWidth===0')
    print('Firefox minimal presets and individual widgets OK')
    click('[data-tab=wall]')
    wait('document.querySelector("#showOriginal")')
    assert script('return document.querySelector("#chooseRoot").hidden')
    print('Download folder',script('return document.querySelector("#wallLocation").innerText'))
    click('#saveOriginal')
    for _ in range(50):
        if any((profile/'SC283').rglob('*.jpg')):break
        time.sleep(.1)
    assert any((profile/'SC283').rglob('*.jpg')),script('return document.querySelector("#toast").innerText')
    click('#modal [data-cmd=close]')
    click('#timeline [data-cmd=hide]')
    wait('document.body.classList.contains("minimal") && document.querySelector("#minimal").offsetWidth>0')
    assert script('const e=document.querySelector("#minimal"),r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))')
    click('#minimal')
    wait('!document.body.classList.contains("minimal")')
    click('#minimal')
    wait('document.body.classList.contains("minimal") && document.getElementById("clock").hidden')
    click('#minimal')
    wait('!document.body.classList.contains("minimal")')
    print('Firefox wallpaper-only exit and re-entry OK')
    open_extension()
    wait('document.querySelector("#mix")')
    assert script('return !document.querySelector("#modal").open && document.querySelector("#engine").hidden')
    # Verify dispatch to the browser's engine. The proxy blocks actual network traffic.
    initial_tabs=set(call('WebDriver:GetWindowHandles'))
    fill('#term','SC283 offline search')
    click('#go')
    for _ in range(60):
        opened=set(call('WebDriver:GetWindowHandles'))-initial_tabs
        if opened:break
        time.sleep(.1)
    assert len(opened)==1,opened
    call('WebDriver:SwitchToWindow',handle=opened.pop())
    call('WebDriver:CloseWindow')
    call('WebDriver:SwitchToWindow',handle=next(iter(initial_tabs)))
    assert script('return location.href')==base
    print('Firefox default search opened a separate tab OK')
    rows=json.loads((root/'tests/posts.json').read_text('utf8'))
    for i,row in enumerate(rows):
        row['time']=int(time.time()*1000)-(i+1)*60000
        if row.get('repostBy'):row['observedAt']=row['time']
    assert promise("browser.storage.local.set({feeds:{MorinoRinze:arguments[0]}})",rows)
    time.sleep(.25)
    sidebar=(root/'tests/check-sidebar.js').read_text('utf8').replace('export async function','async function')
    print('Firefox',promise('('+sidebar+')()'))
    time.sleep(.35)
    shot('firefox-sidebar')
    calendar=(root/'tests/check-calendar.js').read_text('utf8').replace('export async function','async function')
    print('Firefox',promise('('+calendar+')()'))
    time.sleep(.45)
    shot('firefox-viewing')
    click('#modal [data-cmd=close]')
    click('#calendar [data-cmd=exit]')
    click('#mix')
    wait('document.querySelectorAll(".post").length===4')
    for key in ['reply','quote','repost']:
        click('[data-filter='+key+']')
        wait('document.querySelectorAll(".post").length===1')
    click('[data-filter=all]')
    click('[data-thread]')
    wait('document.getElementById("threadItems")')
    click('[data-thread-kind=quote]')
    # An offline request can take the full 14 s before the UI falls back to cache.
    wait('document.querySelector("#threadItems .empty")',18)
    click('#modal [data-cmd=close]')
    click('#timeline [data-cmd=mark]')
    wait('document.getElementById("mix").dataset.unread===""')
    read_state=promise("browser.storage.local.get('seen:MorinoRinze')")['seen:MorinoRinze']
    assert len(read_state['keys'])==4 and read_state['through']>0
    print('Firefox filtered posts and per-post read storage OK')
    time.sleep(.5)
    shot('firefox')
    print('Persistent preferences, search adapter and combined feed OK')
    recent=(root/'tests/check-recent.js').read_text('utf8').replace('export async function','async function')
    print('Firefox',promise('('+recent+')()'))
    open_extension()
    wait('document.getElementById("mix")')
    assert script('return document.getElementById("mix").dataset.unread')==''
    click('[data-profile=MorinoRinze]')
    click('[data-filter=unread]')
    assert script("return document.querySelectorAll('.post').length")==0
    click('#timeline [data-cmd=hide]')
    print('Firefox read boundary survives a new page')
    code=(root/'tests/check-roster.js').read_text('utf8').replace('export function','function')
    capture=work/'public-replay.json'
    if capture.exists():
        data=json.loads(capture.read_text('utf8'))
        assert promise('browser.storage.local.set({feeds:arguments[0],autoFeed:false})',data['feeds'])
        time.sleep(.4)
        result=script(code+'\nreturn checkRoster(arguments[0])',data['replay'])
        print('Firefox offline roster',result)
        assert result=={'count':87,'errors':[]}
        shot('firefox-album')
    fixture=script(code+'\nreturn syntheticRoster(arguments[0],arguments[1])',roster,rows)
    promise('browser.storage.local.set({feeds:arguments[0],autoFeed:false})',fixture['feeds'])
    call('WebDriver:Refresh')
    wait('document.querySelectorAll("#dock [data-profile]").length===29')
    result=script(code+'\nreturn checkRoster(arguments[0])',{'synthetic':fixture['synthetic']})
    assert result=={'count':87,'errors':[]},result
    print('Firefox: 87 synthetic reply, quote and repost checks across 29 accounts OK')
    open_extension()
    click('#tools [data-cmd=calendar]')
    wait('document.querySelector("#calendar .calBody")')
    click('#calendar [data-cmd=new]')
    fill('#entry [name=eventTitle]','Firefox weekly')
    fill('#t-time','0910')
    fill('#t-end','0950')
    fill('#frequency','weekly')
    wait('document.querySelector("#seriesEnd").value==="open" && !document.querySelector("#repeatDetails").hidden')
    click('#entry button.primary')
    wait('!document.querySelector("#modal").open')
    def calendar_data():
        return promise("browser.storage.local.get(null).then(d=>Object.fromEntries(Object.entries(d).filter(([key])=>key.startsWith('event:local:'))))")
    initial=calendar_data()
    weekly,=initial.values()
    assert weekly['title']=='Firefox weekly' and weekly['time']=='09:10' and weekly['end']=='09:50'
    rule=weekly['repeat']
    assert rule['freq']=='weekly' and not any(rule.get(key) for key in ('until','count','rolling'))
    click('#calendar [data-cmd=new]')
    fill('#entry [name=eventTitle]','Firefox single')
    fill('#t-time','0920')
    fill('#t-end','0930')
    wait('!document.querySelector("#collision").hidden')
    click('#collision')
    wait('document.querySelector("#overlapList").textContent.includes("Firefox weekly")')
    click('#entry button.primary')
    wait('!document.querySelector("#modal").open')
    both=calendar_data()
    assert len(both)==2
    def manage():
        call('WebDriver:Refresh')
        wait('document.getElementById("mix")')
        wait(pin)
        click('#tools [data-cmd=calendar]')
        click('#calendar [data-cmd=restore]')
    def step(action,undo,redo,expected):
        click('#'+action+'Calendar')
        wait(f'''['undo','redo'].every((name,i)=>
            Number(document.querySelector('#'+name+'Calendar small')?.textContent||0)===[{undo},{redo}][i])''')
        saved=promise('browser.storage.local.get("calendarUndo")')['calendarUndo']
        assert (len(saved['undo']),len(saved['redo']))==(undo,redo)
        assert calendar_data()==expected
    manage()
    step('undo',1,1,initial)
    wait('getComputedStyle(document.querySelector("#modal")).opacity==="1"')
    shot('firefox-history')
    call('WebDriver:SetWindowRect',width=390,height=740)
    wait('innerWidth<600 && [...document.querySelectorAll("#modal footer button")].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})')
    print('Firefox narrow window controls OK, viewport',script('return [innerWidth,innerHeight]'))
    shot('firefox-history-small')
    call('WebDriver:SetWindowRect',width=1350,height=940)
    step('undo',0,2,{})
    manage()
    step('redo',1,1,initial)
    step('redo',2,0,both)
    print('Firefox bookmark, recurring events, overlap detection and multi-step undo/redo across reload OK')
    call('WebDriver:Navigate',url='about:blank')
    open_extension('#settings')
    wait('document.querySelector("#modal[open] #saveOriginal")')
    assert promise("browser.storage.local.get('autoFeed')")['autoFeed'] is False
    print('Firefox options route and persistent preferences OK')
    click('[data-tab=sync]')
    def exported(selector,pattern):
        click(selector)
        for _ in range(80):
            for path in profile.glob(pattern):
                try:
                    return json.loads(path.read_text('utf8'))
                except (OSError,ValueError):
                    pass  # Firefox may still be writing the file.
            time.sleep(.1)
        raise AssertionError('Missing Firefox download '+pattern)
    portable=exported('[data-cmd=backup]','SC283-????-??-??.json')
    assert any(b['url']=='https://example.org/schedule' for b in portable['bookmarks'])
    local=exported('[data-cmd=export]','SC283-calendar.json')
    assert len(local['events'])==2 and local['events']==portable['events']
    assert 'calendarUndo' not in local and 'calendarUndo' not in portable
    next(e for e in local['events'] if 'repeat' in e)['title']='Firefox copy'
    input_file('calendarFile',local)
    wait('document.querySelector("[data-choice]")?.value==="keep"')
    assert script('return document.querySelectorAll("[data-choice]").length')==1
    fill('[data-choice]','copy')
    click('#acceptImport')
    wait('document.querySelector("#modal[open] #calendarFile")')
    imported=calendar_data()
    assert len(imported)==3 and imported.items()>=both.items()
    assert any(e['title']=='Firefox copy' for e in imported.values())
    print('Firefox JSON exports, conflict review and independent copy OK')
    # An optional sample produced in Chromium exercises the real hand-off.
    transfer=os.environ.get('SC283_TRANSFER_FILE')
    assert set(portable['display'])=={'alerts','minimal','daily','hidden','holidays','zone','calendarView','showEstimates','clues'}
    if transfer:
        sample=json.loads(Path(transfer).read_text('utf8'))
    else:
        sample={**portable,'display':{**portable['display'],'alerts':'off','zone':'local','hidden':['theme'],
            'daily':True,'minimal':False,'calendarView':'attending','showEstimates':False,'holidays':False,'clues':True}}
    def settings_snapshot():
        return promise('browser.storage.local.get(["prefs","autoFeed","calendarAuto","zone","calendarView","showEstimates","clues"])')
    assert script('return document.querySelector("#restoreDisplay").checked')
    click('#restoreDisplay')
    before=settings_snapshot()
    wait('document.getElementById("toast").hidden')
    input_file('backupFile',sample)
    accept_import()
    wait('!document.getElementById("toast").hidden')
    unchanged=settings_snapshot()
    for k in sample['display']:
        assert unchanged['prefs'].get(k)==before['prefs'].get(k) and unchanged.get(k)==before.get(k),k
    click('#restoreDisplay')
    input_file('backupFile',sample)
    accept_import()
    wait('document.getElementById("theme").hidden')
    after=settings_snapshot()
    for k,v in sample['display'].items():
        value=after[k] if k in ['zone','calendarView','showEstimates','clues'] else after['prefs'][k]
        assert value==v,(k,v,value)
    assert after['autoFeed'] is False and after['calendarAuto'] is False
    if transfer:
        assert any(b['title']=='旅行手帐' for b in after['prefs']['bookmarks'])
        restored=calendar_data()
        assert len(restored)==len(imported)+len(sample['events'])
        for source in sample['events']:
            event=restored['event:local:'+source['id']]
            assert all(event[k]==source[k] for k in ('title','date','time','leadMinutes','attending','cast'))
        print('Firefox imported the Chromium bookmark, event with reminder and all nine display preferences OK')
    print('Firefox portable import: display opt-out, restore, network switches unchanged OK')
    click('#modal [data-cmd=close]')
    handles=set(call('WebDriver:GetWindowHandles'))
    first,=handles
    promise('browser.tabs.create({}).then(tab=>tab.id)')
    new_tab,=set(call('WebDriver:GetWindowHandles'))-handles
    call('WebDriver:SwitchToWindow',handle=new_tab)
    wait('document.querySelector("#mix")')
    assert script('return location.href')==base
    wait(pin)
    print('Firefox new tab override OK')
    def edit_pin(title):
        script('''document.querySelector('#links a[href="https://example.org/schedule"]')
            .dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}))''')
        fill('#pinForm [name=pinTitle]',title)
    edit_pin('Stale edit')
    call('WebDriver:SwitchToWindow',handle=first)
    edit_pin('Updated')
    click('#pinForm .primary')
    wait('!document.querySelector("#modal").open')
    call('WebDriver:SwitchToWindow',handle=new_tab)
    wait('document.querySelector(\'#links a[href="https://example.org/schedule"] b\')?.textContent==="Updated"')
    click('#pinForm .primary')
    wait('document.querySelector("#modal[open] #pinForm:not([inert])") && !document.getElementById("toast").hidden')
    assert next(b['title'] for b in settings_snapshot()['prefs']['bookmarks'] if b['url']=='https://example.org/schedule')=='Updated'
    click('#modal [data-cmd=close]')
    print('Firefox stale bookmark edit blocked across two tabs OK')
    promise('''browser.storage.local.set(Object.fromEntries([4,2].map(offset=>{
        const when=new Date(Date.now()+9*3600000+offset*60000).toISOString()
        const id='local:firefox-'+offset
        return ['event:'+id,{id,source:'personal',title:'Reminder '+offset,cast:[],
            date:when.slice(0,10),time:when.slice(11,16),leadMinutes:10}]
    })))''')
    reminders='[...document.querySelectorAll("#calendarBell .openReminder b")].map(b=>b.textContent).join()'
    wait(reminders+'==="Reminder 2,Reminder 4"')
    wait('document.getElementById("toast").hidden')
    shot('firefox-reminders')
    click('#calendarBell [data-cmd=dismissLocal]')
    wait(reminders+'==="Reminder 4"')
    call('WebDriver:SwitchToWindow',handle=first)
    wait(reminders+'==="Reminder 4"')
    call('WebDriver:SwitchToWindow',handle=new_tab)
    call('WebDriver:Refresh')
    wait(reminders+'==="Reminder 4"')
    click('#calendarBell .openReminder')
    wait('document.querySelector("#modal[open] .detail")?.textContent.includes("Reminder 4")')
    print('Firefox concurrent reminders, individual dismissal across tabs and opening the remaining event OK')
    call('Addon:Uninstall',id=extension_id)
finally:
    if proc is not None and proc.poll() is None:
        try:
            quit_browser()
        except Exception:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=6)
    log.close()
    temporary.cleanup()
