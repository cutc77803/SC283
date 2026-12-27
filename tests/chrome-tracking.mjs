import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
const src=path.resolve(process.env.SC283_LOCAL_SRC||'SC283'),work=path.resolve('.work')
fs.mkdirSync(work,{recursive:true})
if(fs.existsSync(path.join(work,'browsers')))process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(work,'browsers')
const {chromium}=await import('playwright')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,locale:'zh-CN',viewport:{width:1440,height:900},
  args:['--disable-extensions-except='+src,'--load-extension='+src,'--host-resolver-rules=MAP * ~NOTFOUND']})
const errors=[]
ctx.on('weberror',err=>errors.push(err.error().message))
try{
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:10000})
  const page=await ctx.newPage()
  await page.goto(worker.url().replace('worker.js','newtab.html'))
  await page.evaluate(()=>chrome.storage.local.set({calendarAuto:true}))
  await page.click('#skip')
  await page.waitForSelector('#modal',{state:'hidden'})
  const now=Date.now(),day=n=>new Date(now+n*86400000+32400000).toISOString().slice(0,10)
  const date=n=>day(n).replace(/(\d+)-(\d+)-(\d+)/,'$1年$2月$3日')
  const title='「動作確認用・ゲーム特別番組」',s=date(2)+title
  const posts=[],person='KazanoHiori',id='air:2136796237798995500'
  const publish=async(text,count)=>{
    posts.unshift({author:'onsenradio',repostBy:'reina_kondo',time:now+posts.length*100,id:String(2136796237798995500n+BigInt(posts.length)),member:person,text,media:[],videos:[]})
    await page.evaluate(feeds=>chrome.storage.local.set({feeds}),{[person]:posts})
    for(let i=0;i<40;i++){
      const observed=await page.evaluate(async id=>{
        const db=await chrome.storage.local.get(null)
        return Object.entries(db).filter(([key,r])=>key.startsWith('notice:')&&(r.before?.id===id||r.after?.id===id)).map(([,v])=>v).sort((a,b)=>a.at-b.at)
      },id)
      if(observed.length>=count){assert.equal(observed.length,count);return observed.at(-1)}
      await page.waitForTimeout(150)
    }
    throw Error('Missing calendar change #'+count)
  }
  assert.equal((await publish(s+'生配信決定 出演者：近藤玲奈 時刻は後日',1)).kind,'new')
  assert.equal((await publish(s+' 生配信開始 19:30',2)).after.time,'19:30')
  assert.equal((await publish(s+' 追加出演：関根瞳',3)).after.cast.length,2)
  const watch='https://www.youtube.com/live/test1234567'
  assert.equal((await publish(s+' 視聴ページ '+watch,4)).after.link,watch)
  assert.equal((await publish(s+' 19:30 → '+date(3)+' 20:30に変更',5)).after.date,day(3))
  assert.equal((await publish(date(3)+title+'生配信延期のお知らせ',6)).kind,'postponed')
  assert.equal((await publish(title+' 振替配信 '+date(4)+' 18:30',7)).after.time,'18:30')
  assert.equal((await publish(date(4)+title+' 生配信中止のお知らせ',8)).kind,'cancel')
  await page.reload()
  await page.click('#tools [data-cmd=calendar]')
  await page.click('#calendar [data-cmd=history]')
  await page.locator('.log article').first().waitFor()
  assert.equal(await page.locator('.log article').filter({hasText:'動作確認用'}).count(),8)
  const log=await page.locator('.log').textContent()
  for(const expected of ['场次取消','延期待定','嘉宾调整','时间调整','直播链接','恢复排期'])assert.ok(log.includes(expected),expected)
  await page.waitForTimeout(380)
  await page.screenshot({animations:'disabled',path:path.join(work,'test-lifecycle.png')})
  await page.locator('.log article').first().click()
  await page.waitForSelector('.detail')
  assert.ok((await page.locator('.detail').textContent()).includes('场次取消'))
  assert.ok(!await page.locator('#calendar [data-event="'+id+'"]').count())
  assert.deepEqual(errors,[])
  console.log('Chrome offline lifecycle: creation, time, cast, player, reschedule, delay, recovery, cancellation and 8 persisted updates OK')
}finally{await ctx.close()}
