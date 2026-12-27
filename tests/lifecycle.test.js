import test from 'node:test'
import assert from 'node:assert/strict'
import {slotId,normalizeRule,expand,slots,occurrence,ruleAt,seriesChanges,rejoinRetained,visibleSlots,manualRows,endSchedule,extendSchedule,scheduledEnd} from '../SC283/recurrence.js'
import {editDraft,editSchedule,previewEdit,endGroup} from '../SC283/events.js'
import {airDate,groupKey,policyChange,horizon} from '../SC283/airing.js'
import {addDays} from '../SC283/model.js'
import {calendarFile,readCalendarFile,importRows,importState,planSave,applySave} from '../SC283/local-calendar.js'

const first='2027-01-04',d=n=>addDays(first,n),now='2027-01-15'
const entry={id:'local:case',date:first,source:'personal',time:'20:30',end:'21:00',cast:[],title:'Test'}
function make(spec={},row=entry){
  return {...row,repeat:normalizeRule(row,{start:row.date,freq:'weekly',days:[1],...spec})}
}
const replace=(state,delta)=>Object.fromEntries(Object.entries({...state,...delta}).filter(([,v])=>v!==undefined))
const stateFor=m=>({[m.id]:m})
const roundtrip=m=>Object.fromEntries(readCalendarFile(JSON.parse(JSON.stringify(calendarFile(m)))).map(e=>[e.id,e.override===undefined?e:e.override]))
const dates=(m,start=d(-5),end=d(60))=>Object.values(m).filter(e=>e?.source==='personal').flatMap(e=>e.repeat?expand(e,start,end,Infinity,now):[e]).map(airDate).sort()
const moved=(m,key,date)=>seriesChanges(m,key,'one',{...occurrence(m,key),date})[m.id]
const weekly=make({rolling:true})
const key=d(14)
const split=(m,k,changes,newId='local:tail')=>{
  const before=editDraft(stateFor(m),m,k,'future')
  return editSchedule(stateFor(m),m,k,'future',before,{...before,...changes},newId)
}
test('a late-week first date cannot disappear behind a month-end rolling limit',()=>{
  const day='2027-01-31',m=make({rolling:true},{...entry,date:day})
  assert.equal(horizon(m.repeat,'2026-12-01'),'2027-02-28')
  assert.deepEqual(expand(m,day,'2027-05-31',Infinity,'2026-12-01').map(airDate),['2027-02-01','2027-02-08','2027-02-15','2027-02-22'])
  assert.deepEqual(roundtrip(stateFor(m))[m.id].repeat,m.repeat)
})
test('a finite renewal adds a real date even across short months, multi-month intervals and leap years',()=>{
  for(const [start,freq,every,next] of [
    ['2027-01-31','monthly',1,'2027-03-31'],
    ['2027-01-14','monthly',4,'2027-05-14'],
    ['2028-02-29','yearly',1,'2032-02-29'],
    ['2027-01-04','weekly',12,'2027-03-29']
  ]){
    const m=make({freq,count:1,every},{...entry,date:start})
    const r=extendSchedule(m.repeat,false,now)
    assert.equal(scheduledEnd(r),next)
    assert.deepEqual(slots(r,start,'2033-12-31'),[start,next])
    assert.equal(m.repeat.count,1)
  }
})
test('rolling month transitions catch up after a long closure, once per date, without changing the template',()=>{
  const m={...weekly,exceptions:{[d(14)]:null}}
  const copy=structuredClone(m)
  for(const [day,to] of [['2026-12-29','2027-01-31'],['2027-01-01','2027-02-28'],['2027-11-30','2027-12-31'],['2028-01-01','2028-02-29']]){
    const results=expand(m,first,'2030-02-01',Infinity,day).map(airDate)
    assert.equal(results.length,new Set(results).size)
    assert.equal(results.includes(d(14)),false)
    assert.ok(results.at(-1)<=to&&addDays(results.at(-1),7)>to)
    assert.deepEqual(m,copy)
  }
})
test('save without changes does not split the schedule or overwrite the last undo',()=>{
  const e=editDraft(stateFor(weekly),weekly,key,'future')
  assert.deepEqual(editSchedule({},weekly,key,'future',e,{...e},'local:tail'),{})
})
test('deleting after a date removes an earlier slot postponed beyond it and retains a later slot advanced into it',()=>{
  const m=moved(moved(weekly,first,d(23)),d(21),d(6))
  const active=stateFor(m)
  const delta=endSchedule(active,m,d(7),'last',()=>'local:retained')
  const after=roundtrip(replace(active,delta))
  assert.deepEqual(dates(after),[d(6),d(7)])
  assert.equal(after[m.id].exceptions[first],null)
  assert.equal(after[m.id].repeat.until,d(7))
  assert.equal(after['local:retained'].family,m.id)
  assert.deepEqual(dates(replace(after,endSchedule(after,after[m.id],d(7),'all'))),[])
})
test('a moved occurrence is a date boundary in both inclusive and exclusive deletion',()=>{
  const m=moved(weekly,key,d(22)),state=stateFor(m)
  assert.deepEqual(dates(replace(state,endSchedule(state,m,key,'last'))),[first,d(7),d(21),d(22)])
  assert.deepEqual(dates(replace(state,endSchedule(state,m,key,'future'))),[first,d(7),d(21)])
  assert.deepEqual(dates(replace(state,endSchedule(state,m,key,'one'))).slice(0,4),[first,d(7),d(21),d(28)])
})
test('cutoffs for official series also use the actual rescheduled day',()=>{
  const raw={...entry,id:'show:test:2027-01-18',source:'program',program:'test',date:key}
  const shifted={...raw,date:d(2),source:'edit',fields:['date','time','end','allDay']}
  const cut=endGroup({},{...raw,date:d(7)},'last')
  const earlier=manualRows({...cut,[raw.id]:shifted},[raw],first,d(20))[raw.id]
  assert.equal(earlier.date,d(2))
  assert.equal(manualRows({...cut,[raw.id]:{...shifted,date:d(21)}},[raw],first,d(21))[raw.id],null)
})
test('late-night and all-day slots use the displayed Japanese date for cutoffs',()=>{
  for(const m of [make({start:first},{...entry,date:d(1),time:'03:00',end:'04:00'}),make({},{...entry,time:'02:30',end:'03:30'}),make({},{...entry,time:'',end:'',allDay:true})]){
    const current=stateFor(m),day=airDate(occurrence(m,key))
    const delta=endSchedule(current,m,key,'last')
    assert.deepEqual(dates(replace(current,delta)),[addDays(day,-14),addDays(day,-7),day])
  }
})
test('further parts retain their own times when editing the full series without changing cadence',()=>{
  const state=roundtrip(split(weekly,key,{time:'22:00',end:'23:00'})),head=state[entry.id]
  const draft=editDraft(state,head,first,'all')
  assert.ok(draft.repeat.rolling)
  const updated=replace(state,editSchedule(state,head,first,'all',draft,{...draft,title:'New title'},'local:unused'))
  assert.ok(updated['local:tail'].repeat.rolling)
  assert.equal(updated['local:tail'].title,'New title')
  assert.equal(updated['local:tail'].time,'22:00')
  assert.equal(updated[entry.id].repeat.until,d(13))
  assert.deepEqual(dates(updated),dates(state))
})
test('change cadence after a split without silently cutting off the rolling tail or losing aligned exceptions',()=>{
  const state=roundtrip(split({...weekly,exceptions:{[d(28)]:null}},key,{place:'B'})),head=state[entry.id]
  const draft=editDraft(state,head,first,'all')
  const changed=editSchedule(state,head,first,'all',draft,{...draft,repeat:{...draft.repeat,every:2}},'local:new')
  const updated=roundtrip(replace(state,changed))
  assert.deepEqual(dates(updated),[first,key,d(42)])
  assert.ok(updated[entry.id].repeat.rolling)
  assert.equal(Object.keys(updated).length,1)
})
test('counted multi-day series retain remaining count across a split and reject overlap edits',()=>{
  const m=make({days:[1,3],count:12})
  const state=split(m,key,{place:'East'})
  const head=state[m.id],tail=state['local:tail']
  assert.equal(tail.repeat.count,8)
  assert.equal(editDraft(state,head,d(2),'future').repeat.count,11)
  assert.equal(editDraft(state,head,first,'all').repeat.count,12)
  assert.throws(()=>editSchedule(state,head,first,'part',head,{...head,repeat:{...head.repeat,until:d(19)}},'local:bad'),/later segment/)
  const early={...tail,date:d(7),repeat:{...tail.repeat,start:d(7)}}
  assert.throws(()=>editSchedule(state,tail,key,'part',tail,early,'local:bad'),/earlier segment/)
})
test('temporary pauses filter boundary nights and do not hide the first reminder after resumption',()=>{
  const m=make({freq:'daily',start:first},{...entry,date:d(1),time:'03:00',end:'04:00'})
  const gap=policyChange({},groupKey(m),'Test',{pauses:[[first,d(8)],[d(10),d(12)]]})
  assert.deepEqual(visibleSlots(m,gap,first,d(22),4).map(airDate),[d(9),d(13),d(14),d(15)])
  assert.equal(visibleSlots(m,gap,d(9),d(22),1)[0].date,d(10))
  assert.equal(visibleSlots(m,gap,d(2),d(7),2).length,0)
  const active={...gap,...stateFor(m)}
  assert.deepEqual(Object.keys(endSchedule(active,m,key,'all')).sort(),Object.keys(active).sort())
})
test('a distant one-off RSVP appears on the home page beyond the first six dates',()=>{
  const m=make({freq:'daily'})
  const state=seriesChanges(m,d(125),'one',{...occurrence(m,d(125)),attending:true})
  const rows=Object.values(manualRows(state,[],first,'9999-12-30',new Set(),6))
  assert.deepEqual(rows.filter(e=>e.attending).map(airDate),[d(125)])
  assert.ok(rows.length<=7)
})
test('failed storage removal rolls back the first write including its undo record',async()=>{
  const prev={changes:[],label:'Previous'},before={'event:local:case':weekly,'event:local:other':entry,calendarUndo:prev}
  const db={state:structuredClone(before),get(){return this.state},set(v){Object.assign(this.state,v)},remove(){throw Error('quota')}}
  const plan=planSave({[weekly.id]:weekly,'local:other':entry},{[weekly.id]:{...weekly,title:'Changed'},'local:other':undefined},'B')
  await assert.rejects(applySave(db,plan),/quota/)
  assert.deepEqual(db.state,before)
})
test('count-limited recurrence agrees with day-by-day generation in late windows',()=>{
  for(const freq of ['weekly','daily'])for(const every of [1,2,3,7,14])for(let anchor=0;anchor<7;anchor++){
    const start=d(anchor),rule=make({freq,every,days:[0,2,3,6],count:29},{...entry,date:start}).repeat
    const reference=[]
    for(let i=anchor;i<900&&reference.length<29;i++){
      if(freq==='daily'?(i-anchor)%every===0:((Math.floor(i/7)%every)===0&&rule.days.includes((i+1)%7)))reference.push(d(i))
    }
    for(const offset of [0,1,7,12,23,74,111,200,580]){
      const range=reference.filter(e=>e>=d(offset)&&e<=d(offset+60))
      assert.deepEqual(slots(rule,d(offset),d(offset+60)),range)
    }
  }
})

test('renew after an early reschedule and a cutoff restores the moved day exactly once, even after backup',()=>{
  const original=moved(weekly,d(21),d(4)),before=stateFor(original)
  const after=roundtrip(replace(before,endSchedule(before,original,d(7),'last',()=>'local:early')))
  const m=after[weekly.id]
  assert.equal(after['local:early'].retainedFrom,d(21))
  for(const auto of [false,true]){
    const repeat=extendSchedule(m.repeat,auto,now)
    const patch=rejoinRetained(after,stateFor({...m,repeat}))
    assert.equal(Object.keys(patch).length,2)
    const renewed=roundtrip(replace(after,patch))
    assert.equal(renewed['local:early'],undefined)
    assert.deepEqual(dates(renewed),dates(before))
    assert.deepEqual(dates(after),[first,d(4),d(7)])
  }
  const draft=editDraft(after,m,first,'all')
  assert.equal(draft.repeat.until,d(7))
  const edited=editSchedule(after,m,first,'all',draft,{...draft,repeat:weekly.repeat},'local:new')
  assert.deepEqual(dates(replace(after,edited)),dates(before))
  const file=calendarFile(after)
  file.events.find(e=>e.retainedFrom).retainedFrom='invalid'
  assert.throws(()=>readCalendarFile(file))
})
test('a moved future slot remains visible before the rolling horizon reaches its original date',()=>{
  const original=moved(weekly,d(105),d(5))
  assert.equal(expand(original,first,d(7),10,now).filter(e=>e.date===d(5)).length,1)
  assert.deepEqual(expand(original,d(104),d(106),10,d(105)),[])
})
test('calendar merges skip overlapping parts of the same series but allow unrelated events with identical titles',async()=>{
  const incoming=split(weekly,key,{place:'A'}),different={...weekly,id:'local:another'}
  const records=readCalendarFile(calendarFile({...incoming,...stateFor(different)}))
  const storage={'event:local:case':weekly,prefs:{},unrelated:1}
  const db={getKeys:async()=>Object.keys(storage),get:async keys=>Object.fromEntries(keys.filter(k=>Object.hasOwn(storage,k)).map(k=>[k,storage[k]]))}
  const current=await importState(db,records.slice(1),['prefs'])
  assert.equal(current.unrelated,undefined)
  assert.deepEqual(current.prefs,{})
  assert.deepEqual(Object.keys(importRows(records,current)),['event:local:another'])
  assert.equal(Object.keys(importRows(records,{})).length,3)
  assert.equal(Object.keys(importRows(records,{'event:local:case':incoming[weekly.id]})).length,2)
})

test('changing only the ending preserves differently timed segments across all four end modes',()=>{
  const state=roundtrip(split(weekly,key,{time:'22:00',end:'22:30'})),head=state[weekly.id]
  const draft=editDraft(state,head,first,'all')
  for(const options of [{count:5},{until:d(30)},{}, {count:2}]){
    const repeat=make(options).repeat
    const updated=roundtrip(replace(state,editSchedule(state,head,first,'all',draft,{...draft,repeat},'local:tmp')))
    assert.deepEqual(dates(updated),dates(stateFor(make(options))))
    if(options.count===2)assert.equal(updated['local:tail'],undefined)
    else{
      assert.equal(updated['local:tail'].time,'22:00')
      assert.equal(updated[head.id].time,'20:30')
      if(options.count)assert.equal(updated['local:tail'].repeat.count,3)
      const before=editDraft(updated,updated[head.id],first,'all')
      const rolling=replace(updated,editSchedule(updated,updated[head.id],first,'all',before,{...before,repeat:weekly.repeat},'local:tmp'))
      assert.ok(rolling['local:tail'].repeat.rolling)
      assert.equal(rolling['local:tail'].time,'22:00')
    }
  }
})
test('counting across a frequency change uses actual remaining slots, including edits from the middle',()=>{
  const state=split(weekly,key,{repeat:{...make({count:4,freq:'daily'}).repeat,start:key}})
  const head=state[weekly.id],draft=editDraft(state,head,d(7),'future')
  assert.equal(draft.repeat.count,5)
  const updated=replace(state,editSchedule(state,head,d(7),'future',draft,{...draft,repeat:{...draft.repeat,count:3}},'local:middle'))
  assert.deepEqual(dates(roundtrip(updated)),[first,d(7),key,d(15)])
  assert.equal(updated['local:tail'].repeat.count,2)
})

test('editor preview uses actual dates after skips, pauses, a reschedule and a split',()=>{
  const changed=moved({...make({count:12}),exceptions:{[d(7)]:null}},first,d(19))
  const state=split(changed,key,{place:'West'})
  const head=state[weekly.id]
  Object.assign(state,policyChange(state,groupKey(head),head.title,{pauses:[[key,d(16)]]}))
  const draft=editDraft(state,head,first,'all')
  const before=structuredClone(state)
  const preview=previewEdit(state,head,first,'all',draft,{...draft,place:'Lounge'},3)
  assert.deepEqual(preview.map(airDate),[d(19),d(21),d(28)])
  assert.ok(preview.every(e=>e.place==='Lounge'))
  assert.deepEqual(before,state)
  assert.equal(slotId(preview[1]),weekly.id+'@'+d(21))
})
test('leap day skips 2100, a 31st skips short months and counted dates do not drift',()=>{
  for(const [day,freq,expected] of [
    ['2096-02-29','yearly',['2096-02-29','2104-02-29','2108-02-29']],
    ['2027-01-31','monthly',['2027-01-31','2027-03-31','2027-05-31']]
  ]){
    const m=make({freq,count:3},{...entry,date:day})
    assert.deepEqual(slots(m.repeat,day,'2120-05-31'),expected)
    assert.equal(scheduledEnd(m.repeat),expected.at(-1))
  }
})
test('cutting at every visible occurrence preserves exactly the displayed side of that date',()=>{
  for(const spec of [{freq:'daily',count:15},{freq:'weekly',days:[0,1,3],count:15,every:2},
    {freq:'monthly',count:15},{freq:'yearly',count:15}]){
    let m=make(spec)
    const end='2050-01-01',planned=slots(m.repeat,first,end)
    m=moved(moved(m,planned[0],addDays(planned[9],1)),planned[12],d(2))
    const state=stateFor(m)
    const ordered=expand(m,first,end)
    for(const e of ordered)for(const scope of ['future','last']){
      const expected=ordered.map(airDate).filter(day=>scope==='last'?day<=airDate(e):day<airDate(e))
      let serial=0
      const patch=endSchedule(state,m,e.occurrence,scope,()=>'local:test-'+(++serial))
      const result=roundtrip(replace(state,patch))
      assert.deepEqual(dates(result,first,end),expected)
    }
  }
})
