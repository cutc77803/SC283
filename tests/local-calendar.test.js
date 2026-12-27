import {test} from 'node:test'
import assert from 'node:assert/strict'
import {broadcast,addDays,civil} from '../SC283/model.js'
import {normalizeRule,slots,expand,occurrence,nextSlot,ruleAt,seriesChanges,manualRows,applyLocal,overridden,overlap} from '../SC283/recurrence.js'
import {calendarFile,readCalendarFile,planSave,applySave,importRows} from '../SC283/local-calendar.js'
import {portable,readBackup,restorePatch} from '../SC283/backup.js'
const start='2026-12-28',date=n=>addDays(start,n)
const base={id:'local:weekly',source:'personal',title:'ラジオ',date:start,time:'20:00',end:'21:00',cast:[],guests:[]}
const series=(change={},row=base)=>({...row,repeat:normalizeRule(row,{start,freq:'weekly',days:[1],...change})})
const all=(r,n=45)=>expand(r,start,date(n)).map(e=>e.date)
test('weekly, selected weekdays, biweekly and end limits anchor to the entered date',()=>{
  assert.deepEqual(all(series({count:3})),[date(0),date(7),date(14)])
  assert.deepEqual(all(series({days:[0,1,5],every:2,until:date(14)})),[0,4,6,14].map(date))
  assert.deepEqual(all(series({freq:'daily',every:5,count:4})),[0,5,10,15].map(date))
  assert.deepEqual(all(series({days:[3,5],until:date(4)})),[date(2),date(4)])
  assert.equal(nextSlot(series(),'2045-01-01').date,'2045-01-02')
  for(const r of [{days:[]},{days:[2],until:start},{every:0},{every:0.5},{count:1000},{until:'2027-02-29'}])assert.throws(()=>series(r))
})
test('monthly rules skip absent dates, support nth/last weekdays and leap day',()=>{
  const dates=(start,freq)=>slots(series({start,freq,count:3},{...base,date:start}).repeat,start,'2040-12-31')
  assert.deepEqual(dates('2027-01-31','monthly'),['2027-01-31','2027-03-31','2027-05-31'])
  assert.deepEqual(dates('2027-01-11','ordinal'),['2027-01-11','2027-02-08','2027-03-08'])
  assert.deepEqual(dates('2027-01-04','last'),['2027-01-25','2027-02-22','2027-03-29'])
  assert.deepEqual(dates('2028-02-29','yearly'),['2028-02-29','2032-02-29','2036-02-29'])
})
test('Monday 25:00 stays on the broadcast day over December and the new year',()=>{
  const e=series({},civil({...base,time:'25:00',end:'26:00'}))
  assert.deepEqual(all(e,10),[date(1),date(8)])
  const v=broadcast(occurrence(e,date(7)))
  assert.deepEqual([v.date,v.time,v.end],[date(7),'25:00','26:00'])
})
test('skip then restore, move a single occurrence into a different month, no duplicate',()=>{
  let m=series()
  const apply=v=>m=seriesChanges(m,start,'one',v)[m.id]
  apply(null)
  assert.equal(nextSlot(m,start).date,date(7))
  apply(undefined)
  assert.equal(nextSlot(m,start).date,start)
  apply({...base,date:date(51),time:'11:30'})
  assert.deepEqual(expand(m,date(50),date(55)).map(e=>e.id),[base.id+'@'+start])
  assert.equal(expand(m,start,date(60)).filter(e=>e.occurrence===start).length,1)
})
test('split preserves the past, remaining count and future exceptions, end without erasing past episodes',()=>{
  const m={...series({count:6}),exceptions:{[date(7)]:null,[date(28)]:null}}
  const key=date(14),rule=ruleAt(m,key)
  assert.equal(rule.count,4)
  const edit=seriesChanges(m,key,'future',{...base,date:key,time:'19:30',repeat:rule},'local:new')
  assert.deepEqual(all(edit[m.id]),[start])
  assert.deepEqual(all(edit['local:new']),[14,21,35].map(date))
  assert.equal(edit[m.id].time,'20:00')
  assert.deepEqual(all(seriesChanges(m,key,'future',null)[m.id]),[start])
  assert.equal(seriesChanges(m,start,'future',null)[m.id],undefined)
  assert.equal(seriesChanges(m,key,'all',null)[m.id],undefined)
})
test('local title changes follow newly announced times, links, and cancellations',()=>{
  const a={...base,id:'news:001:show1',source:'official'}
  const updated={...a,title:'译名',source:'edit'}
  updated.fields=overridden(a,updated)
  const b={...a,time:'18:00',link:'https://youtu.be/123'}
  const merged=applyLocal(b,updated)
  assert.deepEqual([merged.title,merged.time,merged.link],['译名','18:00',b.link])
  assert.deepEqual(manualRows({[a.id]:updated},[],start,date(7),new Set([a.id])),{})
})
test('a second personal edit preserves the field list and later programme updates',()=>{
  const schedule={...base,id:'show:weekly:2027-01-04',source:'radio',forecast:true}
  const changed=applyLocal(schedule,{...schedule,title:'放課後',fields:['title']})
  const edited={...changed,note:'备忘'}
  edited.fields=overridden(changed,edited,changed.fields)
  assert.deepEqual(edited.fields,['title','note'])
  const next=applyLocal({...schedule,link:'https://example.org/show',time:'21:00'},edited)
  assert.deepEqual([next.title,next.note,next.time,next.link,next.forecast],['放課後','备忘','21:00','https://example.org/show',true])
  const fixed=applyLocal(schedule,{...edited,time:'22:00',fields:[...edited.fields,'time']})
  assert.equal(fixed.forecast,false)
})
test('clashes include cross-midnight programmes but exclude adjacent, pending and all-day slots',()=>{
  const late={...base,time:'23:00',end:'01:00'}
  assert.ok(overlap(late,{...base,date:date(1),time:'00:30',end:'02:00'}))
  assert.ok(!overlap(late,{...base,date:date(1),time:'01:00',end:'02:00'}))
  assert.ok(!overlap(late,{...base,time:''}))
  assert.ok(!overlap(base,{...base,allDay:true}))
})
test('calendar file and full backup preserve skipped days, personal edits and hidden IDs without expanding a series',()=>{
  const m={...series(),exceptions:{[start]:null,[date(7)]:{...base,date:date(8)}}}
  const manual={[m.id]:m,'news:01_10:show1':null,'en:123':{...base,id:'en:123',source:'edit',fields:['title']}}
  const f=calendarFile(manual)
  assert.equal(f.events.length,1)
  const rows=readCalendarFile(JSON.parse(JSON.stringify(f)))
  const patch=importRows(rows,{})
  assert.deepEqual(importRows(rows,patch),{})
  assert.equal(patch['event:news:01_10:show1'],null)
  assert.deepEqual(patch['event:en:123'].fields,['title'])
  assert.deepEqual(all(patch['event:'+m.id],16),[date(8),date(14)])
  const portableFile=portable({bookmarks:[],following:[]},manual)
  assert.equal(restorePatch(readBackup(portableFile),{prefs:{bookmarks:[]}})['event:'+m.id].repeat.freq,'weekly')
  f.events[0].exceptions[date(7)].link='javascript:1'
  assert.throws(()=>readCalendarFile(f))
  assert.throws(()=>readCalendarFile({events:[],edits:[{id:'prefs',row:null}]}))
})
test('a split is reversible and an old tab cannot overwrite a newer edit',async()=>{
  const m=series(),key='event:'+m.id,db={store:{[key]:m},get(){return this.store},set(v){Object.assign(this.store,v)},remove(keys){for(const k of keys)delete this.store[k]}}
  const edits=seriesChanges(m,date(7),'future',{...base,date:date(7),title:'B'},'local:part')
  const plan=planSave({[m.id]:m},edits,'split')
  await applySave(db,plan)
  assert.equal(db.store['event:local:part'].title,'B')
  await assert.rejects(applySave(db,plan),/stale/)
  await applySave(db,plan,true)
  assert.deepEqual(db.store[key],m)
  assert.ok(!db.store['event:local:part'])
})

test('a guest exception follows the new series URL and start time through a backup',()=>{
  const m=series()
  const e=occurrence(m,date(7))
  const customized=seriesChanges(m,date(7),'one',{...e,guests:['Guest'],allDay:false})[m.id]
  const updates=seriesChanges(customized,start,'all',{...m,time:'18:00',link:'https://youtu.be/abc'})
  const rebuilt=readCalendarFile(JSON.parse(JSON.stringify(calendarFile(updates))))[0]
  const next=occurrence(rebuilt,date(7))
  assert.deepEqual(next.guests,['Guest'])
  assert.equal(next.time,'18:00')
  assert.equal(next.link,'https://youtu.be/abc')
  assert.deepEqual(occurrence(rebuilt,start).guests,[])
})
test('a cut hides just this programme going forward and survives export',()=>{
  const cut={id:'cut:119',source:'mute',date:date(7),title:'Example',cast:[]}
  const m=readCalendarFile(calendarFile({[cut.id]:cut}))[0].override
  const rows=[{program:'119',date:start,id:'early'},{program:'119',date:date(7),id:'today'},{program:'119',date:date(14),id:'later'},{program:'120',date:date(7),id:'else'}]
  assert.deepEqual(manualRows({[m.id]:m},rows,start,date(21)),{today:null,later:null})
})
test('storage key reordering is harmless, original values are recovered by undo',async()=>{
  const r=series()
  const db={async get(){return {'event:local:weekly':Object.fromEntries(Object.entries(r).reverse())}},async set(){},async remove(){}}
  const plan=planSave({[r.id]:r},{[r.id]:null},'hide')
  assert.deepEqual(await applySave(db,plan),{[r.id]:null})
})
test('an invalid recurrence, exception, or reminder never partially imports data',()=>{
  for(const v of [{repeat:{freq:'daily',start,every:-1}},{repeat:{freq:'weekly',start,days:[]}},{leadMinutes:9999},
    {repeat:{freq:'weekly',start,days:[1]},exceptions:{[date(2)]:null}}]){
    assert.throws(()=>readCalendarFile({events:[{...base,id:'mine',...v}]}))
  }
})
test('weekday patterns agree with a day-by-day reference in sparse browsing windows',()=>{
  for(const every of [1,2,3,5])for(const days of [[0],[1,4],[0,1,2,3,4,5,6]])for(const n of [0,5,61,140,366,641]){
    const m=series({every,days})
    const expected=Array.from({length:63},(_,i)=>i+n).filter(i=>Math.floor(i/7)%every===0&&days.includes((1+i)%7)).map(date)
    assert.deepEqual(slots(m.repeat,date(n),date(n+62)),expected)
  }
})
