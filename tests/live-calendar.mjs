import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {profiles} from '../SC283/cast.js'
const src=path.resolve('SC283'),work=path.resolve('.work')
fs.mkdirSync(work,{recursive:true})
if(fs.existsSync(path.join(work,'browsers')))process.env.PLAYWRIGHT_BROWSERS_PATH=path.join(work,'browsers')
const {chromium}=await import('playwright')
async function client(){
  const hosts=['fes.priconne-redive.jp','fes2027.g.kuroco.app','ch.nicovideo.jp','www.eventernote.com','radiko.jp','bangumi.imas-db.jp','idolmaster-official.jp','shinycolors.lantis.jp','api.fxtwitter.com','search.yahoo.co.jp']
  const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,locale:'zh-CN',viewport:{width:1400,height:900},
    args:['--disable-extensions-except='+src,'--load-extension='+src,'--host-resolver-rules=MAP * ~NOTFOUND'+hosts.map(h=>', EXCLUDE '+h).join('')]})
  const errors=[]
  ctx.on('weberror',e=>errors.push(e.error().message))
  try{
    const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000})
    const page=await ctx.newPage()
    await page.goto(worker.url().replace('worker.js','newtab.html'))
    await page.click('#skip')
    await page.waitForSelector('#modal',{state:'hidden'})
    await page.evaluate(()=>chrome.storage.local.set({autoFeed:false}))
    await page.click('#tools [data-cmd=calendar]')
    {
      const start=Date.now()
      await page.click('#calendar [data-cmd=refresh]')
      for(let i=0;i<270;i++){
        await page.waitForTimeout(1000)
        if(await page.evaluate(async()=>!!(await chrome.storage.local.get('calendarAudit')).calendarAudit))break
        if(i%20===19)console.log('progress',await page.locator('#calendarProgress').textContent())
      }
      const data=await page.evaluate(async()=>{
        const d=await chrome.storage.local.get(['calendarAudit','schedule','autoFeed','liveSchedule'])
        return {...d.calendarAudit,paused:d.autoFeed===false,
          check:d.schedule?.failures,tracked:d.liveSchedule?.stats?.links,
          additions:d.liveSchedule?.events?.map(({id,title,date,time,cast,link})=>({id,title,date,time,cast,link})),edits:d.liveSchedule?.updates}
      })
      fs.writeFileSync(path.join(work,'calendar-check.json'),JSON.stringify(data,null,2))
      const {additions,edits,coverage,byActor,...report}=data
      const coverageRows=profiles.map(p=>({name:p.id==='283'?'闪耀色彩官方':p.name,handle:p.handle,...coverage[p.id],listings:byActor[p.id]}))
      fs.writeFileSync(path.join(work,'roster-check.json'),JSON.stringify({report,coverage:coverageRows},null,2))
      console.log('Account row count checked',coverageRows.length,'zero index hits',coverageRows.filter(r=>r.index===0).length,'zero timeline hits',coverageRows.filter(r=>r.profile===0).length)
      console.log('Calendar audit',report,'extra',additions?.length,'edits',edits?.length,'seconds',(Date.now()-start)/1000)
      await page.waitForTimeout(500)
      await page.click('#calendar [data-cmd=sources]')
      await page.locator('#modal details').first().evaluate(d=>d.open=true)
      await page.waitForTimeout(400)
      await page.screenshot({animations:'disabled',path:path.join(work,'calendar-sync.png')})
      assert.equal(coverageRows.length,29)
      assert.ok(coverageRows.every(r=>r.index!=null||r.profile!=null))
      assert.equal(data.paused,true)
      assert.equal(data.accounts,29)
      assert.equal(data.names,28)
      assert.equal(data.actors,28)
      assert.equal(data.partial,false,JSON.stringify(data.failed))
      assert.ok(coverageRows.slice(1).every(r=>r.mentions!=null&&r.listings!=null))
    }
    assert.ok(!ctx.pages().some(p=>/^https:\/\/x\.com/.test(p.url())))
    assert.deepEqual(errors,[])

  }finally{await ctx.close()}
}
await client()
