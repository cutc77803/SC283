import {retireSubscriptions} from './retire.js'
import {calendarBase} from './announcements.js'
import {scanStreams,withStreams,adjustLineup} from './streams.js'
import {latestPage,historyPage,recoverChain} from './profile-feed.js'
import {api,hostCooldowns} from './platform.js'
import {publications,relatedPublications,profileURL,publicationRows,asRepost,listReposts,original,planReposts,checkCandidate} from './reposts.js'
import {newest,entryKey,combine,fitCache,kinds,hasMedia,isRecent,unread,upgradeRead,RECENT_MS,PAGE_SIZE} from "./feed.js"
import {interactions,idOK,authorOK,statusLink,verifiedPost,parseAccount,needsDetail,enrichPost} from './social.js'
import {indexKey,updateIndex} from './catalog.js'
import {attachChanges,scheduleRows} from './changes.js'
import {fetchGuide,exclusions,finaleDates} from './programs.js'
import {cast,official,profiles} from './cast.js'
import {today,addDays} from './model.js'
import {livePages,parseLive,parseLantis,lantis,parseActor,actorUrl,mergeEvents,replyIds,radioStations,radioUrl,parseRadio} from './sources.js'

const db=api.storage.local
const retirement=retireSubscriptions(api).catch(err=>console.warn('Calendar migration',err.name))
const sleep=n=>new Promise(r=>setTimeout(r,n))
const jobs=new Map()
function single(name,fn) {
  if(!jobs.has(name))jobs.set(name,fn().finally(()=>jobs.delete(name)))
  return jobs.get(name)
}
const throttled=hostCooldowns(api.storage.session)
async function get(url,options={}) {
  const host=new URL(url).host
  if(await throttled.blocked(host))throw Error('HTTP 429')
  const response=await fetch(url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(14000),redirect:'error',...options})
  if(response.status===429)await throttled.defer(host,response.headers.get('Retry-After'))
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
    if(page>1&&chunk.some(row=>items.some(prev=>prev.id===row.id)))throw Error('活动分页重复')
    items.push(...chunk)
    if(chunk.length<20||chunk.at(-1).date<addDays(today(),-28))break
    await sleep(700)
  }
  return items
}
async function calendar() {
  const {schedule}=await db.get('schedule')
  const snapshot=await (await fetch('snapshot.json')).json()
  const previous=calendarBase(schedule,snapshot)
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
  const missing={}
  const listed=new Set(batches.flatMap(rows=>rows?.map(e=>e.id)||[]))
  const retained=previous.filter(e=>{
    if(e.source==='radio'&&e.date>=today()){
      const i=stations.indexOf(e.id.split(':')[1])
      const at=e.id.split(':')[2]
      if(radio[i]?.slots?.some(s=>s.start<=at&&at<s.end))return false
    }
    if(e.source!=='community'||e.date<today())return true
    if(listed.has(e.id))return false
    const covered=e.cast.length&&e.cast.every(id=>{
      const list=batches[cast.findIndex(p=>p.id===id)]
      return list?.length&&list.at(-1).date<=e.date
    })
    // A transient gap or shifted page boundary is not a withdrawal.
    if(!covered)return true
    const first=schedule?.missing?.[e.id]||now
    if(now-first<10*60000){missing[e.id]=first;return true}
    return false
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
  const finales=finaleDates(events,guide.episodes,schedule?.finales)
  const result={events,missing,offAir,finales,bundle:snapshot.bundle,episodes:guide.episodes,failures,checked,success:all.length?checked:schedule?.success,primary:primary.filter(Boolean).length,radio:radio.filter(Boolean).length,actors:batches.filter(Boolean).length}
  await commitCalendar({schedule:result},snapshot,offAir)
  return {guide:!guide.incomplete,actors:result.actors,primary:result.primary,radio:result.radio,failures,
    byActor:Object.fromEntries(cast.map((p,i)=>[p.id,batches[i]?.length??null]))}
}
// Merge overlapping updates under one lock.
const autoEnabled=async()=>(await db.get('autoFeed')).autoFeed!==false
const autoMember=async(id,overview=false)=>await autoEnabled()?refreshMember(id,false,overview):null
const ordered=prefs=>[...new Set([prefs.lead,official.id,...prefs.following||[],...cast.map(p=>p.id)])]
  .map(id=>profiles.find(p=>p.id===id)).filter(Boolean)
const rotate=(list,start,n)=>Array.from({length:Math.min(n,list.length)},(_,i)=>list[(start+i)%list.length])
const byKey=rows=>new Map((rows||[]).map(t=>[entryKey(t),t]))
function savePosts(rows,source='',checked=[],status='ok',byMember){
  return navigator.locks.request('sc283-feed',async()=>{
    const at=Date.now(),patch={}
    rows=rows.filter(t=>isRecent(t,at))
    const ids=[...new Set(rows.map(t=>t.member))]
    const data=await db.get(rows.length?['feeds','feedInfo',...ids.map(id=>'seen:'+id)]:'feedInfo')
    const {feeds={},feedInfo={}}=data
    let fresh=0
    if(rows.length){
      const base={...feeds}
      for(const id of ids)base[id]=(feeds[id]||[]).filter(t=>isRecent(t,at))
      const next=combine(base,rows)
      let changed=false
      for(const id of Object.keys(next)){
        if(next[id]===feeds[id])continue
        if(JSON.stringify(next[id])===JSON.stringify(feeds[id]))continue
        changed=true
        const before=byKey(feeds[id])
        const added=next[id].filter(t=>!before.has(entryKey(t))&&unread(t,data['seen:'+id])).length
        fresh+=added
        if(byMember&&added)byMember[id]=(byMember[id]||0)+added
      }
      if(changed)patch.feeds=fitCache(next,5700000)
    }
    if(checked.length){
      const times={...feedInfo.times},sources={...feedInfo.sources}
      for(const id of checked){
        const records={...sources[id]}
        const count=rows.filter(t=>t.member===id).length
        records[source]={at,status:count?status:status==='ok'?'empty':status,count}
        if(count)times[id]=at
        sources[id]=records
      }
      const ok=profiles.filter(p=>Object.values(sources[p.id]||{}).some(r=>r.count)).map(p=>p.id)
      patch.feedInfo={at,ok,times,sources}
    }
    if(Object.keys(patch).length){
      try{await db.set(patch)}
      catch(e){
        if(!patch.feeds||!/(?:quota|storage.*full)/i.test(e.message))throw e
        patch.feeds=fitCache(patch.feeds,2200000)
        await db.set(patch)
      }
    }
    return fresh
  })
}
async function fillDetails(list,max,active=false){
  const due=list.filter(t=>isRecent(t)&&needsDetail(t)&&(active||Date.now()-(t.tried||0)>1800000))
    .sort((a,b)=>(a.tried||0)-(b.tried||0)||Number(!!(b.replyTo||b.parentId))-Number(!!(a.replyTo||a.parentId))||newest(a,b))
    .slice(0,max)
  const updates=await pool(due.map(t=>()=>single('detail:'+t.member+':'+entryKey(t),async()=>{
    const row=await enrichPost(structuredClone(t),get)
    return {...row,tried:Date.now()}
  })),3)
  if(updates.some(Boolean))await savePosts(updates.filter(Boolean))
}
async function fillPanel({member,kind}){
  if(!await autoEnabled())return {paused:true}
  const {prefs={},feeds={}}=await db.get(['prefs','feeds'])
  const ids=member==='combined'?prefs.following||[]:[member]
  const posts=profiles.filter(p=>ids.includes(p.id)).flatMap(p=>feeds[p.id]||[]).sort(newest)
  const selected=posts.filter(t=>kind==='all'||(kind==='media'?hasMedia(t):kinds(t).includes(kind))||kind==='quote'&&t.checkQuote)
  await fillDetails(selected.slice(0,PAGE_SIZE),6)
}
async function profileUpdates(p,{manual=false}={}){
  const key='timeline:'+p.id
  return navigator.locks.request('sc283-'+key,async()=>{
    if(!manual&&!await autoEnabled())return {paused:true}
    const previous=(await db.get(key))[key]||{}
    try{
      const {rows,state}=await latestPage(p,get,previous)
      const recent=rows.filter(t=>isRecent(t))
      if(recent.some(t=>t.parentId&&t.target?.toLowerCase()===p.handle.toLowerCase())){
        const {feeds={}}=await db.get('feeds')
        recent.push(...await recoverChain(p,recent,feeds[p.id]||[],lookup,2))
      }
      const fresh=await savePosts(recent,'profile',[p.id])
      await db.set({[key]:state})
      return {count:recent.length,fresh}
    }catch(error){
      const status=error.message.includes('429')?'limit':'error'
      await savePosts([],'profile',[p.id],status)
      return {count:0,fresh:0,status,incomplete:true}
    }
  })
}
// Explicit pagination is local to a reader. Never merge history into feeds,
// update last-sync timestamps, or let a second tab advance this panel's cursor.
async function earlier({member,kind,manual,position}){
  const p=profiles.find(x=>x.id===member)
  if(!p||!['all','original','reply','repost','quote','media'].includes(kind))throw Error('Invalid timeline')
  if(manual!==true)return {paused:true}
  const key='history:'+member+':'+(position?.cursor||'')
  return single(key,async()=>{
    const {rows,next}=await historyPage(p,get,position)
    const missing=rows.filter(t=>needsDetail(t)&&(kind==='all'||kinds(t).includes(kind)||kind==='media'&&hasMedia(t)))
    await pool(missing.slice(0,4).map(t=>()=>enrichPost(t,get)))
    if(api.storage.session){
      const key='references:'+member
      await navigator.locks.request(key,async()=>{
        const known=(await api.storage.session.get(key))[key]||[]
        const links=rows.map(t=>t.id+'@'+t.author)
        await api.storage.session.set({[key]:[...new Set([...links,...known])].slice(0,300)})
      })
    }
    return {rows,next}
  })
}
function refreshMember(id,active=false,overview=false){
  const p=profiles.find(p=>p.id===id)
  if(!p)return Promise.reject(Error('Unknown member'))
  const task=single('member:'+id,async()=>{
    const {feeds={},feedInfo={}}=await db.get(['feeds','feedInfo'])
    const old=byKey(feeds[id])
    const direct=profileUpdates(p,{manual:active})
    const url='https://search.yahoo.co.jp/realtime/search?p='
    const yahoo=q=>get(url+encodeURIComponent(q+p.handle)+'&ei=UTF-8')
    const checkMentions=active||Date.now()-(feedInfo.sources?.[id]?.mentions?.at||0)>900000
    const mentions=checkMentions?yahoo('@').then(html=>replyIds(html,p)).catch(()=>null):[]
    let error=''
    const rows=await yahoo('id:').then(html=>parseAccount(html,p)).catch(e=>{
      error=e.message.includes('429')?'limit':e.message.startsWith('Yahoo')?'layout':'error'
      return []
    })
    const fresh=await savePosts(rows,'yahoo',[id],error||'ok')
    const known=byKey(rows),candidates=await mentions
    const ids=(candidates||[]).filter(id=>!old.has('p:'+id)&&!known.has('p:'+id))
      .sort((a,b)=>b.length-a.length||b.localeCompare(a)).slice(0,active?8:3)
    const checks=await pool(ids.map(id=>()=>lookup(p,id)),2)
    const extras=checks.filter(Boolean)
    const incomplete=!candidates||checks.some(t=>t===null)
    const added=checkMentions?await savePosts(extras,'mentions',[id],incomplete?'error':'ok'):0
    const result=await direct
    const available=rows.length||extras.length||result.count
    return {count:available?1:0,fresh:fresh+added+(result.fresh||0),incomplete:incomplete||!!error||!!result.incomplete,
      direct:rows.length,extras:extras.length,profile:result.count||0,status:available?'ok':error||'empty'}
  })
  return task.then(async result=>{
    if(!overview){
      const {feeds={}}=await db.get('feeds')
      await fillDetails(feeds[id]||[],active?6:2,active)
    }
    return result
  })
}
async function lookup(p,id){
  const raw=await get('https://api.fxtwitter.com/'+p.handle+'/status/'+id,{signal:AbortSignal.timeout(7500)})
  const data=JSON.parse(raw)
  if(!data.tweet)throw Error('Missing post')
  return verifiedPost(data.tweet,id,p)
}
const publicDetail=id=>'https://search.yahoo.co.jp/realtime/search/tweet/'+id+'?detail=1&ifr=tl_twdtl&rkf=1'
async function conversation({member,author,id,kind}){
  if(!idOK(id)||!authorOK(author)||!['reply','quote'].includes(kind))throw Error('Invalid thread')
  const {feeds={}}=await db.get('feeds')
  if(!profiles.some(p=>p.id===member))throw Error('Unknown member')
  if(!feeds[member]?.some(t=>t.id===id&&t.author===author)){
    const key='references:'+member
    const refs=await api.storage.session?.get(key)
    if(!refs?.[key]?.includes(id+'@'+author))throw Error('Unknown status')
  }
  return single('thread:'+kind+':'+id,async()=>{
    const url=kind==='reply'?publicDetail(id):'https://search.yahoo.co.jp/realtime/search?p='+
      encodeURIComponent('https://x.com/'+author+'/status/'+id)+'&ei=UTF-8'
    const rows=interactions(await get(url),id,kind)
    return {rows}
  })
}
async function byLink({member,url}){
  const p=profiles.find(c=>c.id===member)
  const ref=statusLink(url)
  if(!p||!ref)return {count:0}
  const {feeds={}}=await db.get('feeds')
  const existing=feeds[member]?.find(t=>t.id===ref.id&&(!ref.author||t.author.toLowerCase()===ref.author.toLowerCase()))
  let row
  const author=ref.author||existing?.author||p.handle
  if(author.toLowerCase()===p.handle.toLowerCase()){
    row=await lookup(p,ref.id).catch(()=>null)
    if(!row){
      const page=await get(publicDetail(ref.id)).catch(()=>null)
      if(page)try{row=parseAccount(page,p).find(t=>t.id===ref.id&&!t.repostBy)}catch{}
    }
  }else{
    let confirmed=!!existing?.repostBy,cursor=''
    for(let i=0;!confirmed&&i<3;i++){
      const page=await listReposts(ref.id,cursor,get).catch(()=>null)
      if(!page)break
      confirmed=page.members.has(p)
      if(!page.cursor||cursor===page.cursor)break
      cursor=page.cursor
    }
    if(confirmed){
      const t=await original(author,ref.id,get).catch(()=>null)
      if(t)row=asRepost(t,p,existing?.observedAt||Date.now())
    }
  }
  row=row||existing
  if(!row)return {count:0}
  if(needsDetail(row))await enrichPost(row,get)
  await savePosts([row])
  return {count:1,postId:row.id,row}
}

// Check each original only once per pass, across every account and open page.
function scanReposts(manual=false,member){
  return single('reposts',async()=>{
    const {repostIndex={},autoFeed=true}=await db.get(['repostIndex','autoFeed'])
    const now=Date.now()
    if(!manual&&!autoFeed)return {paused:true}
    if(now-(repostIndex.at||0)<(manual?20000:150000))return {recent:true}
    const sources={...repostIndex.sources},history={}
    for(const [id,v] of Object.entries(repostIndex.history||{}))if(now-v.at<RECENT_MS)history[id]=v
    let incomplete=false,fresh=0,count=0,checked=0
    const {feeds:before={},prefs={}}=await db.get(['feeds','prefs'])
    const related=relatedPublications(before,member||prefs.lead)
    const optional=related.filter(h=>now-(sources[h]?.at||0)>3600000).slice(0,2)
    const keep=Object.keys(sources).filter(h=>related.includes(h)&&!optional.includes(h))
      .sort((a,b)=>sources[b].at-sources[a].at).slice(0,6-optional.length)
    for(const h of Object.keys(sources))if(!publications.includes(h)&&!keep.includes(h)&&!optional.includes(h))delete sources[h]
    const due=[...publications.filter(h=>now-(sources[h]?.at||0)>(manual?90000:600000)),...optional]
    await pool(due.map(h=>async()=>{
      try{
        const rows=publicationRows(await get(profileURL(h)),h)
        if(rows.length||optional.includes(h))sources[h]={at:now,rows:optional.includes(h)?rows.slice(0,6):rows}
        else incomplete=true
      }catch{incomplete=true}
    }))
    const {feeds={}}=await db.get('feeds')
    const tasks=planReposts({sources,feeds,history},now,manual||!repostIndex.at?32:12)
    const pending=[],byMember={}
    for(let i=0;i<tasks.length;i+=6){
      if(!manual&&!await autoEnabled())break
      if(await throttled.blocked('api.fxtwitter.com')){incomplete=true;break}
      await pool(tasks.slice(i,i+6).map(item=>async()=>{
        try{
          const {record,rows}=await checkCandidate(item,now,get)
          history[item.t.id]=record
          pending.push(...rows)
          checked++
        }catch{
          history[item.t.id]={...item.prev,at:now,error:true}
          incomplete=true
        }
      }),3)
      if(pending.length){
        const rows=pending.splice(0)
        fresh+=await savePosts(rows,'reposts',[...new Set(rows.map(t=>t.member))],'ok',byMember)
        count+=rows.length
      }
      await db.set({repostIndex:{at:now,history,sources}})
    }
    if(!tasks.length||!checked)await db.set({repostIndex:{at:now,history,sources}})
    return {count,fresh,incomplete,checked,byMember}
  })
}
// Retry interrupted head requests only. A sparse category is never a reason
// to fetch older pages in the background.
function retryHeads(){
  return single('retryHeads',async()=>{
    if(!await autoEnabled()||await throttled.blocked('api.fxtwitter.com'))return
    const {feedInfo={}}=await db.get('feedInfo')
    const due=profiles.filter(p=>{
      const source=feedInfo.sources?.[p.id]?.profile
      return source?.status==='error'&&Date.now()-source.at>30000
    })
    await pool(due.slice(0,3).map(p=>()=>profileUpdates(p)))
  })
}
async function updateFeed(){
  const {prefs={},feedCursor=0,otherCursor=0,autoFeed=true,feedInfo={}}=await db.get(['prefs','feedCursor','otherCursor','autoFeed','feedInfo'])
  if(!autoFeed)return {paused:true}
  const followed=cast.filter(p=>p.id!==prefs.lead&&(prefs.following||[]).includes(p.id))
  const other=cast.filter(p=>p.id!==prefs.lead&&!followed.includes(p))
  const primary=rotate(followed,feedCursor,5),rest=rotate(other,otherCursor,1)
  const batch=[prefs.lead,official.id,...primary.concat(rest).map(p=>p.id)].filter(Boolean)
  await db.set({feedCheck:Date.now(),feedCursor:feedCursor+primary.length,otherCursor:otherCursor+rest.length})
  const results=await pool(batch.map(id=>async()=>{
    if(Date.now()-(feedInfo.sources?.[id]?.yahoo?.at||0)<90000){
      const {feeds={}}=await db.get('feeds')
      await fillDetails(feeds[id]||[],2)
      return {count:1}
    }
    return autoMember(id)
  }),3)
  await retryHeads()
  return {count:results.filter(r=>r?.count).length}
}
async function homeFeed(force=false){
  if(!force&&!await autoEnabled())return {paused:true}
  return single(force?'followed':'homeFeed',async()=>{
    const {prefs={},feedInfo={},homeRun=0,autoFeed=true}=await db.get(['prefs','feedInfo','homeRun','autoFeed'])
    if(!force&&!autoFeed)return {paused:true}
    const now=Date.now()
    if(!force&&now-homeRun<30000)return {recent:true}
    const sweep=scanReposts(force).catch(()=>({incomplete:true}))
    const due=ordered(prefs).filter(p=>force?prefs.following?.includes(p.id):
      now-(feedInfo.sources?.[p.id]?.yahoo?.at||0)>=160000)
    if(!force)await db.set({homeRun:now})
    const results=await pool(due.map(p=>()=>force?refreshMember(p.id,true,true):autoMember(p.id,true)),3)
    if(!force&&due.length)await retryHeads()
    const shares=await sweep
    return {checked:due.length,count:results.filter(r=>r?.count).length,incomplete:!!shares.incomplete,
      fresh:results.reduce((n,r,i)=>n+(r?.fresh||0)+(shares.byMember?.[due[i].id]||0),0)}
  })
}
const syncCalendar=()=>single('calendar',calendar)
const snapshotData=async()=> (await fetch(api.runtime.getURL('snapshot.json'))).json()
const calendarKeys=['schedule','liveSchedule','calendarAuto','autoFeed']
function effective(data,snapshot){
  const {schedule,liveSchedule}=data
  const events=withStreams(calendarBase(schedule,snapshot),liveSchedule)
  const rows=scheduleRows({...schedule,events})
  return adjustLineup(rows,liveSchedule)
}
function commitCalendar(update,snapshot,offAir={}){
  return navigator.locks.request('sc283-streams',async()=>{
    const data=await db.get(calendarKeys)
    const patch=typeof update==='function'?update(data):update
    if(!patch)return
    const before=patch.schedule&&!data.schedule?.events?null:effective(data,snapshot)
    const after=effective({...data,...patch},snapshot)
    await db.set(await attachChanges(db,patch,before,after,offAir))
    return patch
  })
}
// Only serialize commits. An offline site must never delay local detection.
function syncStreams(force=false,local=false){
  const run=async()=>{
    const {autoFeed=true,liveSchedule:previous={},schedule,feeds={},calendarAuto=false}=await db.get([...calendarKeys,'feeds'])
    const now=Date.now()
    if(!force&&(!calendarAuto||!autoFeed||!local&&now-previous.at<150000))return
    const snapshot=await snapshotData()
    const calendar=scheduleRows({...schedule,events:calendarBase(schedule,snapshot)})
    const progress=stats=>db.set({calendarProgress:{at:Date.now(),accounts:stats.accounts,names:stats.names}})
    const finish=await scanStreams(get,{feeds,previous,calendar,now,force,lookup:!local,defer:true,delay:force?700:280,profilePage:async(p,load)=>(await latestPage(p,load)).rows,progress})
    const patch=await commitCalendar(({autoFeed=true,liveSchedule:current={},schedule:active,calendarAuto=false})=>{
      if(!force&&(!autoFeed||!calendarAuto))return
      const events=calendarBase(active,snapshot)
      const liveSchedule=finish(current,scheduleRows({...active,events}))
      if(local&&JSON.stringify([current.events||[],current.updates||[]])===JSON.stringify([liveSchedule.events,liveSchedule.updates]))return
      return {liveSchedule}
    },snapshot)
    return patch?.liveSchedule?.stats

  }
  return local?run():force?single('full-stream',async()=>{await jobs.get('stream-calendar')?.catch(()=>{});return run()}):jobs.has('full-stream')?jobs.get('full-stream'):single('stream-calendar',run)
}
let scanTimer
api.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local'||!changes.feeds?.newValue)return
  const {oldValue={},newValue}=changes.feeds
  const relevant=/配信|放送|同時視聴|出演|ゲスト|ニコ生|特番|見合わせ|番組|次回|取りやめ|辞退|欠席|中止|延期|時刻|変更|振替|キャスト|待機所|開演|視聴/
  const pending=Object.entries(newValue).some(([id,rows])=>{
    const old=new Map((oldValue?.[id]||[]).map(t=>[t.id,t]))
    return rows.some(t=>{
      const v=old.get(t.id)
      return (v?.text!==t.text||v?.quote?.text!==t.quote?.text)&&
        (relevant.test(t.text)||relevant.test(t.quote?.text))
    })
  })
  if(!pending)return
  clearTimeout(scanTimer)
  scanTimer=setTimeout(()=>syncStreams(false,true).catch(e=>console.warn('Local schedule update',e.name)),600)
})
function manualCalendar(){
  // Manual rechecks are independent of auto-feed, following and muted avatars.
  return single('full-calendar',async()=>{
    await db.set({calendarProgress:{at:Date.now(),accounts:0,names:0,failed:[]}})
    try{
      const [normal,streams]=await Promise.allSettled([syncCalendar(),syncStreams(true)])
      const result=normal.value||{}
      const stats=streams.value
      const report={at:Date.now(),coverage:stats?.coverage||{},byActor:result.byActor||{},retried:stats?.retried||0,actors:result.actors||0,accounts:stats?.accounts||0,names:stats?.names||0,
        profiles:stats?.profiles||0,indexes:stats?.indexes||0,failed:[...stats?.failed||['X'],...result.failures||['Calendar']],partial:!result.guide||result.actors!==28||result.primary!==3||result.radio!==5||
        stats?.accounts!==29||stats?.names!==28||!!stats?.failed?.length}
      await db.set({calendarAudit:report})
      return {...result,...report}
    }finally{await db.remove('calendarProgress')}
  })
}
async function syncFeed(){
  if(!await autoEnabled())return {paused:true}
  const [result]=await Promise.all([single('feed',updateFeed),scanReposts()])
  return result
}
async function manualMember(id){
  if(!profiles.some(p=>p.id===id))throw Error('Unknown member')
  const [result,shares]=await Promise.all([refreshMember(id,true),scanReposts(true,id).catch(()=>({incomplete:true}))])
  return {...result,incomplete:!!(result.incomplete||shares.incomplete),fresh:result.fresh+(shares.byMember?.[id]||0)}
}
function refreshCards(){
  return single('gallery',async()=>{
    const extra=(await db.get(indexKey))[indexKey]
    const base=await (await fetch(api.runtime.getURL('cards.json'))).json()
    const rows=await updateIndex(base,extra?.rows||[])
    const at=Date.now()
    await db.set({[indexKey]:{rows,at},galleryUpdated:at})
    return rows
  })
}
let lastCheck=0
async function maintain(forceFeed=false) {
  if(!forceFeed&&Date.now()-lastCheck<30000)return
  lastCheck=Date.now()
  if(forceFeed||!await api.alarms.get('updates'))await api.alarms.create('updates',{periodInMinutes:3})
  const {calendarCheck=0,feedCheck=0,schedule,feedInfo,autoFeed=true,calendarAuto=false}=await db.get(['calendarCheck','feedCheck','schedule','feedInfo','autoFeed','calendarAuto'])
  const now=Date.now()
  const retry=schedule?.failures?.length&&now-calendarCheck>=3600000||Object.keys(schedule?.missing||{}).length>0&&now-calendarCheck>=600000
  const day=t=>new Date(t+32400000).toISOString().slice(0,10)
  // An interrupted run has a start time but no matching completion. single() joins active runs.
  const due=!schedule?.offAir||now-calendarCheck>=7200000||!schedule?.episodes||day(calendarCheck)!==today()||retry||!schedule?.checked||schedule.checked<calendarCheck
  const feedDue=autoFeed&&!jobs.has('homeFeed')&&(forceFeed||now-feedCheck>=165000||!feedInfo?.at||feedInfo.at<feedCheck)
  const {galleryUpdated}=await db.get('galleryUpdated')
  const galleryDue=now-(galleryUpdated||0)>=3600000
  const streaming=calendarAuto&&autoFeed?syncStreams().catch(()=>null):null
  await Promise.allSettled([streaming,galleryDue?refreshCards():null,calendarAuto&&due?syncCalendar():null,feedDue?syncFeed():null])
}
api.runtime.onStartup.addListener(()=>maintain(true))
api.runtime.onInstalled.addListener(async()=>{
  await retirement
  await navigator.locks.request('sc283-seen',async()=>{
    const data=await db.get(['feeds',...profiles.map(p=>'seen:'+p.id)])
    const patch={}
    for(const p of profiles){
      const key='seen:'+p.id
      const read=upgradeRead(data.feeds?.[p.id]||[],data[key])
      if(read!==data[key])patch[key]=read
    }
    if(Object.keys(patch).length)await db.set(patch)
  })
  await maintain(true)
})
api.alarms.onAlarm.addListener(a=>{if(a.name==='updates')maintain()})
api.action.onClicked.addListener(()=>api.tabs.create({url:api.runtime.getURL('newtab.html#calendar')}))
api.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==api.runtime.id)return
  const handler={home:homeFeed,conversation:()=>conversation(msg.id),details:()=>fillPanel(msg.id),earlier:()=>earlier(msg.id),autoMember:()=>autoMember(msg.id),followed:()=>homeFeed(true),reposts:()=>scanReposts(),permalink:()=>byLink(msg.id),gallery:refreshCards,calendar:manualCalendar,feed:syncFeed,member:()=>manualMember(msg.id),check:maintain}
  if(Object.hasOwn(handler,msg.type)){
    const result=handler[msg.type]().then(r=>r||{ok:true},e=>({error:e.message}))
    if(globalThis.browser)return result
    result.then(reply)
    return true
  }
})
