import {checkPaging} from './live-paging.js'
// Fresh isolated Chrome for Testing. No login, no seed, only the two public feed hosts.
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {profiles} from '../SC283/cast.js'
if(fs.existsSync('.work/browsers'))process.env.PLAYWRIGHT_BROWSERS_PATH=path.resolve('.work/browsers')
const {chromium}=await import('playwright')
const src=path.resolve('SC283')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,locale:'zh-CN',
 args:['--disable-extensions-except='+src,'--load-extension='+src,
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE api.fxtwitter.com, EXCLUDE search.yahoo.co.jp']})
let tabs=0
ctx.on('page',p=>p.on('framenavigated',f=>{if(f===p.mainFrame()&&/^https:\/\/(www\.)?x\.com/.test(f.url()))tabs++}))
try{
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
 const page=await ctx.newPage()
 await page.goto(worker.url().replace('worker.js','newtab.html'))
 await page.waitForSelector('#introLang')
 await page.click('#skip')
 const read=()=>page.evaluate(async()=>{
   const {feedInfo={},feeds={}}=await chrome.storage.local.get(['feedInfo','feeds'])
   return {count:Object.keys(feeds).length,direct:Object.values(feedInfo.sources||{}).filter(s=>s.profile?.count).length,completed:Object.values(feedInfo.sources||{}).filter(s=>s.profile?.at).length}
 })
 for(let i=0;i<38;i++){
   const r=await read()
   if(i%4===0)console.log(r)
   if(r.completed>=29)break
   await page.waitForTimeout(5000)
 }
 const state=await read()
 const get=()=>page.evaluate(()=>chrome.storage.local.get(['feedInfo','feeds']))
 const before=await get()
 const missing=profiles.filter(p=>before.feedInfo?.sources?.[p.id]?.profile?.status==='error')
 if(missing.length>0&&missing.length<=12){
   for(const p of missing)await page.evaluate(id=>chrome.runtime.sendMessage({type:'autoMember',id}),p.id)
 }
 await page.evaluate(()=>chrome.runtime.sendMessage({type:'home'}))
 const stats=await read()
 await page.evaluate(()=>chrome.storage.local.set({autoFeed:false}))
 const beforeDeep=await get()
 const slim=feeds=>profiles.map(p=>({handle:p.handle,posts:(feeds[p.id]||[]).map(t=>({
   id:t.id,rt:!!t.repostBy,context:t.parent?.id,parent:t.parentId,quote:t.quote?.id,author:t.author}))}))
 fs.writeFileSync('.work/cold-chrome.json',JSON.stringify(slim(beforeDeep.feeds||{})))
 if(process.env.SC283_PAGING==='1'){
   const result=await page.evaluate(checkPaging,profiles.map(({id,handle})=>({id,handle})))
   console.log('Chrome real pagination',result)
   fs.writeFileSync('.work/chrome-paging.json',JSON.stringify(result))
 }
 const {feeds={},feedInfo={}}=await get()
 const outcome=profiles.map(p=>({handle:p.handle,profile:feedInfo.sources?.[p.id]?.profile?.status,
    posts:(feeds[p.id]||[]).map(t=>({id:t.id,rt:!!t.repostBy,context:t.parent?.id,parent:t.parentId,quote:t.quote?.id,author:t.author}))}))
 fs.writeFileSync('.work/live-chrome.json',JSON.stringify(outcome))
 console.log('Chrome',ctx.browser().version(),{state,stats,tabs,failed:outcome.filter(x=>x.profile!=='ok').map(x=>[x.handle,x.profile])})
 assert.equal(tabs,0)
 assert.equal(stats.completed,29)
}finally{await ctx.close()}
