import assert from 'node:assert/strict'
import test from 'node:test'
import {grouped,nativeRule,applyGroup,editSchedule,endGroup,promoteOne,restoreOriginal,attendance,manageList} from '../SC283/events.js'
import {blocked,groupKey,policyChange} from '../SC283/airing.js'
import {birthdays} from '../SC283/birthdays.js'
import {calendarFile,readCalendarFile,importRows} from '../SC283/local-calendar.js'
import {normalizeRule,manualRows,occurrence,ruleAt,expand,endSchedule,overlap} from '../SC283/recurrence.js'
import {repeatFields} from '../SC283/repeat-form.js'
import {visibleEvents} from '../SC283/model.js'
const first='2027-01-04',second='2027-01-11',third='2027-01-18',fourth='2027-01-25'
const plain={date:first,id:'news:test',cast:[],title:'交流会',source:'official',time:'17:00',end:'18:00',allDay:false}
const weekly=normalizeRule(plain,{freq:'weekly',start:first,days:[1],count:4})
const master={...plain,id:'local:abc',repeat:weekly,source:'personal'}
const roundtrip=manual=>Object.fromEntries(Object.entries(importRows(readCalendarFile(JSON.parse(JSON.stringify(calendarFile(manual)))),{})).map(([k,v])=>[k.slice(6),v]))
const view=(manual,base=[],from=first,to=fourth)=>visibleEvents(base,manualRows(manual,base,from,to)).filter(e=>e.date>=from&&e.date<=to)
const birthday=year=>birthdays(year).find(e=>e.celebrant==='大崎甘奈')
test('legacy metadata does not affect repetition, participation, skipping or stopping',()=>{
  for(const category of [undefined,'live','celebration','broadcast','stream','event','release','other','朗読会']){
    const raw={...plain,category}
    assert.equal(grouped(raw,[raw,{...raw,id:'news:second'}]),false)
    const patch=promoteOne(raw,{...raw,repeat:weekly,attending:true},master.id)
    assert.equal(patch[raw.id],null)
    const m=roundtrip(patch)[master.id]
    assert.equal(grouped(m,[]),true)
    assert.equal(m.attending,true)
    const skipped=endSchedule({[m.id]:m},m,second,'one')[m.id]
    assert.deepEqual(expand(skipped,first,fourth).map(e=>e.date),[first,third,fourth])
    const kept=endSchedule({},m,second,'last')
    assert.deepEqual(view(kept).map(e=>e.date),[first,second])
    const removed=endSchedule({},m,second,'future')
    assert.deepEqual(view(removed).map(e=>e.date),[first])
  }
})
test('annual events have separate durable keys and deletion survives later years and backup',()=>{
  const a=birthday(2027),b=birthday(2028)
  assert.equal(a.program,b.program)
  const other=birthdays(2028).find(e=>e.celebrant==='大崎甜花')
  const events=[a,b,other]
  const m=roundtrip(endGroup({},a,'last'))
  assert.equal(blocked(m,a),false)
  assert.equal(blocked(m,b),true)
  assert.equal(blocked(m,other),false)
  assert.equal(blocked(m,birthday(2037)),true)
  assert.equal(nativeRule(a).freq,'yearly')
  const patch=roundtrip({[a.id]:attendance({},a,true),[other.id]:null})
  assert.ok(patch[a.id].attending)
  assert.equal(patch[other.id],null)
  assert.equal(manageList(events,{},new Map(events.map(e=>[e.id,e]))).repeated.length,2)
})
test('edited birthdays with a time take part in sorting and conflicts like all other entries',()=>{
  const a={...birthday(2027),allDay:false,time:'18:30',end:'19:10'}
  const b={...plain,date:a.date,time:'18:00',end:'19:00'}
  assert.equal(overlap(a,b),true)
  assert.deepEqual(visibleEvents([a,b]).map(e=>e.id),[b.id,a.id])
})
const native={...plain,id:'show:compass:2027-01-04',program:'compass',source:'program',category:'broadcast',attending:false}
const scope=(item,range='future')=>({item,rule:nativeRule(item),scope:range})
const next={...native,id:'show:compass:2027-01-11',date:second,title:'Guest',link:'https://example.org/new',cast:['KazanoHiori']}
test('group edits retain source changes, per-date exceptions and the time of late-night events',()=>{
  const patch=applyGroup({},scope(native),native,{...native,category:'live',attending:true,repeat:nativeRule(native)},'local:test')
  const later=roundtrip(patch)
  let [a,n]=view(later,[native,next])
  assert.deepEqual([n.category,n.title,n.link,n.attending,n.cast],['live',next.title,next.link,true,next.cast])
  const single=attendance(later,n,false)
  const m=roundtrip({...later,[n.id]:single})
  ;[a,n]=view(m,[native,next])
  assert.ok(a.attending&&!n.attending)
  const late=applyGroup(m,scope(native),native,{...native,date:'2027-01-05',time:'03:00',end:'03:30',repeat:nativeRule(native)},'local:late')
  const rows=view(roundtrip({...m,...late}),[native,next])
  assert.deepEqual(rows.map(e=>[e.date,e.time]),[[first,'27:00'],[second,'27:00']])
})
test('separate edits to one series keep other fields and remain reversible',()=>{
  const name=applyGroup({},scope(native),native,{...native,repeat:nativeRule(native),title:'Concert'},'local:test')
  const later=applyGroup(name,scope(next),next,{...next,repeat:nativeRule(next),category:'live'},'local:test')
  const m=roundtrip({...name,...later})
  const all=applyGroup(m,scope(native,'all'),native,{...native,repeat:nativeRule(native),category:'other'},'local:test')
  assert.deepEqual(view({...m,...all},[native,next]).map(e=>[e.title,e.category]),[['Concert','other'],['Concert','other']])
})
test('changed source cadence remains linked when hidden, paused or ended from an earlier occurrence',()=>{
  const row={...next,repeat:normalizeRule(next,{start:second,freq:'daily',count:5})}
  const m=roundtrip(applyGroup({},scope(next),next,row,master.id))
  const source=[native,next]
  assert.equal(view(m,source).length,6)
  const pause=policyChange(m,native.program,native.title,{pauses:[[second,third]]})
  assert.deepEqual(view({...m,...pause},source).map(e=>e.id),[native.id])
  const ended=endGroup(m,native,'last')
  assert.deepEqual(view({...m,...ended},source).map(e=>e.id),[native.id])
  assert.equal(ended[master.id],undefined)
  const all=endSchedule(m,m[master.id],second,'all')
  assert.equal(view({...m,...all},source).length,0)
})
test('future field edits pass through split time slots without changing times or unrelated entries',()=>{
  const mid={...occurrence(master,third,true),repeat:ruleAt(master,third)}
  const parts=editSchedule({},master,third,'future',mid,{...mid,time:'20:00',end:'21:00'},'local:later')
  const manual=roundtrip({...parts,'local:other':{...master,id:'local:other'}})
  const head=manual[master.id]
  const entry={...occurrence(head,second,true),repeat:ruleAt(head,second)}
  const patch=editSchedule(manual,head,second,'future',entry,{...entry,category:'stream',attending:true},'local:middle')
  assert.equal(patch['local:later'].time,'20:00')
  assert.equal(patch['local:later'].attending,true)
  assert.equal(Object.hasOwn(patch,'local:other'),false)
  const m=roundtrip({...manual,...patch})
  assert.deepEqual(view(m).filter(e=>e.attending).map(e=>e.date),[second,third,fourth])
  const pause=policyChange(m,groupKey(head),head.title,{pauses:[[second,third]]})
  assert.deepEqual(view({...m,...pause}).filter(e=>e.attending).map(e=>e.date),[fourth])
  const shortened=editSchedule(manual,head,second,'future',entry,{...entry,repeat:undefined},'local:single')
  assert.equal(shortened['local:later'],undefined)
})
test('bad calendar metadata is rejected before import',()=>{
  for(const patch of [{category:'a\nb'},{category:123},{attending:1},{originalGroup:'bad:value'}]){
    assert.throws(()=>readCalendarFile(calendarFile({[master.id]:{...master,...patch}})))
  }
  const rec=calendarFile(applyGroup({},scope(native),native,{...native,repeat:nativeRule(native),category:'celebration'},'local:test'))
  rec.edits[0].pattern.fields=['program']
  assert.throws(()=>readCalendarFile(rec))
})

test('restoring a replaced event only retires its own linked replacements, even after backup and edits',()=>{
  const root=promoteOne(plain,{...plain,repeat:weekly},master.id)
  const m=root[master.id]
  const e={...occurrence(m,second),repeat:ruleAt(m,second)}
  const parts=editSchedule(root,m,second,'future',e,{...e,category:'other'},'local:follow')
  const manual=roundtrip({...root,...parts,'local:unrelated':{...master,id:'local:unrelated'}})
  const reset=restoreOriginal(manual,plain.id)
  assert.deepEqual(Object.keys(reset).sort(),[plain.id,master.id,'local:follow'].sort())
  assert.equal(Object.hasOwn(reset,'local:unrelated'),false)
  const fromGroup=applyGroup({},scope(native),native,{...native,repeat:weekly},'local:converted')
  assert.deepEqual(Object.keys(restoreOriginal(roundtrip(fromGroup),'cut:compass')).sort(),['cut:compass','local:converted'])
})

test('new schedules offer only standard repeat choices and legacy rules remain editable',()=>{
  const options=r=>[...repeatFields(r,true).split('</select>')[0].matchAll(/<option value="([^"]*)"/g)].map(m=>m[1])
  const modes=['','daily','weekly','monthly','yearly']
  assert.deepEqual(options(),modes)
  assert.deepEqual(options(weekly),modes)
  for(const freq of ['ordinal','last']){
    assert.deepEqual(options({freq}),['keep',...modes])
    assert.match(repeatFields({freq},true),/value="keep" selected/)
  }
  assert.deepEqual(options({freq:'listed'}),['listed',...modes])
})
