import {tr} from './i18n.js'
import {presets} from './presets.js'
import {cast} from './cast.js'
import {escape as h} from './model.js'
import {$,modal,btn,db,toast,send} from './ui.js'
import {owner,number,article,identity,details,alternatives,matches,indexKey,mirror} from './catalog.js'
const host='https://image.shinycolors.wiki/'
let index
const baseIndex=()=>index??=fetch('cards.json').then(r=>r.json())
export async function metadata(path){
  const extra=await db.get(indexKey)
  return extra?.[indexKey]?.rows?.find(r=>r[0]===path)||(await baseIndex()).find(r=>r[0]===path)
}
const defaults=new Map(Object.values(presets).map(c=>[c.path,c]))
export const activeCard=p=>!p.custom&&(p.cards?.[p.theme]||presets[p.theme]||presets.MorinoRinze)
export const cardKey=p=>activeCard(p)?.path||p.theme

const liveImages=new Map()
async function articleImage(path,signal){
  if(!liveImages.has(path)){
    const id=article(path)
    const res=await fetch('https://gameo.jp/imassc/'+id,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)})
    if(!res.ok)throw Error()
    const idol=cast[owner(path)-1].idol.replace(/\s/g,'')
    const links=[...(await res.text()).matchAll(/(?:href|src)="(https:\/\/gameo\.jp\/img\/imassc(?:_prism)?\/(?:card|illust)\/[^"]+\.(?:jpg|webp|png))"/gi)]
    const url=links.map(m=>m[1]).find(u=>u.includes(idol)&&!u.includes(idol+'2.'))
    if(!url)throw Error()
    liveImages.set(path,url)
  }
  return imageFile(liveImages.get(path),signal)
}
async function art(path,small,signal){
  if(article(path))return articleImage(path,signal)
  if(!owner(path)||owner(path)>cast.length)throw Error()
  if(mirror(path))return imageFile(mirror(path),signal)
  const file=path.split('/').pop()
  if(small){
    const width=details(path).sf?500:300
    try{return await imageFile(host+'thumb/'+path+'/'+width+'px-'+file,signal)}
    catch{if(signal?.aborted)throw Error()}
  }
  return imageFile(host+path,signal)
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
  if(article(path))return reference
  const row=await metadata(path)
  const urls=row?alternatives(...row):[]
  if(!urls.length)return reference
  const src=await createImageBitmap(reference)
  try{
    const ctx=new OffscreenCanvas(32,18).getContext('2d',{willReadFrequently:true})
    function sample(img){
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(img,0,0,32,18)
      return ctx.getImageData(0,0,32,18).data
    }
    const expected=sample(src)
    for(const url of urls){
      let img
      try{
        const blob=await imageFile(url,AbortSignal.timeout(6500))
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
const cacheURL=path=>host+path+'?quality=hd4'
export const presetFile=path=>defaults.get(path)?.file
export async function cardBlob(path,commit=false){
  const file=presetFile(path)
  if(file){
    const response=await fetch(file)
    if(!response.ok)throw Error('Missing preset')
    return response.blob()
  }
  if(!owner(path)||owner(path)>cast.length)throw Error()
  const cache=await caches.open(storeName)
  const cached=await cache.match(cacheURL(path))
  const retry=Number(cached?.headers.get('X-Retry-After'))
  if(cached&&(!retry||retry>Date.now()))return cached.blob()
  const legacy=cached||await cache.match(host+path+'?quality=hd3')||await cache.match(host+path+'?quality=hd2')||await cache.match(host+path)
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
  const retry=!article(path)&&!details(path).portrait&&img.width<1900?Date.now()+86400000:0
  img.close()
  await cache.put(cacheURL(path),new Response(b,{headers:{'Content-Type':b.type,'X-Retry-After':String(retry)}}))
  // Retain the latest selection per idol for offline switching.
  for(const req of await cache.keys()){
    const previous=new URL(req.url).pathname.slice(1)
    if(req.url!==cacheURL(path)&&owner(previous)===owner(path))await cache.delete(req)
  }
}
export async function browseCards(p,state,onPick,back){
  const d=$('modal'),id=cast.indexOf(p)+1
  const base=await baseIndex()
  const extra=(await db.get(indexKey))[indexKey]
  if(!d.open)return
  const map=new Map()
  function merge(rows){
    for(const row of rows||[])if(owner(row[0])===id)map.set(row[0],row)
  }
  merge(base);merge(extra?.rows)
  modal(p.idol+'  ·  '+tr('卡面'),`<section id="album"><div class="albumTools">
    ${btn('back',tr('返回'),'left','soft',tr('返回'))}
    <select id="cardGame" aria-label="Game"><option value="">${tr("全部")}</option><option value="enza">Shiny Colors</option><option value="prism">Song for Prism</option></select>
    <select id="cardKind"><option value="">${tr('全部')}</option><option value="1">P</option><option value="2">S</option><option value="fes">FES</option><option value="art">${tr("参考图")}</option></select>
    <input type="search" id="cardFind" placeholder="${tr('卡名或编号')}">
    <strong id="count"></strong>${btn('reload',tr('更新索引'),'refresh','soft',tr('更新索引'))}</div>
    <div id="cardTiles"></div><div class="albumFoot"><a target="_blank" rel="noreferrer" href="https://shinycolors.wiki/wiki/Card_List">Shinycolors Wiki ↗</a><a target="_blank" rel="noreferrer" href="https://gameo.jp/imassc/">GameΩ ↗</a><span id="cardState"></span></div></section>`,'albumDialog')
  const panel=$('album'),tiles=$('cardTiles'),status=$('cardState')
  const blobs=new Map(),controller=new AbortController(),waiting=new Set()
  let busy=0,choosing=false,closed=false
  const onChange=(changes,area)=>{
    if(area!=='local'||closed||choosing||!panel.isConnected||reload.disabled)return
    const rows=changes[indexKey]?.newValue?.rows
    if(!rows)return
    const top=tiles.scrollTop
    map.clear();merge(base);merge(rows);render();tiles.scrollTop=top
  }
  chrome.storage.onChanged?.addListener(onChange)
  function done(){
    chrome.storage.onChanged?.removeListener(onChange)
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
      if(presetFile(path)){img.src=presetFile(path);continue}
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
    const kind=$('cardKind').value,game=$('cardGame').value,q=$('cardFind').value.trim()
    observer.disconnect();waiting.clear()
    const preset=presets[p.id],active=activeCard(state.prefs)?.path
    if(!map.has(preset.path))map.set(preset.path,[preset.path,preset.title,''])
    const known=new Set([...map.values()].filter(r=>!article(r[0])).map(identity))
    const rows=[...map.values()].filter(row=>(!article(row[0])||!known.has(identity(row)))&&matches(row,game,kind,q)).sort((a,b)=>
      Number(b[0]===preset.path)-Number(a[0]===preset.path)||b[2].localeCompare(a[2])||number(b[0]).localeCompare(number(a[0])))
    $('count').textContent=rows.length
    tiles.innerHTML=rows.map(([path,name,date])=>{
      const code=number(path),info=details(path),pin=path===preset.path
      const artOnly=info.kind==='art'
      const when=artOnly?tr('说明性名称，无独立卡牌记录'):date||tr('实装日待核实')
      const badge=artOnly?'SFP · '+tr('参考图'):(pin?tr('预设卡面')+' · ':'')+info.label
      return `<button class="artTile ${active===path?'pickedArt':''} ${info.portrait?'portraitCard':''}" ${pin?'data-default="1"':'data-art="'+path+'"'} title="${h(name)} · ${h(p.idol)} · ${code} · ${h(when)}"><img data-path="${path}" alt="…"><b>${h(name||code)}</b><small>${badge}　${artOnly?'':h(when)}</small></button>`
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
  $('cardFind').oninput=$('cardKind').onchange=$('cardGame').onchange=render;render()
  const reload=panel.querySelector('[data-cmd=reload]')
  reload.onclick=async()=>{
    reload.disabled=true;reload.classList.add('spin')
    try{
      const rows=await send('gallery')
      if(!closed&&!choosing){
        const top=tiles.scrollTop
        map.clear();merge(base);merge(rows);render();tiles.scrollTop=top
        status.textContent=tr('已更新')
      }
    }catch{status.textContent=tr('已保留本地索引')}
    finally{reload.disabled=false;reload.classList.remove('spin')}
  }
  if(Date.now()-(extra?.at||0)>3600000)reload.click()
}
