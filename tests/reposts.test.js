import test from 'node:test'
import assert from 'node:assert/strict'
import {asRepost,roster,checkCandidate,planReposts,relatedPublications} from '../SC283/reposts.js'
import {person} from '../SC283/cast.js'
import {combine,entryKey} from '../SC283/feed.js'
import {selectedWidgets} from '../SC283/minimal.js'
import {portable,readBackup,restorePatch} from '../SC283/backup.js'
const p=person.KazanoHiori
const now=Date.now(),t={author:'lantis_imasSC',id:'2135540902147789029',text:'album',time:now-3600000,shares:326}
test('reposts require an explicit handle, duplicate spellings collapse and unrelated users are dropped',()=>{
 const list=roster({code:200,results:[{screen_name:'REINA_KONDO'},{name:'reina_kondo'},{screen_name:'reina_kondo'},{screen_name:'reina_kondo2'}]})
 assert.deepEqual([...list.members],[p])
 assert.throws(()=>roster({code:500,results:[]}))
})
test('cursor is escaped and verified content survives unavailable details and repeated pages',async()=>{
 const get=async url=>{
  assert.ok(url.includes('?cursor=a%2Bb'))
  if(!url.includes('/reposts'))throw Error()
  return JSON.stringify({code:200,results:[{screen_name:'reina_kondo'}],cursor:{bottom:'a+b'}})
 }
 const a=await checkCandidate({t,prev:{cursor:'a+b'}},now,get)
 assert.equal(a.record.cursor,'')
 assert.equal(a.rows[0].text,'album')
 const b=combine(combine({},a.rows),[asRepost(t,p,now+100)])
 assert.equal(b[p.id][0].observedAt,now)
 assert.equal(entryKey(b[p.id][0]),'r:'+t.id)
})
test('only recent originals are queued, one lookup per ID with limited retries',()=>{
 const input={sources:{lantis_imasSC:{rows:[t,t,{...t,id:'22'},{...t,id:'2135540902147789028',time:1}]}},feeds:{},history:{}}
 assert.equal(planReposts(input,now,20).length,1)
 input.history[t.id]={at:now,error:true}
 assert.equal(planReposts(input,now+300000,20).length,0)
 assert.equal(planReposts(input,now+910000,20).length,1)
})
test('empty selections survive reload and backup. Old backups preserve current preferences',()=>{
 assert.deepEqual(selectedWidgets({}),['clock','search'])
 assert.deepEqual(selectedWidgets({minimalWidgets:['dock','clock','clock','hidden']}),['clock','dock'])
 const prefs={minimalWidgets:[],bookmarks:[],following:[]}
 const backup=portable(prefs,{})
 assert.deepEqual(restorePatch(readBackup(backup),{prefs}).prefs.minimalWidgets,[])
 delete backup.minimalWidgets
 assert.deepEqual(restorePatch(readBackup(backup),{prefs:{...prefs,minimalWidgets:['pins']}}).prefs.minimalWidgets,['pins'])
})

test('shared sources rotate by public quote frequency and prioritize the requested member',()=>{
  const quote=author=>({quote:{author}})
  const feeds={[p.id]:[quote('radio_show'),quote('RADIO_SHOW'),quote('http://bad'),quote('http://bad')],
    '283':[quote('idol_staff'),quote('idol_staff'),quote('idol_staff'),quote('lantis_imasSC'),quote('reina_kondo')]}
  assert.deepEqual(relatedPublications(feeds,p.id),['radio_show','idol_staff'])
  assert.deepEqual(relatedPublications(feeds),['idol_staff','radio_show'])
})
test('an unrelated status returned by the detail service cannot replace the verified original',async()=>{
  const get=async url=>JSON.stringify(url.endsWith('/reposts')?{code:200,results:[{screen_name:'reina_kondo'}]}:
    {tweet:{id:t.id,author:{screen_name:'other'},text:'incorrect',created_timestamp:1670000000}})
  const {rows}=await checkCandidate({t},now,get)
  assert.equal(rows[0].text,t.text)
  assert.equal(rows[0].author,t.author)
})
