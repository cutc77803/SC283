import {airDate,blocked,groupKey,stopChange,finiteRule,horizon,rollingRule,monthEnd} from './airing.js'
import {addDays,isDay,pad,broadcast} from './model.js'
import {locale,tr} from './i18n.js'

// The rule is anchored to the entered programme day. A 25:00 broadcast belongs
// to the following civil day, but the recurrence stays on its original weekday.
export const frequencies=['daily','weekly','monthly','ordinal','last','yearly']
export const weekday=d=>new Date(d).getUTCDay()
export const dayNames=Array.from({length:7},(_,i)=>new Intl.DateTimeFormat(locale,{weekday:locale==='en-US'?'short':'narrow',timeZone:'UTC'}).format(new Date(Date.UTC(2023,0,1+i))))
export const weekOrder=[1,2,3,4,5,6,0]
const distance=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
const monday=d=>addDays(d,-((weekday(d)+6)%7))
const maxDay='9999-12-30'
const dayOK=v=>typeof v==='string'&&isDay(v)&&v>='1000-01-01'&&v<=maxDay
export function normalizeRule(row,rule){
  if(!rule)return
  const {freq,start,every=1,count=0,until=''}=rule
  if(!frequencies.includes(freq)||!dayOK(start)||![start,addDays(start,1)].includes(row.date)||
      row.date!==start&&(!row.time||row.time>='05:00')||
      !Number.isInteger(every)||every<1||every>99||
      !Number.isInteger(count)||count<0||count>999||count&&until||
      until&&(!dayOK(until)||until<start))throw Error('rule')
  const days=freq==='weekly'?weekOrder.filter(n=>Array.isArray(rule.days)&&rule.days.includes(n)):[]
  if(freq==='weekly'&&(!days.length||days.length!==rule.days.length))throw Error('weekdays')
  const clean={freq,start,every,days,count,until}
  if(rule.rolling!=null&&typeof rule.rolling!=='boolean'||rule.through&&(!rule.rolling||!dayOK(rule.through)||rule.through<start))throw Error('rolling date')
  if(rule.rolling){
    if(until||count)throw Error('rolling limit')
    clean.rolling=true
    if(rule.through)clean.through=rule.through
  }
  const first=slots(clean,start,until||maxDay,1)[0]
  if(!first)throw Error('empty schedule')
  // A distant weekly start can fall after every selected weekday of that month.
  if(clean.rolling&&first>monthEnd(start)&&first>(clean.through||''))clean.through=monthEnd(first)
  return clean
}
export function slots(rule,from,to,limit=Infinity){
  const {freq,start,every,days,count,until}=rule
  if(from<start)from=start
  if(to>maxDay)to=maxDay
  if(until&&to>until)to=until
  if(from>to||limit<1||!Number.isInteger(every)||every<1)return []
  const out=[]
  let index=0
  function emit(d){
    if(d<start)return true
    if(d>to||count&&index>=count)return false
    index++
    if(d>=from)out.push(d)
    return out.length<limit&&(!count||index<count)
  }
  const lower=count?start:from
  if(freq==='daily'||freq==='weekly'){
    const weekly=freq==='weekly',anchor=weekly?monday(start):start,period=weekly?every*7:every
    const offsets=weekly?days.map(d=>(d+6)%7).sort((a,b)=>a-b):[0]
    if(!offsets.length)return []
    const length=distance(anchor,to)
    const periods=Math.floor(distance(anchor,from)/period)
    // Count the skipped full periods without replaying every previous occurrence.
    if(periods&&count)index=periods*offsets.length-offsets.filter(d=>d<distance(anchor,start)).length
    for(let base=periods*period;base<=length;base+=period){
      for(const n of offsets)if(n+base<=length&&!emit(addDays(anchor,n+base)))return out
    }
    return out
  }
  const months=d=>+d.slice(0,4)*12+(+d.slice(5,7)-1)
  const first=months(start),step=every*(freq==='yearly'?12:1),stop=months(to)
  const day=Number(start.slice(-2)),wd=weekday(start)
  for(let n=first+Math.floor((months(lower)-first)/step)*step;n<=stop;n+=step){
    const y=Math.floor(n/12),m=n%12+1
    const head=y+'-'+pad(m)+'-',end=new Date(Date.UTC(y,m,0)).getUTCDate()
    let dom=day
    if(freq==='ordinal')dom=1+(wd+7-weekday(head+'01'))%7+7*Math.floor((day-1)/7)
    if(freq==='last')dom=end-(weekday(head+end)+7-wd)%7
    if(dom<=end&&!emit(head+pad(dom)))break
  }
  return out
}
export function asInput(row){
  if(!row)return {}
  if(row.repeat&&row.repeat.start===row.date)return {...row,end:row.end&&row.end<row.time?String(+row.end.slice(0,2)+24)+row.end.slice(2):row.end}
  return broadcast(row)
}
// Keep external calendar UIDs and dismissed reminder keys stable across splits.
export function slotId(row){
  const key=row.occurrence||row.retainedFrom
  return row.family&&key?row.family+'@'+key:row.id
}
export function occurrence(master,key,original=false){
  const {repeat,exceptions={},...template}=master
  const custom=original?undefined:exceptions[key]
  if(custom===null)return
  const effective=custom?.fields?Object.fromEntries(custom.fields.filter(k=>keyFields.includes(k)).map(k=>[k,custom[k]])):custom
  return {...template,...effective,date:effective?.date||(repeat.start===master.date?key:addDays(key,1)),
    id:master.id+'@'+key,seriesId:master.id,occurrence:key,exception:!!custom,source:'personal'}
}
export function resolveSlot(master,key,original=false){
  if(!master?.repeat||!isDay(key)||!slots(master.repeat,key,key,1).length)return
  return occurrence(master,key,original)
}
export function expand(master,from,to,limit=Infinity,now){
  if(!master?.repeat)return []
  const last=horizon(master.repeat,now)
  const upper=to>last?last:to
  const extra=Object.entries(master.exceptions||{})
  const rows=[]
  for(const key of slots(master.repeat,addDays(from,-1),upper,Number.isFinite(limit)?limit+extra.length+1:limit)){
    const e=occurrence(master,key)
    if(e&&e.date>=from&&e.date<=to)rows.push(e)
  }
  // Include exceptions moved into this window from outside it, exactly once.
  for(const [key,v] of extra){
    if(!v||key>last&&v.date>last||v.fields&&!v.fields.includes('date')||v.date<from||v.date>to||key>=addDays(from,-1)&&key<=upper)continue
    const e=resolveSlot(master,key)
    if(e&&e.date>=from&&e.date<=to)rows.push(e)
  }
  return rows.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,limit)
}
export function nextSlot(master,date){
  return expand(master,date,maxDay,1)[0]
}
export function scheduledEnd(rule,now){
  if(rule.count)return slots(rule,rule.start,maxDay).at(-1)
  return horizon(rule,now)
}
export function extendSchedule(rule,auto,now){
  const end=scheduledEnd(rule,now)
  if(!end||end>=maxDay)throw Error('no limit')
  if(auto)return rollingRule(rule,end)
  // Do not make the user repeat an empty renewal for the 31st, leap day or a long interval.
  const next=slots({...rule,count:0,until:''},addDays(end,1),maxDay,1)[0]
  if(!next)throw Error('no remaining dates')
  return finiteRule(rule,next>monthEnd(end,1)?next:monthEnd(end,1))
}
// Ending a show preserves the last episode, its exceptions and all earlier slots.
export function finalEpisode(master,day){
  const rule=master.repeat
  if(!rule||!resolveSlot(master,day,true))throw Error('missing episode')
  return {...master,repeat:finiteRule(rule,day),exceptions:Object.fromEntries(
    Object.entries(master.exceptions||{}).filter(([d])=>d<=day))}
}
export function ruleAt(master,key){
  const r=master.repeat
  const elapsed=r.count?slots(r,r.start,addDays(key,-1)).length:0
  const next={...r,start:key,count:r.count?Math.max(1,r.count-elapsed):0}
  if(next.through<key)delete next.through
  return next
}
function previousPart(master,key){
  if(!slots(master.repeat,master.repeat.start,addDays(key,-1),1).length)return
  return {...master,repeat:finiteRule(master.repeat,addDays(key,-1)),
    exceptions:Object.fromEntries(Object.entries(master.exceptions||{}).filter(([d])=>d<key))}
}
// Each edit writes at most two series. No future rows are stored individually.
export function seriesChanges(master,key,scope,row,newId){
  if(!resolveSlot(master,key,true))throw Error('missing occurrence')
  const id=master.id
  if(scope==='one'){
    const exceptions={...master.exceptions}
    if(row===undefined)delete exceptions[key]
    else if(row===null)exceptions[key]=null
    else{
      const fields=overridden(occurrence(master,key,true),row)
      if(fields.length)exceptions[key]={...row,fields}
      else delete exceptions[key]
    }
    return {[id]:{...master,exceptions}}
  }
  if(!['all','future'].includes(scope))throw Error('scope')
  const head=scope==='future'?previousPart(master,key):undefined
  if(!row)return {[id]:head}
  const nextId=head?newId:id
  if(!nextId)throw Error('missing id')
  const {seriesId,occurrence:slot,exception,exceptions,fields,...template}=row
  const tail={...template,id:nextId,source:'personal'}
  if(master.originalId)tail.originalId=master.originalId
  if(master.originalGroup)tail.originalGroup=master.originalGroup
  if(head||master.family){
    tail.family=master.family||master.id
    if(head)head.family=tail.family
  }
  if(row.repeat){
    tail.exceptions=Object.fromEntries(Object.entries(master.exceptions||{}).filter(([d])=>
      (!head||d>=key)&&slots(row.repeat,d,d,1).length))
  }
  return head?{[id]:head,[nextId]:tail}:{[id]:tail}
}
// A time change can split one show into several templates. Retain an explicit
// relationship so an early finale also removes later time slots. Never match by title.
export function relatedParts(manual,master){
  if(!master.family)return [master]
  return [master,...Object.values(manual).filter(e=>e?.source==='personal'&&e.id!==master.id&&e.family===master.family)]
}
// An advanced date may have survived an earlier cutoff. When its original
// slot returns, reattach it as an exception in the very same undo operation.
export function rejoinRetained(manual,patch){
  for(const part of Object.values(patch)){
    if(!part?.repeat||!part.family)continue
    let master=part
    for(const row of relatedParts(manual,part)){
      const slot=row.retainedFrom
      if(!slot||Object.hasOwn(patch,row.id)||Object.hasOwn(master.exceptions||{},slot))continue
      if(!slots(master.repeat,slot,slot,1).length)continue
      master=seriesChanges(master,slot,'one',row)[master.id]
      patch[master.id]=master
      patch[row.id]=undefined
    }
  }
  return patch
}
// Truncate on the date the user sees, including exceptions moved across the boundary.
// A moved date that survives its original slot is kept as a linked one-off.
function endPart(part,through,patch,createId){
  if(!part.repeat){
    if(airDate(part)>through)patch[part.id]=undefined
    return
  }
  const rule=part.repeat
  const until=rule.start===part.date&&part.time&&part.time<'05:00'?addDays(through,1):through
  const ends=rule.count?scheduledEnd(rule):rule.until||maxDay
  const keep=slots(rule,rule.start,until,1).length>0
  const exceptions={}
  let changed=until<ends
  for(const [key,v] of Object.entries(part.exceptions||{})){
    const active=v&&occurrence(part,key)
    if(key<=until){
      if(active&&airDate(active)>through){exceptions[key]=null;changed=true}
      else exceptions[key]=v
    }else if(active&&airDate(active)<=through){
      const {seriesId,occurrence:slot,exception,...one}=active
      const id=createId()
      patch[id]={...one,id,family:part.family||part.id,retainedFrom:key}
    }
  }
  if(!keep)patch[part.id]=undefined
  else if(changed)patch[part.id]={...part,repeat:until<ends?finiteRule(rule,until):rule,exceptions}
}
export function endSchedule(manual,master,key,scope,createId=()=>'local:'+crypto.randomUUID()){
  if(scope==='one')return seriesChanges(master,key,'one',null)
  const parts=relatedParts(manual,master),patch={}
  if(scope==='all'){
    for(const part of parts)patch[part.id]=undefined
    if(master.originalGroup)Object.assign(patch,stopChange(master.originalGroup,master.title,'1000-01-01'))
    else if(manual['plan:'+groupKey(master)])patch['plan:'+groupKey(master)]=undefined
    return patch
  }
  if(scope!=='last'&&scope!=='future')throw Error('scope')
  const selected=resolveSlot(master,key)
  if(!selected)throw Error('missing occurrence')
  const day=airDate(selected)
  const through=scope==='last'?day:addDays(day,-1)
  for(const part of parts)endPart(part,through,patch,createId)
  if(master.family==null&&patch[master.id]&&Object.keys(patch).length>1)patch[master.id].family=master.id
  // A single marked occurrence might be the only surviving member.
  if(!master.originalGroup&&manual['plan:'+groupKey(master)]&&parts.every(p=>Object.hasOwn(patch,p.id)&&!patch[p.id])&&!Object.values(patch).some(Boolean))patch['plan:'+groupKey(master)]=undefined
  return patch
}
export function ruleLabel(r,full=true){
  if(!r)return tr('不重复')
  if(r.freq==='listed')return tr('沿用原日期')
  const n=r.every,zh=locale==='zh-CN',ja=locale==='ja-JP'
  const word={daily:tr('每天'),weekly:tr('每周'),monthly:tr('每月同日'),ordinal:tr('每月第几个星期几'),last:tr('每月最后一个星期几'),yearly:tr('每年')}[r.freq]
  const unit=r.freq==='daily'?tr('天'):r.freq==='weekly'?tr('周'):r.freq==='yearly'?tr('年'):tr('个月')
  const head=n===1?(r.freq==='monthly'||r.freq==='ordinal'||r.freq==='last'?tr('每月'):word):zh?'每 '+n+' '+unit:ja?n+unit+'ごと':'Every '+n+' '+unit
  const w=d=>zh?'周'+dayNames[d]:ja?dayNames[d]+'曜':dayNames[d]
  const num=Math.ceil(+r.start.slice(8)/7)
  const extra=r.freq==='weekly'?r.days.map(w).join(zh||ja?'、':', '):r.freq==='monthly'?+r.start.slice(8)+(zh||ja?'日':''):
    r.freq==='ordinal'?(zh?'第'+'一二三四五'[num-1]+'个':ja?'第'+num:['','1st ','2nd ','3rd ','4th ','5th '][num])+w(weekday(r.start)):
    r.freq==='last'?(zh?'最后一个':ja?'最後の':'Last ')+w(weekday(r.start)):r.freq==='yearly'?r.start.slice(5).replace('-','/'):''
  const end=!full?'':r.rolling?' · '+tr('自动续排至')+' '+horizon(r):r.count?' · '+tr('共 {n} 次').replace('{n}',r.count):r.until?' · '+tr('截至')+' '+r.until:''
  if(zh&&r.freq==='weekly'&&n===1)return '每周'+r.days.map(d=>dayNames[d]).join('、')+end
  return head+(extra?(zh||ja?'':' ')+extra:'')+end
}
export const keyFields=['category','attending','title','date','time','end','allDay','cast','guests','place','link','short','tags','note','leadMinutes']
const same=(a,b)=>JSON.stringify(a??'')===JSON.stringify(b??'')
export function overridden(original,updated,previous=[]){
  const value=(e,k)=>k==='allDay'||k==='attending'?!!e[k]:k==='leadMinutes'?e[k]||0:k==='cast'||k==='guests'?[...e[k]||[]].sort():e[k]
  const fields=keyFields.filter(k=>previous.includes(k)||!same(value(original,k),value(updated,k)))
  if(fields.some(k=>['date','time','end','allDay'].includes(k)))fields.push('date','time','end','allDay')
  return [...new Set(fields)]
}
export function applyLocal(raw,edit){
  if(!raw||!edit?.fields)return edit
  const merged={...raw,source:'edit',fields:edit.fields}
  if(edit.fields.some(k=>k==='date'||k==='time')){
    merged.forecast=false
    delete merged.airDate
  }
  for(const field of edit.fields)if(keyFields.includes(field))merged[field]=edit[field]
  return merged
}
export function visibleSlots(master,manual,from,to,limit=Infinity,now){
  const pauses=manual['plan:'+groupKey(master)]?.pauses||[]
  if(!Number.isFinite(limit)||!pauses.length)return expand(master,from,to,limit,now).filter(e=>!blocked(manual,e))
  const result=[]
  const extra=Object.keys(master.exceptions||{}).length
  let cursor=from
  // Only midnight boundaries can straddle a pause. Skip the interior without
  // iterating every day of a long break, then filter the two boundary dates.
  const collect=end=>{
    if(cursor>end||result.length>=limit)return
    for(const row of expand(master,cursor,end,limit-result.length+extra+2,now)){
      if(!blocked(manual,row))result.push(row)
      if(result.length===limit)break
    }
  }
  for(const [a,b] of pauses){
    if(b<cursor)continue
    if(a>to||result.length>=limit)break
    collect(a)
    cursor=addDays(b,1)
  }
  collect(to)
  return result
}
export function manualRows(manual,base,from,to,exclude=new Set(),limit=Infinity){
  const byId=new Map(base.map(e=>[e.id,e])),result={}
  const changes=Object.values(manual).filter(e=>e?.source==='pattern').sort((a,b)=>a.from.localeCompare(b.from))
  if(changes.length)for(const raw of base){
    if(!raw.program)continue
    const day=broadcast(raw).date
    for(const delta of changes){
      if(delta.program!==raw.program||delta.from>day)continue
      const row=applyLocal(byId.get(raw.id),delta)
      if(delta.fields.includes('date'))row.date=delta.late?addDays(day,1):day
      row.airDate=day
      delete row.fields
      result[raw.id]=row
      byId.set(raw.id,row)
    }
  }
  for(const [id,e] of Object.entries(manual)){
    if(e?.source==='mute'||e?.source==='airing'||e?.source==='pattern')continue
    if(e?.repeat){
      const changes=Object.entries(e.exceptions||{})
      const size=Number.isFinite(limit)&&e.attending?limit+changes.length:limit
      for(const row of visibleSlots(e,manual,from,to,size))result[row.id]=row
      // A user can mark a single distant occurrence even on a daily series.
      if(Number.isFinite(limit)&&!e.attending)for(const [key,v] of changes){
        if(!v?.attending||key>horizon(e.repeat)&&v.date>horizon(e.repeat))continue
        const row=occurrence(e,key)
        if(row?.attending&&row.date>=from&&row.date<=to&&!blocked(manual,row))result[row.id]=row
      }
    }else if(!exclude.has(id))result[id]=applyLocal(byId.get(id),e)
  }
  // A cutoff is local to a known programme ID. It cannot hide similarly named shows.
  for(const e of base)if(!Object.hasOwn(result,e.id)&&blocked(manual,e))result[e.id]=null
  for(const [id,row] of Object.entries(result))if(row&&!row.seriesId&&blocked(manual,row))result[id]=null
  return result
}
export function overlap(a,b){
  if(!a.time||!b.time||a.allDay||b.allDay)return false
  const span=e=>{
    const t=Date.parse(e.date+'T'+e.time+':00+09:00')
    const end=e.end?Date.parse((e.end<e.time?addDays(e.date,1):e.date)+'T'+e.end+':00+09:00'):t+60000
    return [t,end]
  }
  const [s,t]=span(a),[u,v]=span(b)
  return s<v&&u<t
}
