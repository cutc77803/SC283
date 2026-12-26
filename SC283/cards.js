import {tr} from './i18n.js'
import {presets} from './presets.js'
import {cast} from './cast.js'
import {escape as h} from './model.js'
import {$,modal,btn,db,toast} from './ui.js'
const host='https://image.shinycolors.wiki/'
const api='https://shinycolors.wiki/w/api.php'
const valid=/^[a-f0-9]\/[a-f0-9]{2}\/CardImg-(\d{10})(?:_FES)?(?:_\d+)?\.jpg$/
let index
const seq=p=>String(cast.indexOf(p)+1).padStart(3,'0')
const number=path=>path.match(valid)?.[1]
const rarity=code=>['','N','R','SR','SSR','UR'][Number(code[2])]||'EX'
const defaults=new Map(Object.values(presets).map(c=>[c.path,c]))
export const activeCard=p=>!p.custom&&(p.cards?.[p.theme]||presets[p.theme]||presets.MorinoRinze)
export const cardKey=p=>activeCard(p)?.path||p.theme

let refreshing
// Page through the shared metadata index once per day. Never fetch artwork here.
async function fresh(base){
  const paths=new Set(),known=new Set(base.map(([path])=>path))
  let next='',seen=0
  for(let page=0;page<25;page++){
    const params=new URLSearchParams({action:'query',format:'json',list:'allimages',aiprefix:'CardImg-',ailimit:500,aiprop:'url|size'})
    if(next)params.set('aicontinue',next)
    const response=await fetch(api+'?'+params,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(13000)})
    if(!response.ok)throw Error()
    const data=await response.json()
    for(const a of data.query.allimages){
      if(!a.url?.startsWith(host)||a.width/a.height<=1.45||a.width<900||a.height<500)continue
      const path=a.url.slice(host.length),idx=Number(number(path)?.slice(3,6))
      if(idx>=1&&idx<=cast.length){
        seen++
        if(!known.has(path))paths.add(path)
      }
    }
    next=data.continue?.aicontinue
    if(!next)break
  }
  if(next||seen<base.length*0.8)throw Error()
  return [...paths]
}
async function art(path,small,signal){
  if(defaults.has(path)&&small)return presetBlob(defaults.get(path))
  if(!valid.test(path))throw Error()
  const file=path.split('/').pop()
  const target=small?'thumb/'+path+'/300px-'+file:path
  return imageFile(host+target,signal)
}
async function imageFile(url,signal){
  const r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:signal&&AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(14000)]):AbortSignal.timeout(14000),referrerPolicy:'no-referrer'})
  if(!r.ok||!r.headers.get('Content-Type')?.startsWith('image/'))throw Error()
  const blob=await r.blob()
  if(!blob.size||blob.size>12*1024*1024)throw Error()
  return blob
}
// GameΩ uses Japanese titles and a trailing 2 for FES. Verify each
// candidate against the indexed picture before accepting a higher resolution.
async function highResolution(path,reference){
  const rows=await(index??=fetch('cards.json').then(r=>r.json()))
  const row=rows.find(r=>r[0]===path)
  const idol=cast[Number(number(path).slice(3,6))-1]
  if(!row?.[1]||!idol||/_\d+\.jpg$/.test(path))return reference
  const title=row[1].replace(/[/:#]/g,'').replace(/’/g,"'").replace(/…/g,'...')
  const name='【'+title+'】'+idol.idol.replace(/\s/g,'')+(path.includes('_FES')?'2':'')
  const base='https://gameo.jp/img/imassc/card/'+encodeURIComponent(name)+'.'
  const formats=row[2]>'2024/10/08'?['webp','jpg']:['jpg','webp']
  const src=await createImageBitmap(reference)
  try{
    const ctx=new OffscreenCanvas(32,18).getContext('2d',{willReadFrequently:true})
    function sample(img){
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(img,0,0,32,18)
      return ctx.getImageData(0,0,32,18).data
    }
    const expected=sample(src)
    for(const ext of formats){
      let img
      try{
        const blob=await imageFile(base+ext,AbortSignal.timeout(6500))
        img=await createImageBitmap(blob)
        if(img.width<=src.width||img.height<=src.height||Math.abs(img.width/img.height-src.width/src.height)>.025)continue
        const actual=sample(img)
        let delta=0
        for(let i=0;i<actual.length;i++)delta+=Math.abs(expected[i]-actual[i])
        if(delta/(32*18*3)<9)return blob
      }catch(error){if(error.name==='TimeoutError')break}
      finally{img?.close()}
    }
    return reference
  }finally{src.close()}
}
const storeName='283-online-active'
const cacheURL=path=>host+path+'?quality=hd2'
// Only cache presets that have been opened. Never evict them when a different card is picked.
const pendingPresets=new Map()
function presetBlob(card){
  if(!pendingPresets.has(card.path)){
    const task=loadPreset(card).finally(()=>pendingPresets.delete(card.path))
    pendingPresets.set(card.path,task)
  }
  return pendingPresets.get(card.path)
}
async function loadPreset(card){
  const cache=await caches.open('283-gameo-presets-v1')
  const cached=await cache.match(card.url)
  if(cached)return cached.blob()
  try{
    const blob=await imageFile(card.url,AbortSignal.timeout(9000))
    const img=await createImageBitmap(blob)
    const hd=img.width>=1920&&img.height>=1080
    img.close()
    if(!hd)throw Error()
    await cache.put(card.url,new Response(blob,{headers:{'Content-Type':blob.type}})).catch(()=>{})
    return blob
  }catch{
    // Use the same card temporarily, and retry GameΩ next time.
    return imageFile(host+card.path)
  }
}
export async function cardBlob(path,commit=false){
  if(defaults.has(path))return presetBlob(defaults.get(path))
  if(!valid.test(path))throw Error()
  const cache=await caches.open(storeName)
  const cached=await cache.match(cacheURL(path))
  const retry=Number(cached?.headers.get('X-Retry-After'))
  if(cached&&(!retry||retry>Date.now()))return cached.blob()
  const legacy=cached||await cache.match(host+path)
  const ref=legacy?await legacy.blob():await art(path,false)
  const probe=await createImageBitmap(ref);probe.close()
  const b=await highResolution(path,ref).catch(()=>ref)
  if(commit)await remember(path,b)
  return b
}
export async function remember(path,b){
  if(defaults.has(path))return
  const cache=await caches.open(storeName)
  const img=await createImageBitmap(b)
  const retry=img.width<1900?Date.now()+86400000:0
  img.close()
  await cache.put(cacheURL(path),new Response(b,{headers:{'Content-Type':b.type,'X-Retry-After':String(retry)}}))
  for(const req of await cache.keys())if(req.url!==cacheURL(path))await cache.delete(req)
}
export async function browseCards(p,state,onPick,back){
  const d=$('modal'),id=seq(p),cacheKey='artIndex:v2'
  const base=await(index??=fetch('cards.json').then(r=>r.json()))
  const extra=(await db.get(cacheKey))[cacheKey]
  if(!d.open)return
  const map=new Map(base.filter(([path])=>number(path)?.slice(3,6)===id).map(row=>[row[0],row]))
  function merge(paths){
    for(const path of paths||[])if(number(path)?.slice(3,6)===id&&!map.has(path))map.set(path,[path,'','new'])
  }
  merge(extra?.paths)
  modal(p.idol+'  ·  '+tr('卡面'),`<section id="album"><div class="albumTools">
    ${btn('back',tr('返回'),'left','soft',tr('返回'))}
    <select id="cardKind"><option value="">${tr('全部')}</option><option value="1">P</option><option value="2">S</option><option value="fes">FES</option></select>
    <input type="search" id="cardFind" placeholder="${tr('卡名或编号')}">
    <strong id="count"></strong>${btn('reload',tr('更新索引'),'refresh','soft',tr('更新索引'))}</div>
    <div id="cardTiles"></div><div class="albumFoot"><a target="_blank" rel="noreferrer" href="https://shinycolors.wiki/wiki/Card_List">Shinycolors Wiki ↗</a><a target="_blank" rel="noreferrer" href="https://gameo.jp/imassc/">GameΩ ↗</a><span id="cardState"></span></div></section>`,'albumDialog')
  const panel=$('album'),tiles=$('cardTiles'),status=$('cardState')
  const blobs=new Map(),controller=new AbortController(),waiting=new Set()
  let busy=0,choosing=false,closed=false
  function done(){
    closed=true;observer.disconnect();controller.abort()
    waiting.clear()
    for(const u of blobs.values())URL.revokeObjectURL(u)
    d.removeEventListener('close',done)
  }
  async function fill(){
    while(!closed&&busy<4&&waiting.size){
      const img=waiting.values().next().value;waiting.delete(img)
      if(!img.isConnected||img.src)continue
      const path=img.dataset.path
      if(blobs.has(path)){img.src=blobs.get(path);continue}
      busy++
      art(path,true,controller.signal).then(b=>{
        if(closed)return
        const u=URL.createObjectURL(b);blobs.set(path,u);img.src=u
      }).catch(()=>{img.alt=tr('预览不可用')}).finally(()=>{busy--;fill()})
    }
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting)waiting.add(e.target);else waiting.delete(e.target)
    fill()
  },{root:tiles,rootMargin:'90px'})
  d.addEventListener('close',done,{once:true})
  panel.querySelector('[data-cmd=back]').onclick=()=>{done();back()}
  function render(){
    const kind=$('cardKind').value,q=$('cardFind').value.toLowerCase().trim()
    observer.disconnect();waiting.clear()
    const rows=[...map.values()].filter(([path,title])=>{
      const code=number(path)
      return (!kind||(kind==='fes'?path.includes('_FES'):code[0]===kind))&&(title+' '+code+' '+rarity(code)).toLowerCase().includes(q)
    }).sort((a,b)=>b[2].localeCompare(a[2])||b[0].split('/')[2].localeCompare(a[0].split('/')[2]))
    const preset=presets[p.id],prism=preset.path.includes('SfpCardImg-')
    const active=activeCard(state.prefs)?.path
    const pin=(!kind||kind===(prism?'2':number(preset.path)[0])||(kind==='fes'&&preset.path.includes('_FES')))&&
      (preset.title+' '+preset.path+' '+(prism?'SR':rarity(number(preset.path)))).toLowerCase().includes(q)
    const rest=rows.filter(([path])=>!pin||path!==preset.path)
    $('count').textContent=rest.length+Number(pin)
    const label=prism?'S-SR · Song for Prism':(number(preset.path)[0]==='1'?'P':'S')+'-'+rarity(number(preset.path))+(preset.path.includes('_FES')?' · FES':'')
    tiles.innerHTML=(pin?`<button data-default="1" class="artTile ${active===preset.path?'pickedArt':''}"><img data-path="${preset.path}" alt=""><b>${h(preset.title)}</b><small>${tr('预设卡面')} · ${label}</small></button>`:'')+rest.map(([path,name,date])=>{
      const code=number(path),variant=(path.match(/_(\d+)\.jpg/)||[])[1]
      const badge=(code[0]==='1'?'P':'S')+'-'+rarity(code)+(path.includes('_FES')?' · FES':'')+(variant?' · '+variant:'')
      return `<button class="artTile ${active===path?'pickedArt':''}" data-art="${path}" title="${h(name)} · ${code} ${h(date)}"><img data-path="${path}" alt="…"><b>${h(name||code)}</b><small>${badge}　${h(date==='new'?'NEW':date)}</small></button>`
    }).join('')
    tiles.scrollTop=0;tiles.querySelectorAll('img[data-path]').forEach(img=>observer.observe(img))
  }
  tiles.onclick=async e=>{
    const b=e.target.closest('button')
    if(choosing||!b)return
    const path=b.dataset.art
    if(!path){done();onPick(null);return}
    choosing=true;b.classList.add('busy');status.textContent=tr('正在加载…')
    try{
      const blob=await cardBlob(path)
      if(closed||!d.open)return
      await remember(path,blob)
      if(closed||!d.open)return
      done();onPick({path,title:map.get(path)[1]||number(path)})
    }catch{status.textContent=tr('卡面暂时无法加载，请重试')}
    finally{choosing=false;b.classList.remove('busy')}
  }
  $('cardFind').oninput=$('cardKind').onchange=render;render()
  const reload=panel.querySelector('[data-cmd=reload]')
  reload.onclick=async()=>{
    reload.disabled=true;reload.classList.add('spin')
    try{
      const paths=await (refreshing??=fresh(base).finally(()=>{refreshing=null}))
      await db.set({[cacheKey]:{paths,at:Date.now()}})
      if(!closed&&!choosing){
        const n=map.size,top=tiles.scrollTop
        merge(paths)
        if(n!==map.size){render();tiles.scrollTop=top}
        status.textContent=tr('已更新')
      }
    }catch{status.textContent=tr('已保留本地索引')}
    finally{reload.disabled=false;reload.classList.remove('spin')}
  }
  if(Date.now()-(extra?.at||0)>86400000)reload.click()
}
