import {isPlayer} from './track.js'
import {today,addDays,broadcast} from './model.js'
import {programRows} from './programs.js'
import {cleanText,lineupDelta,showTitle} from './lineup.js'
import {cast} from './cast.js'

export const cancelled=e=>!!e.cancelled||!!e.postponed||/(?:【|［|\[|^)(?:公演|開催|配信|放送|イベント)?(?:中止|休止|取消|キャンセル|cancelled|canceled)(?:】|］|\]|$|\s)/i.test(e.title)
export function scheduleRows(schedule,day=today()){
  return programRows(schedule.events,schedule.episodes,day,{},schedule.offAir,schedule.finales)
}
const text=cleanText
const pack=e=>e&&({id:e.id,source:e.source,program:e.program,title:e.title,guests:e.guests||[],guestIds:e.guestIds,note:e.note||'',tags:e.tags,cast:e.cast,place:e.place||'',date:e.date,time:e.time||'',end:e.end||'',allDay:!!e.allDay,link:e.link||'',info:e.info||'',postponed:!!e.postponed,cancelled:!!e.cancelled})
const titleKey=e=>e.program||e.id?.startsWith('show:')?text(e.title).replace(/ #\d+$/,''):text(showTitle(e))
export function changedFields(a,b){
  const fields=[]
  if(a.date!==b.date||(a.time||'')!==(b.time||'')||(a.end||'')!==(b.end||'')||!!a.allDay!==!!b.allDay)fields.push('time')
  if(text(a.place)!==text(b.place))fields.push('place')
  const {minus,plus}=lineupDelta(a,b)
  if(minus.length||plus.length)fields.push('cast')
  if(titleKey(a)!==titleKey(b))fields.push('title')
  if(a.source==='shared'&&b.source==='shared'){
    if(text(a.note)!==text(b.note))fields.push('note')
    if((a.link||'')!==(b.link||''))fields.push('link')
  }
  if(!fields.includes('link')&&a.link!==b.link&&isPlayer(b.link))fields.push('link')
  if(a.source===b.source&&['official','community'].includes(a.source)&&a.note&&b.note&&
    /^入场/.test(a.note)&&/^入场/.test(b.note)&&text(a.note)!==text(b.note))fields.push('note')
  return fields
}
// Stored records can predate normalization. Re-evaluate them without deleting user history.
export function cleanNotice(v){
  if(!v||!(v.before||v.after))return
  const fix=e=>e&&({...e,title:showTitle(e)})
  v={...v,before:fix(v.before),after:fix(v.after)}
  if(v.kind!=='edit')return v
  if(!v.before||!v.after)return
  const fields=changedFields(v.before,v.after)
  if(fields.length)return {...v,fields}
}
function sameListing(a,b){
  if(a.aliases?.includes(b.id)||b.aliases?.includes(a.id))return true
  if(a.source!==b.source||b.forecast)return false
  if(a.program)return a.program===b.program&&(broadcast(a).date===broadcast(b).date||a.title===b.title&&/ #\d+$/.test(a.title))
  return a.date===b.date&&text(a.title)===text(b.title)&&a.cast.some(c=>b.cast.includes(c))&&
    (!a.place||!b.place||text(a.place)===text(b.place))
}
export function compare(oldRows,newRows,selected,day=today(),offAir={}){
  const cutoff=addDays(day,-1)
  const previous=new Map(oldRows.filter(e=>e.date>=cutoff&&!cancelled(e)).map(e=>[e.id,e]))
  const paused=new Map(oldRows.filter(cancelled).map(e=>[e.id,e]))
  const next=new Map(newRows.map(e=>[e.id,e]))
  const filter=new Set(selected??cast.map(p=>p.id))
  const result=[]
  const lost=[...previous.values()].filter(a=>!next.has(a.id))
  const incoming=[...next.values()].filter(b=>b.date>=cutoff&&!previous.has(b.id))
  const pairs=new Map(),counts=new Map()
  for(const a of lost){
    const matches=incoming.filter(b=>sameListing(a,b))
    if(matches.length===1)pairs.set(a.id,matches[0])
    for(const b of matches)counts.set(b.id,(counts.get(b.id)||0)+1)
  }
  function add(a,b,kind,fields=[]){
    const relevant=[...new Set([...(a?.cast||[]),...(b?.cast||[])])].filter(id=>filter.has(id))
    if(relevant.length)result.push({before:pack(a),after:pack(b),kind,fields,relevant,at:Date.now()})
  }
  for(const [id,a] of previous){
    let b=next.get(id)
    // A replacement must be unique in both directions. Never steal a retained ID.
    if(!b&&counts.get(pairs.get(id)?.id)===1)b=pairs.get(id)
    if(!b||cancelled(b)){
      if(b||offAir[id]||!a.forecast&&a.date>=day)add(a,b||null,b?.postponed?'postponed':b||offAir[id]==='cancelled'?'cancel':'removed')
      if(b)next.delete(b.id)
      continue
    }
    next.delete(b.id)
    if(!a.forecast&&b.forecast){if(a.date>=day)add(a,null,'removed');continue}
    if(b.forecast)continue
    const fields=changedFields(a,b)
    if(fields.length)add(a,b,'edit',fields)
  }
  for(const b of next.values()){
    if(b.forecast)continue
    const a=paused.get(b.id)
    if(cancelled(b)){
      if(a?.postponed&&!b.postponed)add(a,b,'cancel')
      continue
    }
    if(b.date<day)continue
    if(a)add(a,b,'resumed',changedFields(a,b))
    else add(null,b,'new')
  }
  return result
}
// Acknowledging one batch cannot accidentally clear a newer sync.
export async function attachChanges(db,patch,before,after,offAir={}){
  if(!before)return patch
  // Preserve the full history, even when a user is browsing one member.
  const changes=compare(before,after,undefined,today(),offAir)
  for(const v of changes)patch['notice:'+crypto.randomUUID()]=v
  return patch
}


