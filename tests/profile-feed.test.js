import test from 'node:test'
import assert from 'node:assert/strict'
import {profiles} from '../SC283/cast.js'
import {profilePage,latestPage,historyPage,fetchPage,recoverChain} from '../SC283/profile-feed.js'
import {History} from '../SC283/history.js'
import {combine,kinds,unread,entryKey,isRecent,noticeTime} from '../SC283/feed.js'

const now=Date.now(),p=profiles[1],a={id:p.uid,screen_name:p.handle}
const other={id:'100',screen_name:'Other_Account'}
const tweet=(n,author=a)=>({author,id:String(2100000000000000000n+BigInt(n)),text:'post '+n,created_timestamp:1680000000+n})
const data=(results,bottom=null)=>({code:200,results,cursor:{bottom}})
test('all 29 profiles accept a previously unknown original only when the reposter matches',()=>{
  assert.equal(new Set(profiles.map(x=>x.uid)).size,29)
  for(const owner of profiles){
    const via={id:owner.uid,screen_name:owner.handle.toUpperCase()}
    const r=profilePage(data([{...tweet(1,other),reposted_by:via},tweet(2,other),
      {...tweet(3,via),reposted_by:other},{...tweet(4,other),reposted_by:{...via,id:'1'}}]),owner,now)
    assert.deepEqual(r.rows.map(t=>[t.author,t.repostBy,t.member]),[['Other_Account',owner.handle,owner.id]])
  }
})
test('parent status field, self repost, quoted original and ordinary post keep independent identities',()=>{
  const row={...tweet(10),quote:tweet(1,other),replying_to:{screen_name:other.screen_name,status:tweet(4).id}}
  const {rows}=profilePage(data([row,{...row,reposted_by:a},tweet(4,other)]),p)
  assert.equal(rows.length,2)
  assert.deepEqual(kinds(rows[0]),['reply','quote'])
  assert.equal(rows[0].target,other.screen_name)
  assert.equal(rows[1].repostBy,p.handle)
  assert.equal(rows[1].quote.author,other.screen_name)
})
test('fallback by public numeric id and pagination never changes the host, 429 ends retries',async()=>{
  const calls=[]
  const r=await fetchPage(p,async url=>{
    calls.push(new URL(url))
    if(calls.length===1)throw Error('HTTP 404')
    return JSON.stringify(data([tweet(4)]))
  },{cursor:'123&cursor=bad'})
  assert.equal(r.route,1)
  assert.equal(calls[1].searchParams.get('cursor'),'123&cursor=bad')
  assert.equal(calls[1].pathname,'/2/profile/id:'+p.uid+'/statuses')
  let tries=0
  await assert.rejects(fetchPage(p,async()=>{tries++;throw Error('HTTP 429')}))
  assert.equal(tries,1)
})
test('history moves by one page on request, retries without advancing, and stops on cyclic cursors',async()=>{
  const session=new History(),calls=[]
  const get=async url=>{
    const n=Number(new URL(url).searchParams.get('cursor')||1)
    calls.push(n)
    return JSON.stringify(data([{...tweet(10-n,other),reposted_by:a}],String(n===3?2:n+1)))
  }
  const result=await latestPage(p,get,{cursor:'9',depth:8},now)
  assert.deepEqual(calls,[1])
  assert.equal(result.state.cursor,'2')
  const position={cursor:'2'}
  await assert.rejects(historyPage(p,async()=>{throw Error('offline')},position))
  assert.equal(session.next,undefined)
  session.append(position,await historyPage(p,get,position))
  assert.equal(session.next.cursor,'3')
  session.append(session.next,await historyPage(p,get,session.next))
  assert.equal(session.next,null)
  assert.deepEqual(calls,[1,2,3])
  const t=result.rows.at(-1)
  const merged=combine(combine({},[t]),[{...t,observedAt:now+10000,orderAt:now}])
  assert.equal(merged[p.id][0].observedAt,t.observedAt)
  assert.equal(merged[p.id][0].orderAt,t.orderAt)
})
test('an active account with 200 new originals retains sparse older replies, quotes and reposts',()=>{
  const sparse=[{...tweet(1),reposted_by:a},{...tweet(2),replying_to:{screen_name:other.screen_name,status:tweet(1).id}},{...tweet(3),quote:tweet(1,other)}]
  const feeds=combine({},profilePage(data([...Array.from({length:200},(_,i)=>tweet(300-i)),...sparse]),p).rows)
  assert.equal(feeds[p.id].length,60)
  for(const kind of ['repost','reply','quote'])assert.ok(feeds[p.id].some(t=>kinds(t).includes(kind)))
})

test('gaps in a self-reply chain are verified and a mismatched author is ignored',async()=>{
  const make=n=>({member:p.id,author:p.handle,id:tweet(n).id,parentId:tweet(n-1).id,target:p.handle})
  const rows=await recoverChain(p,[make(4)],[make(1)],async(_,id)=>id===tweet(3).id?make(3):make(2))
  assert.deepEqual(rows.map(r=>r.id),[tweet(3).id,tweet(2).id])
  assert.deepEqual(await recoverChain(p,[make(4)],[],async()=>({...make(3),author:'Other'})),[])
  assert.deepEqual(await recoverChain(p,[make(4)],[],async()=>make(2)),[])
})

test('a head refresh never follows the previous cursor even if all latest posts changed',async()=>{
  const log=[]
  const get=async url=>{
    log.push(new URL(url).searchParams.get('cursor'))
    return JSON.stringify(data([tweet(40),tweet(39)],'second'))
  }
  const state={head:['p:'+tweet(37).id],cursor:'deep',started:now-60000,depth:12}
  const check=await latestPage(p,get,state,now)
  assert.deepEqual(log,[null])
  assert.equal(check.state.cursor,'second')
  assert.equal(check.rows.length,2)
})
test('a confirmed new repost of old material alerts, an older discovery does not',async()=>{
  const first=tweet(10)
  first.created_timestamp=Math.floor(now/1000)-3600
  const repost={...tweet(3,other),reposted_by:a}
  const prev={head:['p:'+first.id],latest:now-2000}
  const read={through:now-1000,keys:[]}
  const load=rows=>latestPage(p,async()=>JSON.stringify(data(rows)),prev,now)
  const earlier=(await load([first,repost])).rows[1]
  assert.ok(!unread(earlier,read))
  assert.ok(!isRecent(earlier,now))
  const newer=(await load([repost,first])).rows[0]
  assert.ok(isRecent(newer,now)&&unread(newer,read))
  assert.equal(noticeTime(newer),now)
  assert.equal(entryKey(newer),'r:'+repost.id)
})

test('a later page fills another account’s reply context without a nested thread or mutation',()=>{
  const child={member:p.id,author:p.handle,id:'2',parentId:'1',target:'Original'}
  const parent={member:'other',author:'original',id:'1',text:'source',verified:true,parent:child}
  const before={[p.id]:[child]}
  const next=combine(before,[parent])
  assert.equal(next[p.id][0].parent.text,'source')
  assert.equal(next[p.id][0].parent.parent,undefined)
  assert.equal(before[p.id][0].parent,undefined)
  assert.equal(combine(before,[{...parent,author:'impostor'}])[p.id][0].parent,undefined)
  assert.equal(combine(before,[{...parent,verified:false}])[p.id][0].parent,undefined)
})

test('the secondary detail page supplies only the missing parent with matching ID and author',async()=>{
  const {enrichPost}=await import('../SC283/social.js')
  const item={id:tweet(77).id,author:p.handle,parentId:tweet(76).id,target:'Other_Account'}
  const source=author=>async url=>{
    if(url.includes('api.fxtwitter.com'))throw Error('HTTP 503')
    const entry=[tweet(75,other),tweet(76,author)]
    return '<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{pageData:{timeline:{entry}}}}})+'</script>'
  }
  await enrichPost(item,source(a))
  assert.ok(!item.parent)
  await enrichPost(item,source(other))
  assert.equal(item.parent.id,item.parentId)
  assert.equal(item.parent.author,item.target)
})
