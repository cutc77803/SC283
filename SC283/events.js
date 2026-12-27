import {addDays,today} from './model.js'
import {airDate,groupKey,stopChange,rollingRule,finiteRule} from './airing.js'
import {series} from './series.js'
import {overridden,weekday,seriesChanges,rejoinRetained,relatedParts,ruleAt,occurrence,slots,scheduledEnd,visibleSlots} from './recurrence.js'

export const isTemplate=e=>e?.source==='personal'&&!!e?.repeat
export const earliest='1000-01-01'
export function grouped(e,raw){
  if(!e)return false
  if(e.seriesId||isTemplate(e))return true
  const k=e.program
  return !!(k&&(k.startsWith('annual_')||series[k]?.freq||series[k]?.status==='在播'||raw.some(r=>r.program===k&&r.id!==e.id)))
}
export function nativeRule(e){
  const s=series[e.program],d=airDate(e)
  if(e.program?.startsWith('annual_'))return {freq:'yearly',start:d,days:[],every:1,count:0,until:''}
  if(![7,14,'weekdays'].includes(s?.freq))return {freq:'listed',start:d,every:1,days:[]}
  return {freq:'weekly',start:d,days:s.freq==='weekdays'?[1,2,3,4,5]:[weekday(d)],every:s.freq===14?2:1,count:0,until:'',rolling:true}
}
export function sameRule(a,b){
  return !!(a&&b&&a.freq===b.freq&&a.start===b.start&&a.every===b.every&&(a.through||'')===(b.through||'')&&!!a.rolling===!!b.rolling&&
    (a.count||0)===(b.count||0)&&(a.until||'')===(b.until||'')&&String(a.days)===String(b.days))
}
export function groupTitle(e){
  return e.source==='edit'?e.title:series[e.program]?.title||e.title.replace(/ #\d+$/,'')
}
// Only explicit series identifiers connect segments. Never infer a link from a name or label.
const starts=e=>e.repeat?.start||airDate(e)
const followers=(manual,k)=>Object.values(manual).filter(m=>m?.source==='personal'&&m.originalGroup===k)
function updateSegments(parts,original,row,rule){
  const fields=overridden(original,row)
  const updates={}
  if(!fields.length)return updates
  for(const part of parts){
    const values={...part}
    for(const field of fields)values[field]=field==='date'?(row.date===rule.start?starts(part):addDays(starts(part),1)):row[field]
    if(!values.time)values.leadMinutes=0
    updates[part.id]=values
  }
  return updates
}
const maxDate='9999-12-30'
const lastDate=m=>m.repeat?m.repeat.rolling?maxDate:scheduledEnd(m.repeat):airDate(m)
// A split creates an internal stop on the earlier segment. Don't present that
// artificial stop as the end of an edit covering all subsequent segments.
export function editDraft(manual,master,key,scope){
  const draft=scope==='future'?{...occurrence(master,key,true),repeat:ruleAt(master,key)}:{...master}
  if(scope==='part')return draft
  const others=relatedParts(manual,master).filter(m=>!m.retainedFrom&&m.id!==master.id&&starts(m)>starts(master)).sort((a,b)=>starts(a).localeCompare(starts(b)))
  if(!others.length)return draft
  const tail=others.at(-1),rule=draft.repeat
  if(tail.repeat?.rolling)draft.repeat=rollingRule(rule,tail.repeat.through||'')
  else if(tail.repeat&&!tail.repeat.count&&!tail.repeat.until)draft.repeat=finiteRule(rule,'')
  else{
    const end=lastDate(tail)
    if(end<rule.start)return draft
    draft.repeat=finiteRule(rule,end)
    if(tail.repeat?.count){
      let count=0
      for(const part of [{repeat:rule},...others]){
        count+=part.repeat?slots(part.repeat,part.repeat.start,end,1000-count).length:1
        if(count>=1000)break
      }
      if(count>0&&count<1000)draft.repeat={...draft.repeat,count,until:''}
    }
  }
  return draft
}
function checkBounds(manual,master,key,scope,row){
  const parts=relatedParts(manual,master)
  const first=row.repeat?slots(row.repeat,row.repeat.start,maxDate,1)[0]:airDate(row)
  const stop=lastDate(row)
  for(const m of parts){
    if(m.retainedFrom)continue
    if(m===master){
      if(scope==='future'&&first<key&&slots(m.repeat,first,addDays(key,-1),1).length)throw Error('earlier segment')
    }else if(starts(m)<starts(master)){
      if(first<=lastDate(m))throw Error('earlier segment')
    }else if(scope==='part'&&stop>=starts(m))throw Error('later segment')
  }
}
// Changing only the ending must not flatten a time/weekday change into the
// first segment. Allocate a requested total against the actual segment rules.
function changeEnd(parts,requested,updates){
  let remaining=requested.count
  const sorted=parts.sort((a,b)=>starts(a).localeCompare(starts(b)))
  for(let i=0;i<sorted.length;i++){
    const m=sorted[i],r=m.repeat,next=sorted[i+1]
    const boundary=next?addDays(starts(next),-1):maxDate
    let repeat
    if(requested.count){
      if(!remaining){updates[m.id]=undefined;continue}
      const n=slots(finiteRule(r,''),r.start,boundary,remaining).length
      if(n)repeat=n===remaining?{...finiteRule(r,''),count:n}:finiteRule(r,boundary)
      remaining-=n
    }else{
      const end=requested.until&&requested.until<boundary?requested.until:boundary
      if(slots(finiteRule(r,''),r.start,end,1).length){
        repeat=end<maxDate?finiteRule(r,end):requested.rolling?
          rollingRule(finiteRule(r,''),requested.through>=r.start?requested.through:''):finiteRule(r,requested.until)
      }
    }
    if(!repeat){updates[m.id]=undefined;continue}
    const exceptions=Object.fromEntries(Object.entries(m.exceptions||{}).filter(([d])=>slots(repeat,d,d,1).length))
    updates[m.id]={...m,repeat,exceptions}
  }
}
export function editSchedule(manual,master,key,scope,original,row,newId){
  if(scope==='one')return seriesChanges(master,key,scope,row)
  const same=sameRule(original.repeat,row.repeat)
  if(same&&!overridden(original,row).length)return {}
  if(!same&&scope!=='all')checkBounds(manual,master,key,scope,row)
  const affected=relatedParts(manual,master).filter(m=>m.id!==master.id&&(scope==='all'||starts(m)>=key))
  const later=affected.filter(m=>!m.retainedFrom)
  const endOnly=!same&&scope!=='part'&&later.length&&later.every(m=>m.repeat)&&row.repeat&&
    sameRule(finiteRule(original.repeat,''),finiteRule(row.repeat,''))
  const segment=same||endOnly?{...row,repeat:scope==='future'?ruleAt(master,key):master.repeat}:row
  const updates=seriesChanges(master,key,scope==='part'?'all':scope,segment,newId)
  if(scope==='part')return rejoinRetained(manual,updates)
  if(same||endOnly){
    Object.assign(updates,updateSegments(affected,original,row,original.repeat))
    if(endOnly)changeEnd([updates[newId]||updates[master.id],...later.map(m=>updates[m.id]||m)],row.repeat,updates)
  }else{
    // Keep skips and single-date changes when their dates still occur in the new series.
    const next=updates[newId]||updates[master.id]
    for(const m of affected){
      if(m.retainedFrom)continue
      if(next?.repeat)for(const [d,v] of Object.entries(m.exceptions||{})){
        if(slots(next.repeat,d,d,1).length)next.exceptions[d]=v
      }
      updates[m.id]=undefined
    }
  }
  return rejoinRetained(manual,updates)
}
// Render the same projected rows that saving the editor would create. Do
// not persist a proposal, and do not include rows from before the chosen scope.
export function projectEdit(manual,master,key,scope,original,row){
  const temp='preview'
  const delta=editSchedule(manual,master,key,scope,original,row,temp)
  const result=[],targets=relatedParts(manual,master)
  if(delta[temp])targets.push(delta[temp])
  for(const prior of targets){
    if(scope==='part'&&prior.id!==master.id)continue
    let part=Object.hasOwn(delta,prior.id)?delta[prior.id]:prior
    if(!part)continue
    if(scope==='future'&&prior.id===master.id){
      if(delta[temp])continue
      if(part===prior)part={...part,repeat:ruleAt(part,key),date:occurrence(part,key,true).date,
        exceptions:Object.fromEntries(Object.entries(part.exceptions||{}).filter(([d])=>d>=key))}
    }
    if(scope==='future'&&prior.id!==master.id&&prior.id!==temp&&starts(prior)<key)continue
    result.push(part)
  }
  return result
}
export function previewParts(manual,parts,from,limit=6){
  const result=[]
  for(const part of parts){
    if(!part.repeat){
      if(airDate(part)>=from)result.push(part)
      continue
    }
    result.push(...visibleSlots(part,manual,from,maxDate,limit))
  }
  return result.sort(compareDate).slice(0,limit)
}
export function previewEdit(manual,master,key,scope,original,row,limit=6){
  return previewParts(manual,projectEdit(manual,master,key,scope,original,row),row.repeat.start,limit)
}
export function endGroup(manual,item,scope){
  if(scope==='one')return {[item.id]:null}
  const key=item.program
  const updates=stopChange(key,groupTitle(item),scope==='all'?earliest:airDate(item),scope==='last')
  const from=updates['cut:'+key].date
  for(const m of followers(manual,key))if(starts(m)>=from)updates[m.id]=undefined
  return updates
}
export function applyGroup(manual,context,original,row,id){
  const {item,scope,rule}=context,k=item.program
  const from=scope==='all'?earliest:airDate(item)
  if(sameRule(rule,row.repeat)){
    const key='pattern:'+k+':'+from
    const prior=manual[key]
    const {repeat,...values}=row
    const fields=overridden(original,row,prior?.fields||[])
    if(!fields.length)return {}
    const updates={[key]:{...values,id:key,source:'pattern',program:k,from,fields,late:row.date!==rule.start}}
    // Later changes to other fields remain in place when editing the whole group.
    const changed=overridden(original,row)
    for(const [key2,r] of Object.entries(manual)){
      if(r?.source!=='pattern'||r.program!==k||r.from<=from)continue
      const remaining=r.fields.filter(f=>!changed.includes(f))
      if(remaining.length!==r.fields.length)updates[key2]=remaining.length?{...r,fields:remaining}:undefined
    }
    return Object.assign(updates,updateSegments(followers(manual,k).filter(m=>starts(m)>=from),original,row,rule))
  }
  // Replacing the recurrence detaches it locally. The source and its earlier
  // dates are left intact. Undo restores the new entry and cutoff together.
  const stop=endGroup(manual,item,scope)
  const old=manual['cut:'+k]
  if(old&&old.date<from)delete stop[old.id]
  return {...stop,[id]:{...row,id,program:'',originalGroup:k,source:'personal',forecast:false}}
}
export function promoteOne(original,row,id){
  if(!original||original.source==='personal'||!row.repeat)return {[row.id]:row}
  const {fields,...local}=row
  return {[original.id]:null,[id]:{...local,id,program:'',originalId:original.id,source:'personal',forecast:false}}
}
export function restoreOriginal(manual,id){
  const patch={[id]:undefined}
  const key=id.startsWith('cut:')?id.slice(4):''
  for(const item of Object.values(manual)){
    if(item?.source!=='personal')continue
    if(key?item.originalGroup===key:item.originalId===id)patch[item.id]=undefined
  }
  return patch
}
export function attendance(manual,row,active){
  const patch={...row,attending:active}
  if(row.source==='personal')return patch
  const old=manual[row.id]
  if(old&&old.source==='edit'&&!old.fields)return {...old,attending:active}
  return {...patch,source:'edit',fields:[...new Set([...old?.fields||[],'attending'])]}
}
export function manageList(raw,manual,active,day=today()){
  const singles=[],repeated=[],sets=new Map()
  for(const item of raw){
    if(item.program){
      if(!sets.has(item.program))sets.set(item.program,[])
      sets.get(item.program).push(item)
    }else if(active.get(item.id))singles.push(active.get(item.id))
  }
  for(const [k,items] of sets){
    if(!grouped(items[0],items)){
      if(active.get(items[0].id))singles.push(active.get(items[0].id))
      continue
    }
    const rows=items.map(r=>active.get(r.id)).filter(Boolean).sort(compareDate)
    const next=rows.find(e=>e.date>=day)
    const item=next||rows.at(-1)
    if(!item)continue
    repeated.push({item,next,key:k,title:groupTitle(item),cast:[...new Set(items.flatMap(r=>r.cast))],native:true})
  }
  for(const m of Object.values(manual)){
    if(m?.source!=='personal')continue
    if(m.repeat)repeated.push({item:m,key:groupKey(m),title:m.title,cast:m.cast})
    else singles.push(m)
  }
  singles.sort((a,b)=>Number(a.date<day)-Number(b.date<day)||(a.date<day?-1:1)*compareDate(a,b))
  return {repeated,singles}
}
function compareDate(a,b){return (a.date+(a.time||'')).localeCompare(b.date+(b.time||''))}
