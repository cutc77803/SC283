import {cleanPolicy} from './airing.js'
import {isDay,parseShared,url} from './model.js'
import {normalizeRule,slots,keyFields,scheduledEnd} from './recurrence.js'
const schema='sc283/calendar/1'
const keys=keyFields
const snapshot=e=>Object.fromEntries(keys.filter(k=>e[k]!==undefined).map(k=>[k,e[k]]))
const changesOf=row=>Object.fromEntries(Object.entries(row.exceptions||{}).map(([d,e])=>[d,e?{...snapshot(e),fields:e.fields}:null]))
const externalId=id=>/^birthday:\d{4}-\d\d-\d\d:[\p{L}々ー ]{1,80}$/u.test(id)||/^[a-zA-Z0-9_-]+:[a-zA-Z0-9_/:#.-]{1,220}$/.test(id)&&!id.startsWith('local:')&&!id.startsWith('birthday:')
export function calendarFile(manual){
  const events=[],edits=[]
  for(const [id,e] of Object.entries(manual)){
    if(e?.source==='personal'&&e.id.startsWith('local:')){
      events.push({...snapshot(e),id:e.id.slice(6),...(e.originalId?{originalId:e.originalId}:{}),...(e.originalGroup?{originalGroup:e.originalGroup}:{}),...(e.family?{family:e.family}:{}),...(e.retainedFrom?{retainedFrom:e.retainedFrom}:{}),...(e.repeat?{repeat:e.repeat,exceptions:changesOf(e)}:{})})
    }else if(e?.source==='mute'&&id.startsWith('cut:')){
      edits.push({id,stop:e.date,title:e.title,...(e.air?{air:true,after:!!e.after}:{})})
    }else if(e?.source==='airing'&&id.startsWith('plan:')){
      edits.push({id,policy:cleanPolicy(id,e)})
    }else if(e?.source==='pattern'&&id.startsWith('pattern:')){
      edits.push({id,pattern:{...snapshot(e),fields:e.fields,program:e.program,from:e.from,late:!!e.late}})
    }else if(externalId(id)&&(e===null||e?.source==='edit')){
      edits.push({id,row:e?{...snapshot(e),fields:e.fields,program:e.program}:null})
    }
  }
  return {schema,events,edits}
}
const bad=()=>{throw Error('Invalid calendar')}
function validated(e){
  if(!e||typeof e!=='object'||e.link&&!url(e.link)||typeof e.date!=='string'||!isDay(e.date))bad()
  for(const k of ['time','end','link','title','place','note','short','tags'])if(e[k]!=null&&typeof e[k]!=='string')bad()
  const [parsed]=parseShared({events:[{...e,id:'row'}]})
  if(e.leadMinutes!==undefined){
    if(![0,5,10,15,30,60,1440].includes(e.leadMinutes))bad()
    parsed.leadMinutes=e.leadMinutes
  }
  if(e.category!=null){
    if(typeof e.category!=='string'||e.category.length>32||/[\u0000-\u001f]/.test(e.category))bad()
    parsed.category=e.category
  }
  if(e.attending!==undefined){
    if(typeof e.attending!=='boolean')bad()
    parsed.attending=e.attending
  }
  return snapshot(parsed)
}
export function readCalendarFile(doc){
  if(doc?.schema&&![schema,'sc283/portable/1'].includes(doc.schema))bad()
  const events=parseShared(doc).map((base,i)=>{
    const row=doc.events[i],e={...validated(row),id:'local:'+base.id.slice(7),source:'personal'}
    if(row.originalId!==undefined){
      if(typeof row.originalId!=='string'||!externalId(row.originalId)||/^(?:pattern|cut|plan):/.test(row.originalId)||row.originalGroup!==undefined)bad()
      e.originalId=row.originalId
    }
    if(row.originalGroup!==undefined){
      if(typeof row.originalGroup!=='string'||!/^[\w.-]{1,100}$/.test(row.originalGroup))bad()
      e.originalGroup=row.originalGroup
    }
    if(row.family!==undefined){
      if(typeof row.family!=='string'||!/^local:[\w.-]{1,90}$/.test(row.family))bad()
      e.family=row.family
    }
    if(row.retainedFrom!==undefined){
      if(!e.family||row.repeat||typeof row.retainedFrom!=='string'||!isDay(row.retainedFrom)||row.retainedFrom<'1000-01-01'||row.retainedFrom>'9999-12-30')bad()
      e.retainedFrom=row.retainedFrom
    }
    if(!row.repeat)return e
    e.repeat=normalizeRule(e,row.repeat)
    if(row.exceptions&&(typeof row.exceptions!=='object'||Array.isArray(row.exceptions)))bad()
    const changes=Object.entries(row.exceptions||{})
    if(changes.length>3000)bad()
    e.exceptions={}
    for(const [d,v] of changes){
      if(!isDay(d)||!slots(e.repeat,d,d,1).length)bad()
      e.exceptions[d]=v===null?null:validated(v)
      if(v?.fields){
        if(!Array.isArray(v.fields)||!v.fields.every(k=>keys.includes(k)))bad()
        e.exceptions[d].fields=[...new Set(v.fields)]
      }
    }
    return e
  })
  const edits=doc.edits??[]
  if(!Array.isArray(edits)||edits.length>3000)bad()
  const seen=new Set()
  for(const {id,row,stop,title,air,after,policy,pattern} of edits){
    if(typeof id!=='string'||!externalId(id)||seen.has(id))bad()
    seen.add(id)
    if(id.startsWith('pattern:')){
      if(!pattern||typeof pattern.program!=='string'||!/^[\w.-]{1,100}$/.test(pattern.program)||!isDay(pattern.from)||
         id!=='pattern:'+pattern.program+':'+pattern.from||!Array.isArray(pattern.fields)||!pattern.fields.every(k=>keys.includes(k)))bad()
      events.push({id,override:{...validated(pattern),source:'pattern',id,program:pattern.program,from:pattern.from,late:!!pattern.late,fields:[...new Set(pattern.fields)]}})
      continue
    }
    if(id.startsWith('plan:')){
      events.push({id,override:cleanPolicy(id,policy)})
      continue
    }
    if(id.startsWith('cut:')){
      if(!isDay(stop)||typeof title!=='string'||!title.trim())bad()
      events.push({id,override:{source:'mute',id,date:stop,title:title.slice(0,250),cast:[],...(air===true?{air:true,after:after===true}:{})}})
      continue
    }
    const value=row===null?null:{...validated(row),id,source:'edit'}
    if(value&&typeof row.program==='string'&&/^[a-zA-Z0-9._-]{1,100}$/.test(row.program))value.program=row.program
    if(value&&row.fields){
      if(!Array.isArray(row.fields)||!row.fields.every(k=>keys.includes(k)))bad()
      value.fields=[...new Set(row.fields)]
    }
    events.push({id,override:value})
  }
  return events
}
// A newer backup can split an existing series under a new ID. Read the other
// local segments as well, so a merge cannot put both on the same dates.
export async function importState(db,events,extra=[]){
  if(!db.getKeys)return db.get(null)
  const ids=events.map(e=>'event:'+e.id)
  const local=events.length?(await db.getKeys()).filter(k=>k.startsWith('event:')):[]
  return db.get([...new Set([...extra,...ids,...local])])
}
export function extent(e){
  if(!e.repeat)return [e.retainedFrom||e.date,e.retainedFrom||e.date]
  return [e.repeat.start,e.repeat.rolling?'9999-12-30':scheduledEnd(e.repeat)]
}
export function importRows(events,current){
  const patch={},groups=new Map()
  for(const row of Object.values(current)){
    if(row?.source!=='personal'||(!row.repeat&&!row.family))continue
    const family=row.family||row.id
    if(!groups.has(family))groups.set(family,[])
    groups.get(family).push(extent(row))
  }
  for(const row of events){
    const key='event:'+row.id
    if(Object.hasOwn(current,key))continue
    const parts=groups.get(row.family||row.id)
    if(parts&&(row.repeat||row.family)){
      const [from,to]=extent(row)
      if(parts.some(([start,end])=>start<=to&&end>=from))continue
    }
    patch[key]=Object.hasOwn(row,'override')?row.override:row
  }
  return patch
}
// storage.local can return object keys in a different order after a round trip.
const canonical=(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v
export const equals=(a,b)=>JSON.stringify(a,canonical)===JSON.stringify(b,canonical)
const wrap=v=>v===undefined?[]:[v]
const unwrap=v=>v[0]
export function planSave(manual,updates,label){
  const changes=[]
  for(const [id,value] of Object.entries(updates)){
    if(equals(manual[id],value))continue
    changes.push({id,before:wrap(manual[id]),after:wrap(value)})
  }
  return {label,changes}
}
// The old calendarUndo record held the last edit directly. Preserve that step
// when upgrading. Only event deltas (never preferences or feeds) enter history.
export const historyLimit=30
const byteBudget=2*1024*1024
export function historyOf(record){
  if(Array.isArray(record?.undo)&&Array.isArray(record?.redo))return record
  return {undo:record?.changes?.length?[record]:[],redo:[]}
}
const sizeOf=record=>new TextEncoder().encode(JSON.stringify(record)).length
function nextHistory(record,plan,action){
  const {undo,redo}=historyOf(record)
  if(action==='undo'||action==='redo'){
    const stack=action==='undo'?undo:redo
    if(!equals(stack.at(-1),plan))throw Error('stale')
    return action==='undo'?{undo:undo.slice(0,-1),redo:[...redo,plan]}:{undo:[...undo,plan],redo:redo.slice(0,-1)}
  }
  const stack=[...undo,plan].slice(-historyLimit)
  let bytes=0
  for(let i=stack.length-1;i>=0;i--){
    bytes+=sizeOf(stack[i])
    if(bytes>byteBudget&&i<stack.length-1){stack.splice(0,i+1);break}
  }
  return {undo:stack,redo:[]}
}
// The caller holds sc283-local-calendar. Save one reversible action, including
// every part of a split, restore, or import, before releasing that lock.
export async function commitCalendar(db,plan,action='save',options={}){
  const extra=options.extra||{}
  if(!plan?.changes?.length){
    if(Object.keys(extra).length)await db.set(extra)
    return
  }
  const getKey=id=>'event:'+id
  const current=await db.get([...plan.changes.map(c=>getKey(c.id)),'calendarUndo',...Object.keys(extra)])
  if('expectedHistory' in options&&!equals(options.expectedHistory,current.calendarUndo))throw Error('stale')
  const undo=action==='undo',history=nextHistory(current.calendarUndo,plan,action)
  const drop=[],updates={...extra,calendarUndo:history}
  const prior={},created=[]
  for(const c of plan.changes){
    const key=getKey(c.id)
    if(!equals(current[key],unwrap(undo?c.after:c.before)))throw Error('stale')
    const value=unwrap(undo?c.before:c.after)
    if(value===undefined)drop.push(key)
    else updates[key]=value
  }
  for(const key of [...Object.keys(updates),...drop]){
    if(Object.hasOwn(current,key))prior[key]=current[key]
    else if(Object.hasOwn(updates,key))created.push(key)
  }
  // Never throw away a user's edits just to fit more history. Evict the
  // oldest steps first on quota pressure. Still keep the latest action.
  for(;;){
    try{await db.set(updates);break}
    catch(err){
      if(action!=='save'||history.undo.length<=1||!/quota/i.test(err.message))throw err
      history.undo.splice(0,Math.ceil((history.undo.length-1)/2))
    }
  }
  if(drop.length){
    try{await db.remove(drop)}
    catch(err){
      await db.set(prior)
      if(created.length)await db.remove(created)
      throw err
    }
  }
  const patch=Object.fromEntries(plan.changes.map(c=>[c.id,unwrap(undo?c.before:c.after)]))
  return {patch,history}
}
export async function applySave(db,plan,undo=false){
  const action=undo===true?'undo':undo||'save'
  return (await commitCalendar(db,plan,action))?.patch
}
