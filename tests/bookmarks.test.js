import test from 'node:test'
import assert from 'node:assert/strict'
import {commitBookmark} from '../SC283/bookmarks.js'

const a={title:'A',url:'https://example.org/a',customIcon:'data:image/png;base64,AAAA'}
const b={title:'B',url:'https://example.org/b'}
const c={title:'C',url:'https://example.org/c'}
const before=[a,b]
const storage=bookmarks=>({
  prefs:{bookmarks,engine:'baidu',alerts:'off'},
  get(key){assert.equal(key,'prefs');return {prefs:structuredClone(this.prefs)}},
  set({prefs}){this.prefs=prefs}
})

test('a form survives unrelated preference changes and the latest bookmark append',async()=>{
  const db=storage([...before,c])
  const item={...b,title:'Updated'}
  await commitBookmark(db,before,{index:1,item})
  assert.deepEqual(db.prefs,{bookmarks:[a,item,c],engine:'baidu',alerts:'off'})
  await commitBookmark(db,before,{index:0})
  assert.deepEqual(db.prefs.bookmarks,[item,c])
})
test('two default additions from the same snapshot both append to the latest list',async()=>{
  const db=storage([a])
  await commitBookmark(db,[a],{item:b,position:1})
  await commitBookmark(db,[a],{item:c,position:1})
  assert.deepEqual(db.prefs.bookmarks,[a,b,c])
})
test('stale edits, changes of icon, deletions, moved targets and duplicates never overwrite a newer list',async()=>{
  for(const current of [[{...a,title:'New'},b],[{...a,customIcon:'updated'},b],[b],[b,a],[a,a,b]]){
    const db=storage(current)
    await assert.rejects(commitBookmark(db,before,{index:0,item:c}),/stale/)
    await assert.rejects(commitBookmark(db,before,{index:0}),/stale/)
    assert.deepEqual(db.prefs.bookmarks,current)
  }
  await assert.rejects(commitBookmark(storage(before),[a,a,b],{index:0}),/stale/)
})
test('explicit placement and reordering require an unchanged list, ignoring object key order',async()=>{
  const db=storage([a,{url:b.url,title:b.title}])
  await commitBookmark(db,before,{index:1,item:b,position:0})
  assert.deepEqual(db.prefs.bookmarks,[b,a])
  await assert.rejects(commitBookmark(db,before,{item:c,position:0}),/stale/)
  await assert.rejects(commitBookmark(storage([...before,c]),before,{index:0,item:a,position:1}),/stale/)
  await commitBookmark(db,[b,a],{position:1,item:c})
  assert.deepEqual(db.prefs.bookmarks,[b,c,a])
})
test('failed writes leave form data and persisted preferences untouched for a retry',async()=>{
  const db=storage(before)
  const snapshot=structuredClone(db.prefs)
  db.set=()=>{throw Error('quota')}
  await assert.rejects(commitBookmark(db,before,{index:0,item:c}),/quota/)
  assert.deepEqual(db.prefs,snapshot)
  assert.deepEqual(before,snapshot.bookmarks)
})
