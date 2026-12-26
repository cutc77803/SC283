import {today,addDays,broadcast} from './model.js'
import {programRows} from './programs.js'
import {cast} from './cast.js'

export const cancelled=e=>!!e.cancelled||/(?:【|［|\[|^)(?:公演|開催|配信|放送|イベント)?(?:中止|休止|取消|キャンセル|cancelled|canceled)(?:】|］|\]|$|\s)/i.test(e.title)
export function scheduleRows(schedule,day=today()){
  return programRows(schedule.events,schedule.episodes,day,{},schedule.offAir)
}
const text=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim()
const keyCast=e=>[...new Set([...e.cast,...e.guests||[]])].sort().join(',')
const pack=e=>e&&({id:e.id,title:e.title,guests:e.guests||[],note:e.note||'',tags:e.tags,cast:e.cast,place:e.place||'',date:e.date,time:e.time||'',end:e.end||'',allDay:!!e.allDay,link:e.link||''})
export function compare(oldRows,newRows,selected,day=today(),offAir={}){
  const cutoff=addDays(day,-1)
  const previous=new Map(oldRows.filter(e=>e.date>=cutoff&&!cancelled(e)).map(e=>[e.id,e]))
  const next=new Map(newRows.map(e=>[e.id,e]))
  const filter=new Set(selected??cast.map(p=>p.id))
  const result=[]
  function add(a,b,kind,fields=[]){
    const relevant=[...new Set([...(a?.cast||[]),...(b?.cast||[])])].filter(id=>filter.has(id))
    if(relevant.length)result.push({before:pack(a),after:pack(b),kind,fields,relevant,at:Date.now()})
  }
  for(const [id,a] of previous){
    let b=next.get(id)
    // Source IDs sometimes include the time. Only pair unambiguous moves.
    if(!b){
      const matches=[...next.values()].filter(e=>!previous.has(e.id)&&!e.forecast&&e.source===a.source&&
        (a.program&&a.program===e.program&&(broadcast(a).date===broadcast(e).date||a.title===e.title&&/ #\d+$/.test(a.title))||
         !a.program&&a.date===e.date&&text(a.title)===text(e.title)&&a.cast.some(c=>e.cast.includes(c))))
      if(matches.length===1)b=matches[0]
    }
    if(!b||cancelled(b)){
      if(b||offAir[id]||!a.forecast&&a.date>=day)add(a,null,b||offAir[id]==='cancelled'?'cancel':'removed')
      if(b)next.delete(b.id)
      continue
    }
    next.delete(b.id)
    const fields=[]
    if(a.date!==b.date||a.time!==b.time||(a.end||'')!==(b.end||'')||!!a.allDay!==!!b.allDay)fields.push('time')
    if(text(a.place)!==text(b.place))fields.push('place')
    if(keyCast(a)!==keyCast(b))fields.push('cast')
    if(text(a.title).replace(/ #\d+$/,'')!==text(b.title).replace(/ #\d+$/,''))fields.push('title')
    if(fields.length)add(a,b,'edit',fields)
  }
  for(const b of next.values())if(b.date>=day&&!b.forecast&&!cancelled(b))add(null,b,'new')
  return result
}
// Acknowledging one batch cannot accidentally clear a newer sync.
export async function attachChanges(db,patch,before,after,offAir={}){
  if(!before)return patch
  const {filter}=await db.get(['filter'])
  const changes=compare(before,after,filter,today(),offAir)
  for(const v of changes)patch['notice:'+crypto.randomUUID()]=v
  return patch
}


