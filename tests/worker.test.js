import test from 'node:test'
import assert from 'node:assert/strict'
import {person,official,profiles} from '../SC283/cast.js'

const p=person.MorinoRinze
const store={prefs:{lead:p.id,following:[p.id]}}
const session={}
const calls=[]
const event={addListener(){},removeListener(){}}
let handler,opened=0
const browser={
  storage:{onChanged:event,session:{
    get:async key=>({[key]:structuredClone(session[key])}),
    set:async patch=>Object.assign(session,structuredClone(patch))
  },local:{
    get:async keys=>structuredClone(Object.fromEntries([keys].flat().map(k=>[k,store[k]]))),
    set:async patch=>{await new Promise(r=>setTimeout(r,2));Object.assign(store,structuredClone(patch))}
  }},
  runtime:{id:'test',onInstalled:event,onStartup:event,onMessage:{addListener:f=>handler=f}},
  alarms:{onAlarm:event},action:{onClicked:event},permissions:{contains:async()=>true},
  tabs:{create:()=>{opened++;throw Error('Unexpected tab')}}
}
globalThis.browser=browser
await import('../SC283/worker.js')
const msg=(type,id)=>handler({type,id},{id:'test'})
const sid='2000000000000000000'
const html=entry=>'<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{pageData:{timeline:{entry}}}}})+'</script>'
let offline=false,empty=false,layout=false,throttle=false
globalThis.fetch=async (address,opts)=>{
  calls.push(address)
  assert.equal(opts.credentials,'omit')
  if(offline)throw Error('offline')
  const url=new URL(address)
  if(url.hostname==='api.fxtwitter.com'){
    if(url.pathname.endsWith('/statuses'))return Response.json({code:200,results:[]})
    if(url.pathname.endsWith('/reposts')){
      const results=url.pathname.includes('/2135540902147789029/')?[{screen_name:'reina_kondo'}]:[]
      return Response.json({code:200,results,cursor:{}})
    }
    const [,screen_name,,id]=url.pathname.split('/')
    return new Response(JSON.stringify({tweet:{id,author:{screen_name},text:'complete',created_timestamp:Math.floor(Date.now()/1000)-4000}}))
  }
  if(throttle)return new Response('',{status:429})
  const q=url.searchParams.get('p')
  if(layout)return new Response('layout changed')
  const rows=empty||q.startsWith('@')?[]:[{screenName:q.slice(3),id:sid,displayText:'public',createdAt:Math.floor(Date.now()/1000)-600}]
  if(q==='id:lantis_imasSC'&&!empty)rows.push({id:'2135540902147789029',screenName:'lantis_imasSC',displayText:'OVERLAY OF HOPES',rtCount:20,createdAt:Math.floor(Date.now()/1000)-4000})
  return new Response(html(rows))
}
test('concurrent callers join one scan and overlapping members cannot overwrite each other',async()=>{
  const r=await Promise.all([msg('member',p.id),msg('member',p.id),msg('member',official.id)])
  assert.deepEqual(r.map(x=>x.count),[1,1,1])
  assert.equal(calls.filter(url=>url.includes("search.yahoo")&&(url.includes(p.handle)||url.includes(official.handle))).length,4);assert.equal(store.feeds[p.id].length,1);assert.equal(store.feeds[official.id].length,1)
  assert.equal(store['seen:'+p.id],undefined)
})
test('offline, empty and layout errors have distinct states and retain successful data',async()=>{
  const time=store.feedInfo.times[p.id]
  offline=true;assert.equal((await msg('member',p.id)).status,'error')
  offline=false;empty=true;assert.equal((await msg('member',p.id)).status,'empty')
  empty=false;layout=true;assert.equal((await msg('member',p.id)).status,'layout')
  layout=false;assert.equal(store.feedInfo.times[p.id],time)
  assert.equal(store.feeds[p.id][0].id,sid)
})
test('disabled auto sync makes no social requests, manual pull still works',async()=>{
  store.autoFeed=false
  const n=calls.length
  assert.equal((await msg('home')).paused,true)
  assert.equal((await msg('feed')).paused,true)
  await msg('autoMember',p.id)
  await msg('details',{member:p.id,kind:'reply'})
  await msg('reposts')
  assert.equal(calls.length,n)
  assert.equal((await msg('followed')).count,1)
  store.autoFeed=true
})
test('manual link verifies the repost before fetching a different author and can return posts outside the 60 item limit',async()=>{
  const before=calls.length
  assert.equal((await msg('permalink',{member:p.id,url:'https://x.com/wrong/status/'+sid})).count,0)
  assert.equal(calls.length,before+1);assert.match(calls.at(-1),/reposts$/)
  store.feeds[p.id]=Array.from({length:60},(_,i)=>({...store.feeds[p.id][0],id:String(BigInt(sid)+BigInt(i+1))}))
  const result=await msg('permalink',{member:p.id,url:'https://x.com/'+p.handle+'/status/'+sid})
  assert.equal(result.row.id,sid)
  assert.ok(!store.feeds[p.id].some(t=>t.id===sid))
})
test('one independent roster scan gets album reposts without any browser tabs',async()=>{
  const k='KazanoHiori'
  assert.equal(store.feeds[k][0].author,'lantis_imasSC')
  assert.equal(store.feeds[k][0].repostBy,'reina_kondo')
  const r=await msg('permalink',{member:k,url:'https://x.com/lantis_imasSC/status/2135540902147789029'})
  assert.equal(r.row.member,k)
  assert.equal(r.row.repostBy,'reina_kondo')
  assert.equal(store.feeds[k].length,1)
  assert.equal(opened,0)
  assert.ok(calls.every(u=>!u.startsWith('https://x.com')))
})
test('recent repost checks do not suppress member timeline refreshes',async()=>{
  for(const x of profiles)store.feedInfo.sources[x.id]={yahoo:{at:Date.now()}}
  delete store.feedInfo.sources[official.id].yahoo
  const home=await msg('home')
  assert.equal(home.checked,1)
  assert.equal(opened,0)
})
test('HTTP 429 survives a background restart and only delays the affected host',async()=>{
  throttle=true
  assert.equal((await msg('member',p.id)).status,'limit')
  const n=calls.filter(x=>x.includes('search.yahoo')).length
  assert.equal((await msg('member',p.id)).status,'limit')
  assert.equal(calls.filter(x=>x.includes('search.yahoo')).length,n)
  assert.ok(session.httpCooldowns['search.yahoo.co.jp']>Date.now())
  assert.equal(store.httpCooldowns,undefined)
  throttle=false
  const next=calls.length
  await import('../SC283/worker.js?restart')
  assert.equal((await msg('member',p.id)).status,'limit')
  assert.equal(calls.filter(x=>x.includes('search.yahoo')).length,n)
  assert.ok(calls.length>next)
  assert.match(calls.at(-1),/api.fxtwitter.com/)
})
