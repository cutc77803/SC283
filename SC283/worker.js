import {indexKey,updateIndex} from './catalog.js'
import {attachChanges,scheduleRows} from './changes.js'
import {fetchGuide,exclusions} from './programs.js'
import {cast,official,profiles} from './cast.js'
import {publisher} from './channel.js'
import {today,combine,tweet,parseShared,addDays} from './model.js'
import {livePages,parseLive,parseLantis,lantis,parseActor,actorUrl,mergeEvents,replyIds,original,radioStations,radioUrl,parseRadio} from './sources.js'

const db=chrome.storage.local
const legacy='http://103.109.23.45:8115/TwitterController/getTwitterContent'
const sleep=n=>new Promise(r=>setTimeout(r,n))
const jobs=new Map()
function single(name,fn) {
  if(!jobs.has(name))jobs.set(name,fn().finally(()=>jobs.delete(name)))
  return jobs.get(name)
}
async function get(url,options={}) {
  const response=await fetch(url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(14000),redirect:'error',...options})
  if(!response.ok)throw Error('HTTP '+response.status)
  const raw=await response.text()
  if(raw.length>4_000_000)throw Error('文件过大')
  return raw
}
async function pool(tasks,limit=2) {
  let i=0
  const output=[]
  await Promise.all(Array.from({length:limit},async()=>{
    while(i<tasks.length){
      const pos=i++
      try {output[pos]=await tasks[pos]()}catch {output[pos]=null}
      if(i<tasks.length)await sleep(600)
    }
  }))
  return output
}
async function actorEvents(p){
  const base=actorUrl(p),items=[]
  for(let page=1;page<=5;page++){
    const suffix=page===1?'':'?actor_id='+p.actor+'&limit=20&page='+page
    const chunk=parseActor(await get(base+suffix),p)
    if(page>1&&chunk[0]?.id===items[0]?.id)break
    items.push(...chunk)
    if(chunk.length<20||chunk.at(-1).date<addDays(today(),-28))break
    await sleep(700)
  }
  return items
}
async function calendar() {
  const {schedule,remote=''}=await db.get(['schedule','remote'])
  const previous=schedule?.events||(await (await fetch('snapshot.json')).json()).events
  const now=Date.now()
  await db.set({calendarCheck:now})
  const officialJobs=livePages.map(plan=>async()=>{
    const info=await get(plan.url)
    return parseLive(plan,info,plan.castUrl?await get(plan.castUrl):info)
  })
  officialJobs.push(async()=>parseLantis(await get(lantis)))
  const stations=Object.keys(radioStations)
  const radioJobs=stations.map(code=>async()=>parseRadio(await get(radioUrl(code)),code))
  const tasks=cast.map(p=>()=>actorEvents(p))
  const [primary,batches,radio,guide]=await Promise.all([pool(officialJobs),pool(tasks),pool(radioJobs,1),fetchGuide(get,schedule?.episodes)])
  const failures=[...radio.flatMap((r,i)=>r?[]:[radioStations[stations[i]]]),...primary.flatMap((v,i)=>v?[]:[livePages[i]?.title||'Lantis']),...batches.flatMap((v,i)=>v?[]:[cast[i].name])]
  if(guide.incomplete)failures.push('Guide')
  const all=[...primary,...batches,...radio].filter(Boolean)
  // Discard withdrawn future listings only if the relevant pages loaded and cover that day.
  const retained=previous.filter(e=>{
    if(e.source==='radio'&&e.date>=today()){
      const i=stations.indexOf(e.id.split(':')[1])
      const at=e.id.split(':')[2]
      if(radio[i]?.slots?.some(s=>s.start<=at&&at<s.end))return false
    }
    if(e.source!=='community'||e.date<today())return true
    return !e.cast.every(id=>{
      const list=batches[cast.findIndex(p=>p.id===id)]
      return list?.length&&list.at(-1).date<=e.date
    })
  })
  const events=all.length?mergeEvents(all,retained):previous
  // A failed actor page is not evidence that a performer has left a multi-cast event.
  if(batches.some(v=>!v)){
    const failed=new Set(cast.filter((c,i)=>!batches[i]).map(c=>c.id))
    const active=new Map(previous.filter(e=>e.source==='community').map(e=>[e.id,e]))
    for(const e of events)if(active.has(e.id)){
      const uncertain=active.get(e.id).cast.filter(id=>failed.has(id))
      if(uncertain.length)e.cast=[...new Set([...e.cast,...uncertain])]
    }
  }
  const checked=Date.now()
  const offAir=exclusions(guide.episodes,Object.fromEntries(stations.map((s,i)=>[s,radio[i]])),schedule?.offAir)
  const result={events,offAir,episodes:guide.episodes,failures,checked,success:all.length?checked:schedule?.success,primary:primary.filter(Boolean).length,radio:radio.filter(Boolean).length,actors:batches.filter(Boolean).length}
  const before=schedule?.events?scheduleRows(schedule):null
  await db.set(await attachChanges(db,{schedule:result},before,scheduleRows(result),offAir))
  if(remote)await shared(remote).catch(()=>{})
  if(publisher&&publisher!==remote){
    try{
      const curated=parseShared(JSON.parse(await get(publisher))).map(e=>({...e,id:'publisher:'+e.id}))
      await db.set(await attachChanges(db,{curated,curatedAt:Date.now(),curatedError:''},(await db.get('curated')).curated,curated))
    }catch(e){await db.set({curatedError:e.message})}
  }
  return {guide:!guide.incomplete,actors:result.actors,primary:result.primary,radio:result.radio}
}
async function shared(remote) {
  try {
    if(!remote.startsWith('https://'))throw Error('订阅需要 HTTPS')
    const events=parseShared(JSON.parse(await get(remote)))
    const current=await db.get(['remote','subscription'])
    if(current.remote===remote)await db.set(await attachChanges(db,{subscription:{events,at:Date.now(),remote},sharedError:''},current.subscription?.remote===remote?current.subscription.events:null,events))
    return {count:events.length}
  }catch(error){
    if((await db.get('remote')).remote===remote)await db.set({sharedError:error.message})
    throw error
  }
}
async function officialTweets(old,legacyRows,known) {
  const already=new Set([...(old['283']||[]).map(t=>t.id),...known])
  const candidates=[]
  const yahoo='https://search.yahoo.co.jp/realtime/search?p=%40shinyc_official&ei=UTF-8'
  const ids=await get(yahoo).then(replyIds).catch(()=>[])
  for(const id of ids)if(!already.has(id))candidates.push({id,author:official.handle})
  for(const t of legacyRows)if(t.text.includes('(@shinyc_official)')&&!already.has(t.id))candidates.push({id:t.id,author:t.author,quote:true})
  const results=await pool(candidates.slice(0,7).map(c=>async()=>{
    const data=JSON.parse(await get('https://api.fxtwitter.com/'+c.author+'/status/'+c.id))
    const t=original(c.quote?{tweet:data.tweet?.quote}:data)
    if(data.code===200)known.unshift(c.id)
    return t
  }))
  return {rows:results.filter(Boolean),ok:results.some(Boolean)||ids.some(id=>old['283']?.some(t=>t.id===id))}
}
// Search results are replies, never display them as the performer's own posts.
function memberPosts(p){
  return single('member:'+p.id,async()=>{
    const url='https://search.yahoo.co.jp/realtime/search?p=%40'+encodeURIComponent(p.handle)+'&ei=UTF-8'
    const ids=replyIds(await get(url),p).map(String).sort((a,b)=>b.length-a.length||b.localeCompare(a))
    const cached=(await db.get('feeds')).feeds?.[p.id]||[]
    const recent=ids.slice(0,5)
    const rows=await pool(recent.filter(id=>!cached.some(t=>t.id===id)).map(id=>async()=>{
      const body=JSON.parse(await get('https://api.fxtwitter.com/'+p.handle+'/status/'+id))
      const t=original(body,p)
      if(t?.id===id)return t
    }))
    return {rows:rows.filter(Boolean),ok:rows.some(Boolean)||cached.some(t=>recent.includes(t.id))}
  })
}
// Serialize storage merges so that a manual refresh during a scheduled sync
// cannot discard either result or overwrite another account's status.
let writing=Promise.resolve()
function savePosts(rows,checked,ok,extra={}){
  const job=writing.then(async()=>{
    const {feeds={},feedInfo={}}=await db.get(['feeds','feedInfo'])
    const next=combine(feeds,rows),at=Date.now(),times={...feedInfo.times}
    for(const id of ok)times[id]=at
    const current=[...new Set([...(feedInfo.ok||[]).filter(id=>!checked.includes(id)),...ok])]
    const positions=await db.get(ok.map(id=>'seen:'+id))
    const initial={}
    for(const id of ok)if(next[id]?.length&&!positions['seen:'+id])initial['seen:'+id]=next[id][0].id
    await db.set({...extra,...initial,feeds:next,feedInfo:{at,ok:current,times}})
    return {count:ok.length}
  })
  writing=job.catch(()=>{})
  return job
}
async function refreshMember(id){
  const p=cast.find(item=>item.id===id)
  if(!p)throw Error('Unknown member')
  const result=await memberPosts(p).catch(()=>({rows:[],ok:false}))
  return savePosts(result.rows,[id],result.ok?[id]:[])
}
async function updateFeed() {
  const {feeds={},known=[],feedCursor=0,useLegacy=true}=await db.get(['feeds','known','feedCursor','useLegacy'])
  await db.set({feedCheck:Date.now()})
  let incoming=[]
  if(useLegacy)try {
    const raw=JSON.parse(await get(legacy,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({members:profiles.map(p=>p.handle.toLowerCase())})}))
    incoming=raw.flatMap(t=>{try{return tweet(t)||[]}catch{return []}})
  }catch{}
  // Publish the batch immediately, without waiting for the official HTTPS lookup.
  if(incoming.length){
    if((await db.get('useLegacy')).useLegacy===false)return {count:0}
    const received=[...new Set(incoming.map(t=>t.member))]
    await savePosts(incoming,received,received)
  }
  const result=await officialTweets(feeds,incoming,known)
  incoming.push(...result.rows)
  if(useLegacy&&(await db.get('useLegacy')).useLegacy===false)return {count:0}
  const ok=[...new Set(incoming.map(t=>t.member))]
  if(result.ok&&!ok.includes('283'))ok.push('283')
  const checked=useLegacy?profiles.map(p=>p.id):['283']
  const batch=Array.from({length:4},(_,i)=>cast[(feedCursor+i)%cast.length]).filter(p=>!ok.includes(p.id))
  const results=await pool(batch.map(p=>()=>memberPosts(p)))
  batch.forEach((p,i)=>{
    checked.push(p.id)
    if(results[i]?.ok){ok.push(p.id);incoming.push(...results[i].rows)}
  })
  if(useLegacy&&(await db.get('useLegacy')).useLegacy===false)return {count:0}
  return savePosts(incoming,checked,ok,{known:known.slice(0,250),feedCursor:(feedCursor+4)%cast.length})
}
const syncCalendar=()=>single('calendar',calendar)
const syncFeed=()=>single('feed',updateFeed)
function refreshCards(){
  return single('gallery',async()=>{
    const extra=(await db.get(indexKey))[indexKey]
    const base=await (await fetch(chrome.runtime.getURL('cards.json'))).json()
    const rows=await updateIndex(base,extra?.rows||[])
    await db.set({[indexKey]:{rows,at:Date.now()}})
    return rows
  })
}
async function maintain(forceFeed=false) {
  if(forceFeed||!await chrome.alarms.get('updates'))await chrome.alarms.create('updates',{periodInMinutes:15})
  const {calendarCheck=0,feedCheck=0,schedule,feedInfo}=await db.get(['calendarCheck','feedCheck','schedule','feedInfo'])
  const now=Date.now()
  const retry=schedule?.failures?.length && now-calendarCheck>=3600000
  const day=t=>new Date(t+32400000).toISOString().slice(0,10)
  // An interrupted run has a start time but no matching completion. single() joins active runs.
  const due=!schedule?.offAir||now-calendarCheck>=7200000||!schedule?.episodes||day(calendarCheck)!==today()||retry||!schedule?.checked||schedule.checked<calendarCheck
  const feedDue=forceFeed||now-feedCheck>=14*60000||!feedInfo?.at||feedInfo.at<feedCheck
  const index=(await db.get(indexKey))[indexKey]
  const galleryDue=now-(index?.at||0)>=3600000
  await Promise.allSettled([galleryDue?refreshCards():null,due?syncCalendar():null,feedDue?syncFeed():null])
}
chrome.runtime.onStartup.addListener(()=>maintain(true))
chrome.runtime.onInstalled.addListener(()=>maintain(true))
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='updates')maintain()})
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:chrome.runtime.getURL('newtab.html#calendar')}))
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return
  const handler={gallery:refreshCards,calendar:syncCalendar,feed:syncFeed,member:()=>refreshMember(msg.id),check:maintain,shared:async()=>shared((await db.get('remote')).remote)}
  if(Object.hasOwn(handler,msg.type)){
    handler[msg.type]().then(r=>reply(r||{ok:true}),e=>reply({error:e.message}))
    return true
  }
})
