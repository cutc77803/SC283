import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveObjectURL} from 'node:buffer'
import {hostCooldowns} from '../SC283/platform.js'
import {downloadImage,revealDownload} from '../firefox/downloads.js'

test('Both background runtimes honor seconds and HTTP dates across suspension',async()=>{
  const start=Date.UTC(2026,0,1)
  let now=start
  const cache={httpCooldowns:{expired:start,invalid:'x'}}
  const session={async get(){return structuredClone(cache)},async set(values){Object.assign(cache,values)}}
  const hosts=hostCooldowns(session,()=>now)
  await Promise.all([
    hosts.defer('a.example','600'),
    hosts.defer('b.example',new Date(start+123000).toUTCString()),
    hosts.defer('c.example',null),
    hosts.defer('a.example','30')
  ])
  assert.deepEqual(cache.httpCooldowns,{
    'a.example':start+600000,'b.example':start+123000,'c.example':start+300000
  })
  const fresh=hostCooldowns(session,()=>now)
  assert.equal(await fresh.blocked('b.example'),true)
  now+=123000
  assert.equal(await fresh.blocked('b.example'),false)
  assert.equal(await fresh.blocked('a.example'),true)
  assert.equal(await fresh.blocked('other.example'),false)
})

test('Failed session storage leaves in-memory cooldowns bounded',async()=>{
  let now=0
  const reject=async()=>{throw Error('unavailable')}
  const hosts=hostCooldowns({get:reject,set:reject},()=>now)
  await hosts.defer('a','0')
  await hosts.defer('b','86400')
  assert.equal(await hosts.blocked('a'),true)
  now+=60000
  assert.equal(await hosts.blocked('a'),false)
  assert.equal(await hosts.blocked('b'),true)
  now=3600000
  assert.equal(await hosts.blocked('b'),false)
})

function event(){
  const listeners=new Set()
  return {listeners,addListener:f=>listeners.add(f),removeListener:f=>listeners.delete(f),
    emit:data=>listeners.forEach(f=>f(data))}
}
function downloads(){
  return {
    onChanged:event(),onErased:event(),
    async download(options){this.options=options;return 5},
    async search(){return [{state:'complete'}]}
  }
}
const png=new Blob(['local image'],{type:'image/png'})
test('Firefox saves a safe image path, uniquifies collisions and releases URLs',async()=>{
  const api=downloads()
  for(const [base,stem] of [['...','SC283'],['NUL','_NUL'],['a/引:用','a_引_用'],['a'.repeat(79)+'🌟','a'.repeat(79)]]){
    assert.equal(await downloadImage(api,png,['Custom'],base),5)
    assert.equal(api.options.filename,'SC283/Wallpapers/Custom/'+stem+'.png')
    assert.equal(api.options.conflictAction,'uniquify')
    assert.equal(resolveObjectURL(api.options.url),undefined)
    assert.equal(api.onChanged.listeners.size+api.onErased.listeners.size,0)
  }
  await assert.rejects(downloadImage(api,new Blob(),['Custom'],'test'),/Unsupported/)
})

test('Firefox keeps image data until its own download completes or fails',async()=>{
  for(const result of ['complete','interrupted','erased']){
    const api=downloads()
    api.search=async({id})=>{
      api.onChanged.emit({id:id+1,state:{current:'complete'}})
      assert.equal(api.onChanged.listeners.size,1)
      assert.equal(resolveObjectURL(api.options.url).size,png.size)
      if(result==='erased')api.onErased.emit(id)
      else api.onChanged.emit({id,state:{current:result}})
      return [{state:'in_progress'}]
    }
    const save=downloadImage(api,png,['Custom'],'test')
    if(result==='complete')assert.equal(await save,5)
    else await assert.rejects(save,/interrupted/)
    assert.equal(resolveObjectURL(api.options.url),undefined)
    assert.equal(api.onChanged.listeners.size+api.onErased.listeners.size,0)
  }
})

test('Firefox falls back to the downloads folder for missing or erased files',async()=>{
  let opened=0
  const api={async show(id){if(id===3)throw Error();return id===1},showDefaultFolder(){opened++}}
  await revealDownload(api,1)
  assert.equal(opened,0)
  for(const id of [undefined,2,3])await revealDownload(api,id)
  assert.equal(opened,3)
})
