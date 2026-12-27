import test from 'node:test'
import assert from 'node:assert/strict'
import {historyOf,planSave,commitCalendar,calendarFile,readCalendarFile,historyLimit} from '../SC283/local-calendar.js'
import {reviewImport,importPlan,commitImport} from '../SC283/calendar-import.js'
import {normalizeRule,expand,occurrence,seriesChanges} from '../SC283/recurrence.js'
import {groupKey,policyChange} from '../SC283/airing.js'

const base={id:'local:main',source:'personal',date:'2027-01-04',time:'20:00',end:'21:00',cast:[],title:'Weekly'}
const m={...base,repeat:normalizeRule(base,{start:base.date,freq:'weekly',days:[1]}),exceptions:{}}
const k='event:'+m.id
const storage=(state={})=>({
  state:structuredClone(state),
  getKeys(){return Object.keys(this.state)},
  get(keys){return structuredClone(Object.fromEntries((keys||this.getKeys()).filter(k=>Object.hasOwn(this.state,k)).map(k=>[k,this.state[k]])))},
  set(patch){Object.assign(this.state,structuredClone(patch))},
  remove(keys){keys.forEach(k=>delete this.state[k])}
})
const rows=(...items)=>Object.fromEntries(items.map(e=>[e.id,e]))
const stored=items=>Object.fromEntries(Object.entries(items).map(([k,e])=>['event:'+k,e]))
const backup=items=>readCalendarFile(JSON.parse(JSON.stringify(calendarFile(items))))
const make=(db,updates)=>commitCalendar(db,planSave(Object.fromEntries(Object.entries(db.state).filter(([k])=>k.startsWith('event:')).map(([k,v])=>[k.slice(6),v])),updates,'edit'))
const move=(db,action='undo')=>commitCalendar(db,historyOf(db.state.calendarUndo)[action].at(-1),action)
const edit=(date,title='Changed')=>seriesChanges(m,date,'one',{...occurrence(m,date),title})[m.id]
test('three edits including split and deletion move backwards and forwards across a restart',async()=>{
  const db=storage()
  await make(db,rows(m))
  const future='2027-02-01'
  const parts=seriesChanges(m,future,'future',{...m,date:future,repeat:{...m.repeat,start:future},time:'19:00'},'local:tail')
  await make(db,parts)
  await make(db,{[m.id]:undefined,'local:tail':undefined})
  const tab=storage(db.state)
  await move(tab);assert.deepEqual(tab.state[k],parts[m.id]);assert.ok(tab.state['event:local:tail'])
  await move(tab);assert.deepEqual(tab.state[k],m);assert.equal(tab.state['event:local:tail'],undefined)
  await move(tab);assert.equal(tab.state[k],undefined)
  await move(tab,'redo');await move(tab,'redo');await move(tab,'redo')
  assert.equal(tab.state[k],undefined)
  assert.deepEqual(tab.state,db.state)
})
test('a new save after undo invalidates redo while a no-op preserves it',async()=>{
  const db=storage()
  await make(db,rows(m));await move(db)
  await make(db,{[m.id]:undefined})
  assert.equal(db.state.calendarUndo.redo.length,1)
  await make(db,rows(base))
  assert.equal(db.state.calendarUndo.redo.length,0)
  assert.equal(db.state.calendarUndo.undo.length,1)
})
test('legacy undo migrates, preserves null versus missing, rejects a stale tab and protects newer edits',async()=>{
  const legacy=planSave({},{'en:1':null},'hide')
  const db=storage({'event:en:1':null,calendarUndo:legacy})
  await move(db)
  assert.ok(!Object.hasOwn(db.state,'event:en:1'))
  const snapshot=structuredClone(db.state.calendarUndo)
  await move(db,'redo')
  assert.equal(db.state['event:en:1'],null)
  await assert.rejects(commitCalendar(db,legacy,'undo',{expectedHistory:snapshot}),/stale/)
  db.state['event:en:1']={id:'new'}
  await assert.rejects(move(db),/stale/)
  assert.equal(db.state.calendarUndo.undo.length,1)
})
test('history trims oldest actions by step count and under storage quota pressure',async()=>{
  const db=storage()
  for(let i=0;i<36;i++)await make(db,rows({...m,title:String(i)}))
  assert.equal(db.state.calendarUndo.undo.length,historyLimit)
  const set=db.set.bind(db)
  db.set=v=>{if(v.calendarUndo.undo.length>5)throw Error('QUOTA_BYTES exceeded');set(v)}
  await make(db,rows({...m,title:'recent'}))
  assert.ok(db.state.calendarUndo.undo.length<=5)
  await move(db);assert.equal(db.state[k].title,'35')
})
test('failed second write restores the complete history, prefs and all affected events',async()=>{
  const db=storage({prefs:{x:1}})
  await make(db,rows(m))
  const before=structuredClone(db.state),remove=db.remove.bind(db)
  let fail=true
  db.remove=keys=>{if(fail){fail=false;throw Error('I/O')}remove(keys)}
  const plan=planSave(rows(m),{[m.id]:undefined,'local:other':{...m,id:'local:other'}},'batch')
  await assert.rejects(commitCalendar(db,plan,'save',{extra:{prefs:{x:2}}}),/I\/O/)
  assert.deepEqual(db.state,before)
})
test('same records normalize empty fields, while unrelated entries with identical names remain independent',()=>{
  const table=rows(m),local=stored(table)
  const review=reviewImport(backup({...table,'local:new':{...m,id:'local:new'}}),local)
  assert.equal(review.same,1)
  assert.equal(review.conflicts.length,0)
  assert.deepEqual(Object.keys(review.additions),['local:new'])
})
test('per-item choices, portable settings and batch calendar undo are independent',async()=>{
  const old={...base,id:'local:old'},added={...base,id:'local:new'}
  const db=storage({...stored(rows(base,old)),prefs:{lead:null,bookmarks:[],following:[]}})
  const input={events:backup(rows({...base,title:'New'},added,{...old,place:'Elsewhere'})),lead:'a',following:['a'],bookmarks:[]}
  const review=reviewImport(input.events,db.state)
  assert.equal(review.conflicts.length,2)
  assert.equal(importPlan(review,[],'default').changes.length,1)
  await commitImport(db,review,importPlan(review,['replace','keep'],'import'),input)
  assert.equal(db.state[k].title,'New')
  assert.deepEqual(db.state['event:local:old'],old)
  assert.equal(db.state.calendarUndo.undo.length,1)
  await move(db)
  assert.deepEqual(db.state[k],base)
  assert.equal(db.state['event:local:new'],undefined)
  assert.equal(db.state.prefs.lead,'a')
  await move(db,'redo')
  assert.equal(db.state[k].title,'New')
})
test('change between review and confirmation aborts the import without writing anything',async()=>{
  const db=storage(stored(rows(m))),review=reviewImport(backup(rows({...m,title:'New'})),db.state)
  db.state[k].title='Saved in another tab'
  await assert.rejects(commitImport(db,review,importPlan(review,['replace'],'import')),/stale/)
  assert.equal(db.state[k].title,'Saved in another tab')
  assert.equal(db.state.calendarUndo,undefined)
})
test('a split backup is one decision, copies have independent IDs, pauses and links',async()=>{
  const start='2027-02-01'
  const parts=seriesChanges(m,start,'future',{...m,date:start,repeat:{...m.repeat,start},time:'19:00'},'local:tail')
  Object.assign(parts,policyChange(parts,groupKey(m),'Gap',{pauses:[['2027-01-10','2027-01-13']]}))
  const db=storage(stored(rows(m))),review=reviewImport(backup(parts),db.state)
  assert.equal(review.conflicts.length,1)
  assert.equal(importPlan(review,['keep'],'import').changes.length,0)
  await commitImport(db,review,importPlan(review,['copy'],'copy'))
  const copies=Object.values(db.state).filter(e=>e.source==='personal'&&e.id!==m.id)
  assert.equal(copies.length,2)
  assert.ok(copies[0].family===copies[1].family&&copies[0].family!==m.id)
  assert.ok(db.state['event:plan:'+groupKey(copies[0])])
  await move(db)
  await commitImport(db,review,importPlan(review,['replace'],'replace'))
  assert.equal(db.state[k].repeat.until,'2027-01-31')
  assert.equal(db.state['event:local:tail'].time,'19:00')
})
test('filling gaps preserves local differences and adds both ends without duplicating dates',async()=>{
  const local={...m,date:'2027-02-01',repeat:{...m.repeat,start:'2027-02-01',until:'2027-02-28'},place:'Home'}
  const incoming={...m,repeat:{...m.repeat,count:13},place:'Away'}
  const db=storage(stored(rows(local)))
  const review=reviewImport(backup(rows(incoming)),db.state)
  await commitImport(db,review,importPlan(review,['merge'],'gaps'))
  const parts=Object.values(db.state).filter(e=>e.source==='personal')
  const dates=parts.flatMap(e=>expand(e,'2027-01-01','2028-12-31'))
  assert.equal(dates.length,13)
  assert.equal(new Set(dates.map(e=>e.date)).size,13)
  assert.equal(dates.filter(e=>e.place==='Home').length,4)
  assert.equal(parts.length,3)
  assert.equal(backup(rows(...parts)).length,3)
  await move(db);assert.deepEqual(db.state[k],local)
})
test('filling gaps keeps local skips and merges nonconflicting exceptions',()=>{
  const local={...m,exceptions:{'2027-01-11':null}}
  const other=edit('2027-01-18')
  const imported={...other,exceptions:{...other.exceptions,...edit('2027-01-11').exceptions}}
  const review=reviewImport(backup(rows(imported)),stored(rows(local)))
  const patch=review.conflicts[0].choices.merge[m.id]
  assert.equal(patch.exceptions['2027-01-11'],null)
  assert.equal(patch.exceptions['2027-01-18'].title,'Changed')
})
test('an official hidden record is a genuine conflict, not a new item or a personal copy',()=>{
  const review=reviewImport([{id:'en:1',override:null}],{'event:en:1':{...base,id:'en:1',source:'edit'}})
  assert.deepEqual(Object.keys(review.conflicts[0].choices),['keep','replace'])
  assert.equal(importPlan(review,['replace'],'hide').changes[0].after[0],null)
})

test('selecting the shorter backup removes the previous tail and pause together and allows undo',async()=>{
  const start='2027-02-01'
  const parts=seriesChanges(m,start,'future',{...m,date:start,repeat:{...m.repeat,start},place:'Stage B'},'local:tail')
  Object.assign(parts,policyChange(parts,groupKey(m),'Gap',{pauses:[['2027-01-10','2027-01-13']]}))
  const incoming={...m,repeat:{...m.repeat,until:'2027-01-26'}}
  const db=storage(stored(parts)),review=reviewImport(backup(rows(incoming)),db.state)
  assert.equal(review.conflicts.length,1)
  await commitImport(db,review,importPlan(review,['replace'],'replace'))
  assert.equal(db.state[k].repeat.until,'2027-01-26')
  assert.equal(db.state['event:local:tail'],undefined)
  assert.equal(db.state['event:plan:'+groupKey(m)],undefined)
  await move(db)
  assert.deepEqual(await db.get(Object.keys(stored(parts))),stored(parts))
})
test('an official edit can replace a local takeover without leaving two instances',async()=>{
  const originalId='en:123',custom={...m,originalId}
  const db=storage({...stored(rows(custom)),['event:'+originalId]:null})
  const override={...base,id:originalId,source:'edit',title:'Original with edits'}
  const review=reviewImport([{id:originalId,override}],db.state)
  await commitImport(db,review,importPlan(review,['replace'],'replace'))
  assert.equal(db.state[k],undefined)
  assert.deepEqual(db.state['event:'+originalId],override)
  await move(db)
  assert.deepEqual(db.state[k],custom)
  assert.equal(db.state['event:'+originalId],null)
})
