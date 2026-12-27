import test from 'node:test'
import assert from 'node:assert/strict'
import {portable,readBackup,restorePatch} from '../SC283/backup.js'
import {prepareImport,importPlan,commitImport} from '../SC283/calendar-import.js'

const target={prefs:{bookmarks:[],lead:null,following:[],alerts:'follow',theme:'MorinoRinze',daily:false,hidden:[],introDone:true},
  zone:'jst',showEstimates:true,autoFeed:false,calendarAuto:false}
const display={alerts:'off',minimal:false,daily:true,holidays:false,hidden:['brand','clock'],
  zone:'local',calendarView:'series',showEstimates:false,clues:true}
const doc=portable({...target.prefs,...display,custom:'photo-1',layout:{bad:1}},
  {},{...display,autoFeed:true,calendarAuto:true,calendarUndo:{private:true},feeds:{private:true}})
function storage(){
  const state=structuredClone(target)
  return {state,getKeys:()=>Object.keys(state),
    get:keys=>structuredClone(Object.fromEntries(keys.filter(k=>Object.hasOwn(state,k)).map(k=>[k,state[k]]))),
    set:values=>Object.assign(state,structuredClone(values))}
}
test('display settings round trip without device data or network options',()=>{
  assert.deepEqual(doc.display,display)
  for(const key of ['custom','layout','calendarUndo','autoFeed','calendarAuto','feeds'])assert.ok(!Object.hasOwn(doc,key))
  const parsed=readBackup({...doc,display:{...display,theme:'bad',autoFeed:true,calendarAuto:true,layout:{},introDone:false}})
  assert.deepEqual(parsed.display,display)
  const {prefs,...keys}=restorePatch(parsed,target)
  assert.deepEqual(keys,{zone:'local',calendarView:'series',showEstimates:false,clues:true})
  assert.equal(prefs.theme,target.prefs.theme)
  assert.equal(prefs.alerts,'off')
  assert.equal(prefs.introDone,true)
  assert.deepEqual(prefs.hidden,display.hidden)
})
test('2.33 backup and partial settings keep unspecified local preferences',()=>{
  const {display:_,...old}=doc
  const patch=restorePatch(readBackup(old),target)
  assert.deepEqual(Object.keys(patch),['prefs'])
  assert.equal(patch.prefs.alerts,'follow')
  assert.equal(patch.prefs.daily,false)
  const partial=restorePatch(readBackup({...old,display:{zone:'local'}}),target)
  assert.deepEqual(partial,{...patch,zone:'local'})
})
test('invalid values cannot hide settings or set an unsupported calendar view',()=>{
  for(const value of [[],null,'daily',{alerts:0},{minimal:1},{daily:'false'},{clues:null},{holidays:2},
    {hidden:['prefsTool']},{hidden:'clock'},{showEstimates:'false'},{calendarView:'bad'},{zone:'UTC'}]){
    assert.throws(()=>readBackup({...doc,display:value}))
  }
})
test('migration refuses to overwrite preferences changed while comparing backups',async()=>{
  const input=readBackup(doc)
  for(const update of [{zone:'local'},{prefs:{...target.prefs,alerts:'all'}}]){
    const db=storage(),review=await prepareImport(db,input.events,input)
    await db.set(update)
    const before=structuredClone(db.state)
    await assert.rejects(commitImport(db,review,importPlan(review,[],'restore'),input),/stalePrefs/)
    assert.deepEqual(db.state,before)
  }
})
test('a parallel bookmark addition and device-specific changes survive restore',async()=>{
  const db=storage(),input=readBackup(doc),review=await prepareImport(db,input.events,input)
  const bookmarks=[{title:'Local only',url:'https://example.org/'}]
  await db.set({prefs:{...db.state.prefs,bookmarks,engine:'baidu'}})
  await commitImport(db,review,importPlan(review,[],'restore'),input)
  assert.deepEqual(db.state.prefs.bookmarks,bookmarks)
  assert.equal(db.state.prefs.engine,'baidu')
  assert.equal(db.state.zone,'local')
  assert.equal(db.state.autoFeed,false)
  assert.equal(db.state.calendarAuto,false)
  assert.equal(db.state.calendarUndo,undefined)
})
