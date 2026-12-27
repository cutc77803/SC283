import {guestNames,nameKey} from './lineup.js'
import {tr,locale,lang} from './i18n.js'
import {cast} from './cast.js'
export const pad=n=>String(n).padStart(2,'0')
export const dayStr=d=>d.toISOString().slice(0,10)
export const today=(zone='jst')=>zone==='jst'?dayStr(new Date(Date.now()+32400000)):localDay(new Date())
export const localDay=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export const addDays=(d,n)=>dayStr(new Date(Date.parse(d)+n*86400000))
export const isDay=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&dayStr(new Date(d))===d
export const isTime=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
export function url(s) {
  try {const u=new URL(s); if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href} catch {}
  return ''
}
export function escape(s) {
  return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))
}
export const normalize=s=>s.normalize('NFKC').replace(/\s/g,'')
export const matching=s=>cast.filter(p=>nameKey(s).includes(nameKey(p.name))).map(p=>p.id)
export function showEvent(e,zone) {
  if(!e.time||zone!=='local')return e
  const d=new Date(e.date+'T'+e.time+':00+09:00')
  const fmt=d=>pad(d.getHours())+':'+pad(d.getMinutes())
  const end=e.end?new Date((e.end<e.time?addDays(e.date,1):e.date)+'T'+e.end+':00+09:00'):null
  return {...e,date:localDay(d),time:fmt(d),end:end?fmt(end):''}
}
// Keep storage, source IDs and ICS on civil time. Shift only the presentation.
export const isAirTime=t=>/^(?:[01]\d|2[0-8]):[0-5]\d$/.test(t)
export const isAirEnd=t=>/^(?:[0-3]\d|4[0-7]):[0-5]\d$/.test(t)
export function broadcast(event,zone='jst'){
  const e=showEvent(event,zone)
  if(!e.time||e.allDay)return e
  const late=e.time<'05:00'
  const plus=t=>String(Number(t.slice(0,2))+24)+t.slice(2)
  return {...e,date:late?addDays(e.date,-1):e.date,time:late?plus(e.time):e.time,
    end:e.end&&(late||e.end<e.time)?plus(e.end):e.end}
}
export function inputTime(raw,ending=false,minute,fallback=''){
  const v=raw.trim().replace('：',':')
  if(!v&&minute===undefined)return ''
  if(v&&!/^\d{1,2}(?::?\d{2})?$/.test(v)&&!(minute&&/^\d{1,2}:/.test(v)))return raw
  const digits=v.replace(':','')
  const hour=v.includes(':')?v.split(':')[0]:digits.length>2?digits.slice(0,-2):digits
  const text=pad(hour||fallback)+':'+(minute??(digits.length>2?digits.slice(-2):'00'))
  return (ending?isAirEnd(text):isAirTime(text))?text:raw
}
export function validHours(start,end){
  if(!start)return !end
  if(!isAirTime(start))return false
  if(!end)return true
  if(!isAirEnd(end))return false
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
  const from=minutes(start)
  let to=minutes(end)
  if(to<from&&to<1440)to+=1440
  // Broadcast hours already carry their day offset. Never wrap twice.
  return to>from&&to-from<1440&&!(from<300&&to>=1440)
}
export function civil(v){
  if(!v.time)return {...v,time:'',end:''}
  const wrap=t=>t?pad(Number(t.slice(0,2))%24)+t.slice(2):''
  return {...v,date:v.time>='24:00'?addDays(v.date,1):v.date,time:wrap(v.time),end:wrap(v.end)}
}
export function visibleEvents(raw,manual={},ids=cast.map(p=>p.id),zone='jst',primary=false) {
  const rows={...Object.fromEntries(raw.map(e=>[e.id,e])),...manual}
  return Object.values(rows).filter(e=>e&&(!primary||!['community','clue'].includes(e.source))&&
    (!e.cast.length||e.cast.some(id=>ids.includes(id))))
    .map(e=>broadcast(e,zone)).sort((a,b)=>(a.date+(a.allDay?'0':'1'+(a.time||'99'))).localeCompare(b.date+(b.allDay?'0':'1'+(b.time||'99')))||a.id.localeCompare(b.id))
}
// Always count from the civil JST record, before display zone or broadcast-day shifts.
export function countdown(e,now=Date.now()){
  if(!e?.time||e.allDay)return ''
  const start=Date.parse(e.date+'T'+e.time+':00+09:00')
  const end=e.end?Date.parse((e.end<e.time?addDays(e.date,1):e.date)+'T'+e.end+':00+09:00'):start+60000
  if(now>=end)return null
  if(now>=start)return e.end?tr('进行中'):tr('刚刚开始')
  const minutes=Math.ceil((start-now)/60000)
  const unit=lang==='en'?['d','h','m']:lang==='ja'?['日','時間','分']:['天','小时','分']
  const duration=minutes>=1440?Math.floor(minutes/1440)+unit[0]+Math.floor(minutes%1440/60)+unit[1]:
    (minutes>=60?Math.floor(minutes/60)+unit[1]:'')+minutes%60+unit[2]
  return tr('还有 {time}').replace('{time}',duration)
}
export const timeLabel=e=>!e.time?(e.allDay?tr('全天'):tr('时间待定')):e.time+(e.end?' – '+(e.end<e.time?tr('次日')+' ':'')+e.end:'')
export const labels={official:tr('官方公告'),radio:tr('广播节目表'),community:'Eventernote',personal:tr('个人日程'),edit:tr('本地修改'),shared:tr('本地文件'),clue:tr('动态线索')}
export function parseShared(doc) {
  if(!Array.isArray(doc.events)||doc.events.length>3000)throw Error(tr('请提供包含 events 数组的文件'))
  const unique=new Set()
  return doc.events.map((e,i)=>{
    const ids=cast.filter(p=>e.cast?.includes(p.id)||e.cast?.includes(p.name)).map(p=>p.id)
    if(!/^[\w.-]{1,90}$/.test(e.id||'')||unique.has(e.id)||!isDay(e.date)||typeof e.title!=='string'||!e.title.trim()||
      !Array.isArray(e.cast)||e.cast.length!==ids.length||!validHours(e.time,e.end)||e.allDay&&!!e.time||
      (e.link&&!url(e.link)))throw Error(tr('日历文件第')+' '+(i+1)+' '+tr('条格式有误'))
    unique.add(e.id)
    return {id:'shared:'+e.id,title:e.title.slice(0,250),...civil({date:e.date,time:e.time,end:e.end}),cast:ids,guests:guestNames(e.guests),cancelled:e.cancelled===true||e.status==='cancelled',source:'shared',short:String(e.short||'').slice(0,48),tags:typeof e.tags==='string'?e.tags.slice(0,300):undefined,
      place:String(e.place||'').slice(0,200),note:String(e.note||'').slice(0,2000),link:url(e.link),allDay:!!e.allDay}
  })
}
