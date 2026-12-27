import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseAnnouncement,fetchAnnouncements} from '../SC283/announcements.js'

// Optional integration test. Public pages only. No live dependency in npm test.
const snap=JSON.parse(readFileSync(new URL('../SC283/snapshot.json',import.meta.url)))
const loaded=new Map()
async function get(url){
  if(loaded.has(url))return loaded.get(url)
  const response=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(14000)})
  if(!response.ok)throw Error('HTTP '+response.status)
  const html=await response.text()
  if(html.length>4_000_000)throw Error('Oversized page')
  loaded.set(url,html)
  return html
}
const discovery=await fetchAnnouncements(get,[])
console.log('Recent official announcements',discovery.events.map(e=>e.id))
assert.ok(!discovery.incomplete,'One or more public queries failed')
for(const path of ['01_20432','01_20463','01_20585','01_12822']){
  const html=await get('https://idolmaster-official.jp/news/'+path)
  const actual=parseAnnouncement(html,path)
  if(path==='01_12822'){
    assert.deepEqual(actual.map(e=>[e.date,e.time,e.cast.length]),[['2024-10-12','18:00',4],['2024-10-13','12:00',4]])
  }else{
    const expected=snap.events.filter(e=>e.id.startsWith('news:'+path+':'))
    assert.equal(actual.length,expected.length)
    for(const e of expected){
      const row=actual.find(r=>r.id===e.id)
      for(const k of ['date','time','cast'])assert.deepEqual(row?.[k],e[k],path+' '+k)
    }
  }
  console.log(path,actual.map(e=>[e.date,e.time,e.cast.length]))
}
