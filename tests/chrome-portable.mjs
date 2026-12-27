import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const src=path.resolve(process.env.SC283_LOCAL_SRC||'SC283')
const work=path.resolve('.work')
fs.mkdirSync(work,{recursive:true})
if(fs.existsSync(path.join(work,'browsers')))process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(work,'browsers')
const {chromium}=await import('playwright')
const locale=process.env.SC283_TEST_LANG||'zh-CN'
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,locale,acceptDownloads:true,
  viewport:{width:1280,height:840},timezoneId:'Asia/Shanghai',
  args:['--disable-extensions-except='+src,'--load-extension='+src,'--host-resolver-rules=MAP * ~NOTFOUND']})
ctx.setDefaultTimeout(8000)
const errors=[]
ctx.on('weberror',e=>{errors.push(String(e.error()));console.error(e.error())})
try{
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000})
  const entry=worker.url().replace('worker.js','newtab.html')
  const page=await ctx.newPage()
  const click=s=>page.locator(s).first().click()
  const set=data=>page.evaluate(v=>chrome.storage.local.set(v),data)
  const read=()=>page.evaluate(()=>chrome.storage.local.get(['prefs','zone','calendarView','showEstimates','clues','autoFeed','calendarAuto']))
  const screenshot=async name=>{
    await page.waitForTimeout(200)
    await page.screenshot({animations:'disabled',path:path.join(work,'portable-'+locale+'-'+name+'.png')})
  }
  await page.clock.setFixedTime(new Date('2027-01-04T22:00:00+09:00'))
  await page.goto(entry)
  await click('#skip')
  await page.evaluate(()=>navigator.locks.request('sc283-prefs',()=>{}))
  const {prefs}=await read()
  assert.equal(prefs.introDone,true,'Skip retained')
  const bookmark={title:'旅行手帐',url:'https://example.org/travel'}
  const calendar={zone:'local',calendarView:'attending',showEstimates:false,clues:true}
  const home={alerts:'off',minimal:false,daily:true,hidden:['theme'],holidays:false}
  const event={source:'personal',id:'local:transfer',title:'周末见面会',cast:[],date:'2027-02-06',time:'18:30',attending:true,leadMinutes:30}
  await set({autoFeed:false,calendarAuto:false,prefs:{...prefs,...home,bookmarks:[...prefs.bookmarks,bookmark]},
    ...calendar,['event:'+event.id]:event})
  await page.waitForSelector('body.daily',{state:'attached'})
  await click('#prefsTool button')
  await click('[data-tab=sync]')
  assert.ok(await page.isChecked('#restoreDisplay'))
  await page.locator('.backupPanel').scrollIntoViewIfNeeded()
  await screenshot('sync')
  const done=page.waitForEvent('download')
  await click('[data-cmd=backup]')
  const file=await done
  const backup=JSON.parse(fs.readFileSync(await file.path(),'utf8'))
  assert.deepEqual(backup.display,{...home,...calendar})
  assert.equal(backup.events[0].title,event.title)
  assert.deepEqual(backup.bookmarks.at(-1),bookmark)
  for(const key of ['autoFeed','calendarAuto','calendarUndo','feeds'])assert.ok(!Object.hasOwn(backup,key))
  if(locale==='zh-CN')await file.saveAs(path.join(work,'transfer-283.json'))
  const restore=async()=>{
    page.once('dialog',d=>d.accept())
    await page.setInputFiles('#backupFile',await file.path())
    await page.waitForSelector('#links a[href="https://example.org/travel"]',{state:'attached'})
  }
  const reset={prefs,zone:'jst',calendarView:'all',showEstimates:true,clues:false}
  await set(reset)
  await page.waitForSelector('body:not(.daily)',{state:'attached'})
  await page.uncheck('#restoreDisplay')
  await restore()
  assert.equal((await read()).zone,'jst')
  assert.equal((await read()).prefs.daily,prefs.daily)
  await set(reset)
  await page.waitForSelector('#links a[href="https://example.org/travel"]',{state:'detached'})
  await page.check('#restoreDisplay')
  await restore()
  await page.waitForSelector('body.daily',{state:'attached'})
  assert.equal(await page.isChecked('#showEstimates'),false)
  assert.equal(await page.isChecked('#clues'),true)
  const state=await read()
  assert.equal(state.prefs.introDone,true,'Restore retained onboarding')
  for(const [k,v] of Object.entries(calendar))assert.equal(state[k],v)
  for(const [k,v] of Object.entries(home))assert.deepEqual(state.prefs[k],v)
  assert.equal(state.autoFeed,false)
  assert.equal(state.calendarAuto,false)
  await page.waitForSelector('#toast',{state:'hidden'})
  await page.setViewportSize({width:375,height:690})
  await page.locator('.backupPanel').scrollIntoViewIfNeeded()
  assert.ok(await page.locator('.settings').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await screenshot('narrow')
  await click('#modal [data-cmd=close]')
  const row={source:'personal',date:'2027-01-04',time:'22:05',cast:[],leadMinutes:10}
  const appointments=['A・电台特别节目','B・线上直播与舞台问候及长标题测试'.repeat(4),'C・后台访谈']
  await set(Object.fromEntries(appointments.map((title,i)=>['event:local:due'+i,{...row,title,id:'local:due'+i}])))
  const reminders=page.locator('#calendarBell .openReminder b')
  await page.waitForSelector('[data-reminder="2"]')
  assert.deepEqual(await reminders.allTextContents(),appointments)
  assert.ok(await page.locator('.bellItems').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await screenshot('reminders')
  await click('#calendarBell [data-reminder="1"] [data-cmd=dismissLocal]')
  await page.waitForSelector('[data-reminder="2"]',{state:'detached'})
  assert.equal((await read()).prefs.introDone,true,'Dismiss retained onboarding')
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('intro')),null)
  await page.reload()
  assert.equal((await read()).prefs.introDone,true,'Reload retained onboarding')
  await page.waitForSelector('[data-reminder="1"]')
  assert.deepEqual(await reminders.allTextContents(),[appointments[0],appointments[2]])
  await click('[data-reminder="1"] .openReminder')
  await page.waitForSelector('#modal[open] .detail')
  assert.ok((await page.innerText('#modal')).includes(appointments[2]))
  assert.deepEqual(errors,[])
  console.log(locale,'Portable JSON, optional preferences, 375px layout, simultaneous reminders and targeted dismissal OK')
}finally{await ctx.close()}
