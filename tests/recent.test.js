import test from 'node:test'
import assert from 'node:assert/strict'
import {markRead,entryKey,unread,upgradeRead,isRecent,RECENT_MS} from '../SC283/feed.js'
import {History} from '../SC283/history.js'
import {profiles} from '../SC283/cast.js'

const now=Date.now(),day=86400000,p=profiles.find(x=>x.id==='KazanoHiori')
const make=(n,age=1000,extra={})=>({id:String(2100000000000000000n+BigInt(n)),member:p.id,author:p.handle,time:now-age,text:'post',...extra})
test('all read covers late originals, replies, quotes, and old reposts but preserves later activity',()=>{
  const one=make(1),seen=markRead([one],undefined,[entryKey(one)],now)
  for(const ext of [{},{parentId:one.id},{quote:one},{repostBy:p.handle,observedAt:now+1,orderAt:now+1}]){
    assert.equal(unread(make(2,1000,ext),seen),false)
    assert.equal(unread(make(2,-1000,ext),seen),true)
  }
  const original=make(3,35*day,{repostBy:p.handle,repostedAt:now+5000})
  assert.ok(isRecent(original,now)&&unread(original,seen))
  const later=markRead([original],seen,[entryKey(original)])
  assert.equal(later.through,now)
  assert.equal(unread(original,later),false)
  assert.equal(unread(make(1),later),false)
  assert.equal(unread(make(4,0),later),false)
  assert.equal(unread(make(5,-1,{historyOnly:true})),false)
})
test('regular reading does not silence other posts, old read lists migrate only when complete',()=>{
  const rows=[make(11),make(12,4000)]
  const partial=markRead(rows,undefined,[entryKey(rows[0])])
  assert.equal(upgradeRead(rows,partial),partial)
  assert.ok(unread(rows[1],partial))
  const migrated=upgradeRead(rows,rows.map(entryKey))
  assert.equal(migrated.through,now-1000)
  assert.ok(unread(make(13,20),migrated))
  assert.equal(unread(make(14,3000),migrated),false)
  assert.ok(markRead([],undefined,[],now).through===now)
})
test('a page crossing the date cutoff is reachable, deduplicated and isolated on close',()=>{
  const recent=make(20),old=make(21,RECENT_MS+2)
  const state={feeds:{[p.id]:[recent,old]},['timeline:'+p.id]:{head:[entryKey(recent),entryKey(old)],latest:now,cursor:'p2',route:1}}
  const h=new History(),start=h.position(state,p.id,now)
  assert.deepEqual(start,{route:1})
  assert.deepEqual(h.list(state,[p.id],now),[recent])
  h.append(start,{rows:[recent,old],next:{cursor:'p2'}})
  h.append(h.next,{rows:[old,make(22,RECENT_MS*2)],next:null})
  assert.deepEqual(h.list(state,[p.id],now).map(r=>r.id),[recent.id,old.id,make(22).id])
  assert.ok(!unread(h.list(state,[p.id],now)[1]))
  assert.deepEqual(new History().list(state,[p.id],now),[recent])
  assert.equal(h.position(state,p.id,now),null)
  assert.equal(state['timeline:'+p.id].cursor,'p2')
})
test('worker refresh and alarms fetch no history, each explicit request returns just one page and never stores it',async()=>{
  const event={addListener(){}}
  const store={prefs:{lead:p.id,following:[p.id]},['seen:'+p.id]:{through:now,keys:[]}}
  const sessions={}
  const area=obj=>({
    get:async keys=>structuredClone(Object.fromEntries([keys].flat().map(k=>[k,obj[k]]))),
    set:async patch=>Object.assign(obj,structuredClone(patch))
  })
  let handle
  globalThis.browser={storage:{onChanged:event,local:area(store),session:area(sessions)},runtime:{id:'fixture',onInstalled:event,onStartup:event,onMessage:{addListener:f=>handle=f}},alarms:{onAlarm:event},action:{onClicked:event}}
  const message=(type,id)=>handle({type,id},{id:'fixture'})
  const cursors=[]
  const raw=(i,days)=>({id:make(i).id,author:{screen_name:p.handle,id:p.uid},created_timestamp:(now-days*day)/1000,text:'row '+i})
  const html='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{pageData:{timeline:{entry:[]}}}}})+'</script>'
  globalThis.fetch=async address=>{
    const u=new URL(address)
    if(u.hostname==='search.yahoo.co.jp')return new Response(html)
    assert.equal(u.hostname,'api.fxtwitter.com')
    if(u.pathname.endsWith('/reposts'))return Response.json({code:200,results:[]})
    const cur=u.searchParams.get('cursor')
    cursors.push(cur)
    const results=cur?Array.from({length:20},(_,i)=>raw(100+i,32+i)):[raw(1,1),raw(2,3),raw(3,34)]
    return Response.json({code:200,results,cursor:{bottom:cur?'3':'2'}})
  }
  await import('../SC283/worker.js')
  const result=await message('member',p.id)
  assert.equal(result.fresh,0)
  assert.equal(store.feeds[p.id].length,2)
  assert.deepEqual(cursors,[null])
  await message('autoMember',p.id)
  assert.deepEqual(cursors,[null,null])
  // A worker alarm may refresh current items for other accounts. It must
  // never follow the history cursor, even when there are no replies.
  await message('feed')
  assert.ok(cursors.every(v=>v===null))
  cursors.length=0
  const before=structuredClone(store)
  const request={member:p.id,kind:'all',position:{cursor:'2'}}
  assert.ok((await message('earlier',request)).paused)
  assert.deepEqual(cursors,[])
  const [first,duplicate]=await Promise.all([message('earlier',{...request,manual:true}),message('earlier',{...request,manual:true})])
  assert.equal(first.rows.length,20)
  assert.deepEqual(first,duplicate)
  assert.equal(first.next.cursor,'3')
  assert.ok(first.rows.every(t=>t.historyOnly&&!unread(t)))
  assert.deepEqual(cursors,['2'])
  assert.deepEqual(store,before)
  assert.ok(sessions['references:'+p.id].length===20)
})
