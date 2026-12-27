import {timeConflicts} from '../SC283/conflicts.js'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {addDays} from '../SC283/model.js'
import {normalizeRule,manualRows,slotId,occurrence,seriesChanges} from '../SC283/recurrence.js'
import {calendarFile,readCalendarFile} from '../SC283/local-calendar.js'
import {policyChange,groupKey} from '../SC283/airing.js'

const manual={}
for(let n=0;n<250;n++){
  const id='local:perf'+n,date=addDays('2020-01-01',n%31)
  const v={id,date,source:'personal',time:'20:30',end:'21:00',cast:[],title:'Local '+n}
  const freq=['daily','weekly','weekly','monthly','yearly'][n%5]
  const repeat=normalizeRule(v,{start:date,freq,every:n%3+1,days:[1,3,5]})
  let master={...v,repeat}
  if(freq==='daily'){
    master=seriesChanges(master,date,'one',{...occurrence(master,date),date:'2030-06-05'})[id]
    Object.assign(manual,policyChange({},groupKey(master),v.title,{pauses:[['2030-06-10','2030-06-20']]}))
  }
  manual[id]=master
}
const snapshot=JSON.stringify(calendarFile(manual))
const restored=Object.fromEntries(readCalendarFile(JSON.parse(snapshot)).map(e=>[e.id,e.override||e]))
const run=(source,from,to,limit)=>{
  const start=performance.now()
  const rows=Object.values(manualRows(source,[],from,to,new Set(),limit)).filter(e=>e?.date>=from&&e.date<=to)
  const ms=performance.now()-start
  assert.equal(new Set(rows.map(slotId)).size,rows.length)
  assert.ok(rows.length>0)
  return {ms,rows}
}
for(const [label,from,to,limit] of [['home','2030-06-01','9999-12-30',6],['month','2030-05-23','2030-08-05'],['year','2030-06-01','2031-05-31']]){
  const {rows}=run(manual,from,to,limit)
  const trials=Array.from({length:5},()=>{
    const r=run(restored,from,to,limit)
    assert.deepEqual(r.rows.map(e=>[slotId(e),e.date,e.time]),rows.map(e=>[slotId(e),e.date,e.time]))
    return r.ms
  }).sort((a,b)=>a-b)
  if(limit)assert.ok(rows.length<=limit*250)
  console.log(label,rows.length,'unique slots, median',trials[2].toFixed(1),'ms')
}
assert.equal(JSON.stringify(calendarFile(manual)),snapshot)
console.log('250 templates, 50 exceptions, 50 pause policies, backup',Buffer.byteLength(snapshot),'bytes')

const proposal={id:'local:check',title:'Other',date:'2030-06-01',time:'20:45',end:'21:00',source:'personal',cast:[]}
proposal.repeat=normalizeRule(proposal,{start:proposal.date,freq:'daily'})
const templates=Object.values(restored).filter(e=>e.repeat)
const timings=[]
for(let n=0;n<6;n++){
  const start=performance.now()
  const matches=timeConflicts([proposal],templates,restored,proposal.date)
  if(n)timings.push(performance.now()-start)
  assert.equal(matches.length,250)
  assert.ok(matches.every(({row,other})=>row.date===other.date))
}
console.log('First conflicts against',templates.length,'open series, median',timings.sort((a,b)=>a-b)[2].toFixed(1),'ms')
