import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const src=path.resolve(process.env.SC283_LOCAL_SRC||'SC283')
const cache=path.resolve('.work/browsers')
if(fs.existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache
const {chromium}=await import('playwright')
const channel=process.env.SC283_CHROMIUM_CHANNEL||'chromium'
const ctx=await chromium.launchPersistentContext('',{channel,headless:true,locale:'zh-CN',timeout:30000,
  viewport:{width:1440,height:900},
  args:['--disable-extensions-except='+src,'--load-extension='+src,'--host-resolver-rules=MAP * ~NOTFOUND']})
ctx.setDefaultTimeout(6500)
const errors=[]
ctx.on('weberror',e=>errors.push(String(e.error())))
const prefs=page=>page.evaluate(async()=>(await chrome.storage.local.get('prefs')).prefs)
const edit=(page,i)=>page.click('#links [data-pin="'+i+'"]',{button:'right'})
const title=(page,text)=>page.fill('#pinForm [name=pinTitle]',text)
const save=async page=>{
  await page.click('#pinForm .primary')
  await page.waitForSelector('#modal',{state:'hidden'})
}
const add=async(page,name)=>{
  await page.click('#addPin')
  await title(page,name)
  await page.fill('#pinForm [name=url]','https://example.org/'+name)
}
const pinVisible=(page,text)=>page.waitForFunction(text=>
  [...document.querySelectorAll('#links [data-pin] b')].some(el=>el.textContent===text),text)
const stale=async page=>{
  await page.waitForSelector('#pinForm:not([inert])')
  assert.equal(await page.innerText('#modal #toast'),'书签已在其他标签页更改，请重新打开')
}

try{
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000})
  const entry=worker.url().replace('worker.js','newtab.html')
  const first=await ctx.newPage()
  await first.goto(entry)
  await first.click('#skip')
  await first.evaluate(()=>navigator.locks.request('sc283-prefs',()=>{}))
  assert.equal((await prefs(first)).introDone,true)
  await first.evaluate(()=>chrome.storage.local.set({autoFeed:false}))
  const second=await ctx.newPage()
  await second.goto(entry)
  const count=(await prefs(first)).bookmarks.length
  await edit(first,0)
  await title(first,'Across tabs')
  await second.click('#engine')
  await second.click('#engines [data-key=baidu]')
  await first.waitForSelector('#engine img[src="icons/baidu.png"]',{state:'attached'})
  await save(first)
  await pinVisible(second,'Across tabs')
  assert.equal((await prefs(first)).engine,'baidu')

  await Promise.all([add(first,'First'),add(second,'Second')])
  await Promise.all([save(first),save(second)])
  for(const page of [first,second])for(const name of ['First','Second'])await pinVisible(page,name)
  assert.equal((await prefs(first)).bookmarks.length,count+2)

  await edit(first,0)
  await title(first,'Unsaved draft')
  await edit(second,0)
  await title(second,'Newer')
  await save(second)
  await pinVisible(first,'Newer')
  await first.click('#pinForm .primary')
  await stale(first)
  assert.equal(await first.inputValue('#pinForm [name=pinTitle]'),'Unsaved draft')
  await first.click('#pinForm [data-cmd=delete]')
  await stale(first)
  assert.equal((await prefs(first)).bookmarks[0].title,'Newer')
  await first.click('#modal [data-cmd=close]')

  // A portable backup appends links using the same preference lock.
  await edit(first,0)
  await title(first,'After import')
  await second.click('#prefsTool button')
  await second.click('[data-tab=sync]')
  const doc={schema:'sc283/portable/1',events:[],following:[],lead:null,bookmarks:[{title:'Imported',url:'https://example.org/import'}]}
  second.once('dialog',d=>d.accept())
  await second.setInputFiles('#backupFile',{name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))})
  await pinVisible(first,'Imported')
  await save(first)
  await second.reload()
  await pinVisible(second,'After import')
  const final=await prefs(second)
  assert.equal(final.bookmarks.length,count+3)
  assert.equal(final.bookmarks.at(-1).title,'Imported')
  assert.deepEqual(final.following,[])
  assert.equal(final.engine,'baidu')
  assert.deepEqual(errors,[])
  console.log(channel,ctx.browser().version(),'two-tab bookmark edits, appends, conflicts and backup restore passed')
}finally{await ctx.close()}
