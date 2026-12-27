import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const work=path.resolve('.work')
fs.mkdirSync(work,{recursive:true})
if(fs.existsSync(path.join(work,'browsers')))process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(work,'browsers')
const {chromium}=await import('playwright')
const version=process.env.SC283_UPGRADE_VERSION||'2.8.2'
const legacySubscriptions=['2.8.2','2.27.0'].includes(version)
assert.ok(legacySubscriptions||['2.28.0','2.29.0','2.30.0','2.31.0','2.32.0','2.33.0'].includes(version))
const advanced=['2.30.0','2.31.0','2.32.0','2.33.0'].includes(version)
const history=['2.32.0','2.33.0'].includes(version)
const target=JSON.parse(fs.readFileSync('SC283/manifest.json','utf8')).version
const old=path.resolve('dist/SC283-v'+version+'/SC283')
const current=path.resolve(process.env.SC283_LOCAL_SRC||'SC283')
const fixture=fs.realpathSync(fs.mkdtempSync(path.join(work,'upgrade-233-')))
if(path.dirname(fixture)!==fs.realpathSync(work)||!path.basename(fixture).startsWith('upgrade-233-'))throw Error('Bad fixture path')
const src=path.join(fixture,'SC283'),profile=path.join(fixture,'profile')
const start=async()=>{
  const c=await chromium.launchPersistentContext(profile,{headless:true,channel:'chromium',locale:'zh-CN',viewport:{width:1240,height:810},
     args:['--disable-extensions-except='+src,'--load-extension='+src,'--host-resolver-rules=MAP * ~NOTFOUND']})
  const w=c.serviceWorkers()[0]||await c.waitForEvent('serviceworker',{timeout:12000})
  return {c,w}
}
const sample={source:'personal',id:'local:keep-me',title:'Keep me',date:'2027-01-09',time:'18:00',end:'',cast:[],note:'My note'}
const linked={id:'shared:concert',source:'shared',title:'Offline concert',date:'2027-01-08',time:'19:00',cast:[]}
let first,second
try{
  fs.cpSync(old,src,{recursive:true})
  first=await start()
  const workerUrl=first.w.url()
  assert.equal(await first.w.evaluate(()=>chrome.runtime.getManifest().version),version)
  const limited={...sample,id:'local:limited',repeat:{start:sample.date,freq:'weekly',days:[6],every:1,until:'2027-01-31',count:0},exceptions:{'2027-01-16':null}}
  const stopped={id:'cut:compass',date:'2027-01-12',source:'mute',title:'Radio',cast:[]}
  if(!legacySubscriptions)await first.w.evaluate(async({sample,linked,limited,stopped})=>chrome.storage.local.set({
    autoFeed:false,importedCalendar:[linked],'event:local:keep-me':sample,'event:en:999888':null,
    'event:en:999777':{...sample,id:'en:999777',source:'edit',title:'Changed title'},
    'event:local:limited':limited,'event:cut:compass':stopped
  }),{sample,linked,limited,stopped})
  else await first.w.evaluate(async({sample,linked})=>{
    const remote='https://example.invalid/schedule.json'
    await chrome.storage.local.set({
      remote,subscription:{remote,events:[linked]},autoFeed:false,curated:[{id:'test'}],curatedAt:3,publicCalendar:true,publicChecked:1,
      'event:local:keep-me':sample,'event:en:999888':null,'event:en:999777':{...sample,id:'en:999777',source:'edit',title:'Changed title'}
    })
  },{sample,linked})
  const oldRules=['last','ordinal'].map((freq,i)=>{
    const d=i?'2027-01-09':'2027-01-30'
    return {...sample,id:'local:legacy-'+freq,title:'Legacy '+freq,category:'my event',attending:true,date:d,
      repeat:{freq,start:d,every:1,days:[],count:0,until:''},exceptions:{}}
  })
  if(advanced)await first.w.evaluate(rows=>chrome.storage.local.set(Object.fromEntries(rows.map(e=>['event:'+e.id,e]))),oldRules)
  if(history){
    const step={label:sample.title,changes:[{id:sample.id,before:[],after:[sample]}]}
    const other={label:limited.title,changes:[{id:limited.id,before:[],after:[limited]}]}
    await first.w.evaluate(calendarUndo=>chrome.storage.local.set({calendarUndo}),version==='2.32.0'?step:{undo:[other,step],redo:[]})
  }
  await first.c.close()
  fs.cpSync(current,src,{recursive:true})
  second=await start()
  assert.equal(second.w.url(),workerUrl)
  assert.equal(await second.w.evaluate(()=>chrome.runtime.getManifest().version),target)
  const fresh=await second.c.newPage()
  fresh.on('pageerror',e=>console.error(e.message))
  await fresh.goto(workerUrl.replace('worker.js','newtab.html'))
  await fresh.waitForSelector('#introLang',{timeout:7500})
  let snapshot
  for(let i=0;i<30;i++){
    snapshot=await second.w.evaluate(async()=>chrome.storage.local.get(['publicCalendar','remote','subscription','curated','importedCalendar','event:local:keep-me','event:en:999888','event:en:999777','autoFeed']))
    if(!snapshot.remote)break
    await new Promise(r=>setTimeout(r,100))
  }
  console.log('After restart',Object.keys(snapshot))
  for(const k of ['publicCalendar','remote','subscription','curated'])assert.ok(!Object.hasOwn(snapshot,k),k)
  assert.deepEqual(snapshot.importedCalendar,[linked])
  assert.deepEqual(snapshot['event:local:keep-me'],sample)
  assert.equal(snapshot['event:en:999888'],null)
  assert.equal(snapshot['event:en:999777'].title,'Changed title')
  assert.equal(snapshot.autoFeed,false)
  if(!legacySubscriptions){
    const data=await fresh.evaluate(()=>chrome.storage.local.get(['event:local:limited','event:cut:compass']))
    assert.deepEqual(data['event:local:limited'],limited)
    assert.deepEqual(data['event:cut:compass'],stopped)
    await fresh.click('#skip')
    await fresh.click('#tools [data-cmd=calendar]')
    await fresh.click('#calendar [data-cmd=restore]')
    if(history){
      assert.equal(await fresh.innerText('#undoCalendar small'),version==='2.32.0'?'1':'2')
      await fresh.click('#undoCalendar')
      await fresh.waitForSelector('#redoCalendar')
      assert.equal((await second.w.evaluate(()=>chrome.storage.local.get('event:local:keep-me')))['event:local:keep-me'],undefined)
      await fresh.click('#redoCalendar')
      await fresh.waitForSelector('#undoCalendar')
      assert.deepEqual((await second.w.evaluate(()=>chrome.storage.local.get('event:local:keep-me')))['event:local:keep-me'],sample)
      console.log('History preserved through undo and redo')
    }
    await fresh.fill('#manageSearch','Keep me')
    assert.equal(await fresh.locator('#plans article').count(),1)
    await fresh.fill('#manageSearch','')
    await fresh.click('[data-group=edit]')
    await fresh.fill('#manageSearch','Radio')
    assert.equal(await fresh.locator('#plans article').count(),1)
    assert.ok(await fresh.locator('#plans article>div button').isVisible())
  }
  if(advanced){
    await fresh.click('#modal [data-cmd=close]')
    for(const row of oldRules){
      await fresh.click('#calendar [data-cmd=restore]')
      await fresh.fill('#manageSearch',row.title)
      await fresh.click('#plans article>div button:first-child')
      await fresh.click('[data-scope=all]')
      const opts=await fresh.locator('#frequency option').evaluateAll(nodes=>nodes.map(n=>n.value))
      assert.deepEqual(opts,['keep','','daily','weekly','monthly','yearly'])
      assert.equal(await fresh.inputValue('#frequency'),'keep')
      assert.equal(await fresh.locator('#category,#kindFilter,.kindLabel').count(),0)
      assert.equal(await fresh.isChecked('input[name=attending]'),true)
      await fresh.fill('[name=place]','East hall')
      await fresh.click('#entry button.primary')
      await fresh.waitForSelector('#modal',{state:'hidden'})
      const m=await fresh.evaluate(async k=>(await chrome.storage.local.get(k))[k],'event:'+row.id)
      assert.deepEqual(m.repeat,row.repeat)
      assert.equal(m.place,'East hall')
      assert.equal(m.attending,true)
      assert.equal(m.category,row.category)
    }
    console.log(version+' → '+target+' retained both pre-existing advanced schedules and attendance after editing')
  }
  console.log('Upgrade from '+version+', same ID and retained offline data OK')
}finally{
  await first?.c.close()
  await second?.c.close()
  if(fs.realpathSync(fixture)===fixture&&path.dirname(fixture)===fs.realpathSync(work)&&path.basename(fixture).startsWith('upgrade-233-'))fs.rmSync(fixture,{recursive:true,maxRetries:4,retryDelay:250})
}
