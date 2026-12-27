import {equals,extent,planSave,commitCalendar,importState} from './local-calendar.js'
import {calendarKeys,restoreSnapshot,restoredSettings} from './backup.js'
import {slots,ruleAt,normalizeRule,keyFields} from './recurrence.js'
import {finiteRule,groupKey} from './airing.js'
import {addDays} from './model.js'

const latest='9999-12-30'
const fresh=()=>'local:'+crypto.randomUUID()
const payload=row=>Object.hasOwn(row,'override')?row.override:row
const manualOf=state=>Object.fromEntries(Object.entries(state).filter(([k])=>k.startsWith('event:')).map(([k,v])=>[k.slice(6),v]))
const byId=rows=>Object.fromEntries(rows.map(r=>[r.id,payload(r)]))
const personal=e=>e?.source==='personal'
const owner=e=>e.family||e.id
const ordered=xs=>[...xs||[]].sort()
function fieldsOf(e){
  if(!e)return e
  const result={}
  for(const k of keyFields){
    const v=e[k]
    if(Array.isArray(v)){if(v.length)result[k]=ordered(v)}
    else if(v)result[k]=v
  }
  if(e.fields)result.fields=ordered(e.fields)
  return result
}
// Backups omit transient data, empty optional fields and some default values.
function comparable(e){
  if(!e||['airing','mute'].includes(e.source))return e
  const {source,program,from,late,originalId,originalGroup,retainedFrom,repeat}=e
  const exceptions=Object.fromEntries(Object.entries(e.exceptions||{}).map(([k,v])=>[k,fieldsOf(v)]))
  return {...fieldsOf(e),source,program:program||'',from,late:!!late,originalId,originalGroup,retainedFrom,
    family:personal(e)?owner(e):undefined,repeat,exceptions}
}
const identical=(a,b)=>equals(comparable(a),comparable(b))

// A split may introduce several new IDs, a pause and a suppression of a
// built-in schedule. Decide on the associated records together.
function groupsFor(local,incoming){
  const links=new Map()
  function root(id){
    let k=id
    while(links.has(k))k=links.get(k)
    if(k!==id)links.set(id,k)
    return k
  }
  function link(a,b){
    const x=root(a),y=root(b)
    if(x!==y)links.set(x,y)
  }
  for(const table of [local,incoming])for(const [id,e] of Object.entries(table)){
    if(!personal(e))continue
    link(id,owner(e))
    if(e.repeat||e.family)link(id,'plan:'+groupKey(e))
    if(e.originalId)link(id,e.originalId)
    if(e.originalGroup)link(id,'cut:'+e.originalGroup)
  }
  const groups=new Map()
  for(const [id,e] of Object.entries(incoming)){
    const key=root(id)
    if(!groups.has(key))groups.set(key,{local:{},incoming:{}})
    groups.get(key).incoming[id]=e
  }
  for(const [id,e] of Object.entries(local)){
    const group=groups.get(root(id))
    if(group)group.local[id]=e
  }
  return groups.values()
}
function related(a,b){
  if(!personal(a)||!personal(b))return false
  if(a.originalId&&a.originalId===b.originalId)return true
  if(owner(a)!==owner(b)&&(!a.originalGroup||a.originalGroup!==b.originalGroup))return false
  const [x,y]=extent(a),[u,v]=extent(b)
  return x<=v&&u<=y
}
function duplicate(incoming,makeId){
  const patch={},names=new Map()
  const newName=id=>{
    if(!names.has(id))names.set(id,makeId())
    return names.get(id)
  }
  for(const e of Object.values(incoming)){
    if(!personal(e))continue
    const {originalId,originalGroup,program,...one}=e
    const id=newName(e.id)
    const copy={...one,id}
    if(e.family)copy.family=newName(e.family)
    patch[id]=copy
    const pause=incoming['plan:'+groupKey(e)]
    if(pause?.pauses?.length&&groupKey(copy)){
      const key='plan:'+groupKey(copy)
      patch[key]={...pause,id:key,listed:false,resumeAfter:''}
    }
  }
  return patch
}
function subtract(ranges,from,to){
  return ranges.flatMap(([a,b])=>{
    if(b<from||a>to)return [[a,b]]
    const out=[]
    if(a<from)out.push([a,addDays(from,-1)])
    if(b>to)out.push([addDays(to,1),b])
    return out
  })
}
// Retain the original weekday phase, month-day or leap-day anchor after
// trimming. Each uncovered range becomes a rule, never thousands of records.
function clipped(e,a,b,id){
  const start=slots(e.repeat,a,b,1)[0]
  if(!start)return
  const date=e.repeat.start===e.date?start:addDays(start,1)
  let repeat=ruleAt(e,start)
  if(b<latest&&b<extent(e)[1])repeat=finiteRule(repeat,b)
  const exceptions=Object.fromEntries(Object.entries(e.exceptions||{}).filter(([d])=>d>=start&&d<=b))
  return {...e,id,date,family:owner(e),repeat:normalizeRule({date,time:e.time},repeat),exceptions}
}
function fillGaps(local,incoming,makeId){
  const originals=Object.values(local).filter(personal)
  const rows=Object.values(incoming).filter(personal)
  if(!originals.length||!rows.length||[...originals,...rows].some(e=>!e.repeat||e.originalId||e.originalGroup))return {}
  if(new Set([...originals,...rows].map(owner)).size!==1)return {}
  const patch={},family=owner(originals[0])
  for(const e of rows){
    let ranges=[extent(e)]
    for(const other of originals){
      const [a,b]=extent(other)
      ranges=subtract(ranges,a,b)
      // Add only missing single-date edits when the base pattern agrees.
      if(!equals(finiteRule(e.repeat,''),finiteRule(other.repeat,'')))continue
      for(const [key,v] of Object.entries(e.exceptions||{})){
        if(Object.hasOwn(other.exceptions||{},key)||!slots(other.repeat,key,key,1).length)continue
        const row=patch[other.id]||other
        patch[other.id]={...row,exceptions:{...row.exceptions,[key]:v}}
      }
    }
    for(const [a,b] of ranges){
      const id=Object.hasOwn(local,e.id)||Object.hasOwn(patch,e.id)?makeId():e.id
      const part=clipped(e,a,b,id)
      if(part)patch[id]=part
    }
  }
  if(Object.values(patch).some(e=>e?.family===family)){
    for(const e of originals)if(!e.family)patch[e.id]={...patch[e.id]||e,family}
  }
  if(Object.keys(patch).length)for(const [id,e] of Object.entries(incoming)){
    if(!personal(e)&&!Object.hasOwn(local,id))patch[id]=e
  }
  return patch
}

export function reviewImport(events,current,makeId=fresh){
  const local=structuredClone(manualOf(current)),incoming=byId(events)
  const additions={},conflicts=[]
  let same=0
  for(const group of groupsFor(local,incoming)){
    const before=group.local,after=group.incoming,localRows=Object.values(before)
    const edits=Object.entries(after).filter(([id,e])=>!Object.hasOwn(before,id)||!identical(e,before[id]))
    same+=Object.keys(after).length-edits.length
    if(!edits.length)continue
    const collision=edits.some(([id,e])=>Object.hasOwn(before,id)||localRows.some(old=>related(old,e)))
    if(!collision){Object.assign(additions,Object.fromEntries(edits));continue}
    const replace=Object.fromEntries(edits)
    // "Use backup" chooses the shown version of this linked group, so a
    // shorter series cannot keep a detached future segment or its old pause.
    // A policy-only import is not a request to delete a personal schedule.
    const incomingSeries=Object.values(after).some(personal)
    for(const [id,e] of Object.entries(before)){
      if(Object.hasOwn(after,id))continue
      const superseded=personal(e)&&(e.originalId&&Object.hasOwn(after,e.originalId)||
        e.originalGroup&&Object.hasOwn(after,'cut:'+e.originalGroup))
      if(superseded||incomingSeries&&(personal(e)||id.startsWith('plan:user_')))replace[id]=undefined
    }
    const copy=duplicate(after,makeId),merge=fillGaps(before,after,makeId)
    const choices={keep:{},replace}
    if(Object.keys(merge).length)choices.merge=merge
    if(Object.keys(copy).length)choices.copy=copy
    conflicts.push({...group,choices})
  }
  return {local,events,additions,same,conflicts}
}
export function importPlan(review,selected,label){
  const updates={...review.additions}
  review.conflicts.forEach((g,i)=>{
    const choice=selected[i]||'keep'
    if(!Object.hasOwn(g.choices,choice))throw Error('unavailable choice')
    Object.assign(updates,g.choices[choice])
  })
  return planSave(review.local,updates,label)
}
// Never hold a storage lock while a user compares two copies.
export async function prepareImport(db,events,portable){
  const current=await importState(db,events,portable?['prefs',...calendarKeys]:[])
  const review=reviewImport(events,current)
  if(portable)review.settings=restoreSnapshot(portable,current)
  return review
}
export async function commitImport(db,review,plan,portable){
  const current=await importState(db,review.events,portable?['prefs',...calendarKeys]:[])
  if(review.events.length&&!equals(review.local,manualOf(current)))throw Error('stale')
  if(portable&&review.settings&&!equals(review.settings,restoreSnapshot(portable,current)))throw Error('stalePrefs')
  const extra=portable?restoredSettings(portable,current):{}
  return commitCalendar(db,plan,'save',{extra})
}
