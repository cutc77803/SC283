import {renderInto} from './markup.js'
import {api} from './platform.js'
import {tr} from './i18n.js'
import {presets} from './presets.js'
import {cast} from './cast.js'
import {escape as h} from './model.js'
import {$,modal,btn,db,toast,send} from './ui.js'
import {owner,number,article,identity,details,alternatives,matches,indexKey,mirror} from './catalog.js'
const host='https://image.shinycolors.wiki/'
const sourceNames=new WeakMap()
function tagged(blob,name){
  sourceNames.set(blob,name)
  return blob
}
export const sourceName=blob=>sourceNames.get(blob)||''
let index
const baseIndex=()=>index??=fetch('cards.json').then(r=>r.json())
export async function metadata(path){
  const extra=await db.get(indexKey)
  return extra?.[indexKey]?.rows?.find(r=>r[0]===path)||(await baseIndex()).find(r=>r[0]===path)
}
const defaults=new Map(Object.values(presets).map(c=>[c.path,c]))
export const activeCard=p=>!p.custom&&(p.cards?.[p.theme]||presets[p.theme]||presets.MorinoRinze)
export const cardKey=p=>activeCard(p)?.path||p.theme

export const imageKey=p=>p.custom?(typeof p.custom==='string'?p.custom:'background'):cardKey(p)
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
  const site=new URL(url).hostname
  return tagged(blob,site==='gameo.jp'?'GameΩ':site==='imassc.gamedbs.jp'?'GameDB':'ShinyColors Wiki')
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
    // Progressive reduction keeps the comparison stable on engines that
    // only use bilinear sampling for a single large reduction.
    const stages=[512,256,128,64,32].map(w=>new OffscreenCanvas(w,w*9/16).getContext('2d',{willReadFrequently:true}))
    function sample(img){
      for(const ctx of stages){
        ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height)
        ctx.drawImage(img,0,0,ctx.canvas.width,ctx.canvas.height)
        img=ctx.canvas
      }
      return stages.at(-1).getImageData(0,0,32,18).data
    }
    const expected=sample(src)
    const deadline=AbortSignal.timeout(9500)
    for(const url of urls){
      if(deadline.aborted)break
      let img
      try{
        const blob=await imageFile(url,deadline)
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
const cacheURL=path=>host+path+'?quality=hd5'
async function cachedBlob(response){
  const label=response.headers.get('X-Art-Source')
  return tagged(await response.blob(),label==='gameo'?'GameΩ':label==='wiki'?'ShinyColors Wiki':label==='db'?'GameDB':'')
}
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
  if(cached&&(!retry||retry>Date.now()))return cachedBlob(cached)
  const legacy=cached||await cache.match(host+path+'?quality=hd4')||await cache.match(host+path+'?quality=hd3')||await cache.match(host+path+'?quality=hd2')||await cache.match(host+path)
  const ref=legacy?await cachedBlob(legacy):await art(path,false)
  const probe=await createImageBitmap(ref)
  const full=probe.width>=2200
  probe.close()
  const b=full?ref:await highResolution(path,ref).catch(()=>ref)
  if(commit)await remember(path,b)
  return b
}
export async function remember(path,b){
  if(defaults.has(path))return
  const cache=await caches.open(storeName)
  const img=await createImageBitmap(b)
  const retry=!article(path)&&!details(path).portrait&&img.width<1900?Date.now()+86400000:0
  img.close()
  const label={'GameΩ':'gameo','GameDB':'db','ShinyColors Wiki':'wiki'}[sourceName(b)]||''
  await cache.put(cacheURL(path),new Response(b,{headers:{'Content-Type':b.type,'X-Retry-After':String(retry),'X-Art-Source':label}}))
  // Retain the latest selection per idol for offline switching.
  for(const req of await cache.keys()){
    const previous=new URL(req.url).pathname.slice(1)
    if(req.url!==cacheURL(path)&&owner(previous)===owner(path))await cache.delete(req)
  }
}
export async function browseCards(p,state,onPick,back){
  const d=$('modal'),id=cast.indexOf(p)+1
  const [base,stored]=await Promise.all([baseIndex(),db.get(indexKey)])
  const extra=stored[indexKey]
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
    <div class="artActions">
      <button class="soft" id="selectArt">${tr('全选当前结果')}</button>
      <button class="text" id="clearArt">${tr('清空选择')}</button>
      <span id="saveProgress" role="status"></span>
      <button class="primary" id="saveArt"></button>
    </div>
    <div id="cardTiles"></div><div class="albumFoot"><a target="_blank" rel="noreferrer" href="https://shinycolors.wiki/wiki/Card_List">Shinycolors Wiki ↗</a><a target="_blank" rel="noreferrer" href="https://gameo.jp/imassc/">GameΩ ↗</a><span id="cardState"></span></div></section>`,'albumDialog')
  const panel=$('album'),tiles=$('cardTiles'),status=$('cardState')
  const loading=new Map()
  const blobs=new Map(),controller=new AbortController(),waiting=new Set()
  let busy=0,choosing=false,closed=false
  const selected=new Set(),save=$('saveArt'),all=$('selectArt'),clear=$('clearArt'),progress=$('saveProgress')
  let saving=false
  function sync(){
    save.textContent=tr('下载已选原图')+' ('+selected.size+')'
    save.disabled=clear.disabled=saving||choosing||!selected.size
    all.disabled=saving||choosing||!tiles.children.length
    for(const box of tiles.querySelectorAll('input')){
      box.checked=selected.has(box.value);box.disabled=saving||choosing
    }
  }
  tiles.onchange=e=>{
    const box=e.target
    if(!box.matches('input'))return
    if(box.checked)selected.add(box.value);else selected.delete(box.value)
    progress.textContent='';sync()
  }
  all.onclick=()=>{
    if(searchTimer)render()
    for(const box of tiles.querySelectorAll('input'))selected.add(box.value)
    progress.textContent='';sync()
  }
  clear.onclick=()=>{selected.clear();progress.textContent='';sync()}
  save.onclick=async()=>{
    if(!api.downloads&&!window.showDirectoryPicker)return toast(tr('此浏览器不支持文件夹授权'))
    saving=true;sync()
    const queue=[...selected]
    let count=0
    try{
      const {exportRoot,saveFile}=await import('./folders.js')
      const root=await exportRoot()
      for(const path of queue){
        if(closed)return
        progress.textContent=tr('正在保存')+' '+(++count)+' / '+queue.length+' · '+tr('请保持索引打开')
        try{
          const blob=await cardBlob(path)
          if(closed)return
          const prefs={theme:p.id,cards:{[p.id]:{path,title:map.get(path)?.[1]}}}
          await navigator.locks.request('sc283-save-wallpaper',()=>saveFile(root,prefs,blob))
          selected.delete(path)
          sync()
        }catch(err){
          if(err.name==='NotAllowedError')throw err
        }
      }
      progress.textContent=tr('已保存原图')+' '+(queue.length-selected.size)+' / '+queue.length+(selected.size?' · '+tr('失败项已保留勾选'):'')
    }catch(err){
      progress.textContent=err.name==='AbortError'?'':tr(api.downloads?'未能保存原图':'请检查文件夹权限或重新选择目录')
    }finally{saving=false;sync()}
  }
  const onChange=(changes,area)=>{
    if(area!=='local'||closed||choosing||!panel.isConnected||reload.disabled)return
    const rows=changes[indexKey]?.newValue?.rows
    if(!rows)return
    const top=tiles.scrollTop
    map.clear();merge(base);merge(rows);render();tiles.scrollTop=top
  }
  api.storage.onChanged?.addListener(onChange)
  function done(){
    api.storage.onChanged?.removeListener(onChange)
    closed=true;clearTimeout(searchTimer);observer.disconnect();controller.abort()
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
      if(loading.has(path)){loading.set(path,img);continue}
      busy++;loading.set(path,img)
      art(path,true,controller.signal).then(b=>{
        if(closed)return
        const u=URL.createObjectURL(b);blobs.set(path,u);loading.get(path).src=u
      }).catch(()=>{loading.get(path).alt=tr('预览不可用')}).finally(()=>{loading.delete(path);busy--;fill()})
    }
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting)waiting.add(e.target);else waiting.delete(e.target)
    fill()
  },{root:tiles,rootMargin:'90px'})
  d.addEventListener('close',done,{once:true})
  panel.querySelector('[data-cmd=back]').onclick=()=>{done();back()}
  function render(){
    clearTimeout(searchTimer);searchTimer=0
    const kind=$('cardKind').value,game=$('cardGame').value,q=$('cardFind').value.trim()
    observer.disconnect();waiting.clear()
    const preset=presets[p.id],active=activeCard(state.prefs)?.path
    if(!map.has(preset.path))map.set(preset.path,[preset.path,preset.title,''])
    const known=new Set([...map.values()].filter(r=>!article(r[0])).map(identity))
    const rows=[...map.values()].filter(row=>(!article(row[0])||!known.has(identity(row)))&&((!game&&!kind&&!q)||matches(row,game,kind,q))).sort((a,b)=>
      b[2].localeCompare(a[2])||number(b[0]).localeCompare(number(a[0])))
    $('count').textContent=rows.length
    renderInto(tiles,rows.map(([path,name,date])=>{
      const code=number(path),info=details(path),pin=path===preset.path
      const artOnly=info.kind==='art'
      const when=artOnly?tr('说明性名称，无独立卡牌记录'):date||tr('实装日待核实')
      const badge=artOnly?'SFP · '+tr('参考图'):info.label
      return `<div class="artEntry"><button class="artTile ${active===path?'pickedArt':''} ${info.portrait?'portraitCard':''}" ${pin?'data-default="1"':'data-art="'+path+'"'} title="${h(name)} · ${h(p.idol)} · ${code} · ${h(when)}"><img decoding="async" data-path="${h(path)}" alt="…"><b>${h(name||code)}</b><small>${badge}　${artOnly?'':h(when)}</small></button><label class="chooseArt" title="${tr('选择原图')}"><input type="checkbox" value="${h(path)}" aria-label="${tr('选择原图')} · ${h(name||code)}"></label></div>`
    }).join(''))
    sync();tiles.scrollTop=0;tiles.querySelectorAll('img[data-path]').forEach(img=>observer.observe(img))
  }
  tiles.onclick=async e=>{
    const b=e.target.closest('button')
    if(saving||choosing||!b)return
    const path=b.dataset.art
    if(!path){done();onPick(null);return}
    choosing=true;sync();b.classList.add('busy');status.textContent=tr('正在加载…')
    try{
      const blob=await cardBlob(path)
      if(closed||!d.open)return
      await remember(path,blob)
      if(closed||!d.open)return
      done();onPick({path,title:map.get(path)[1]||number(path)})
    }catch{status.textContent=tr('卡面暂时无法加载，请重试')}
    finally{choosing=false;sync();b.classList.remove('busy')}
  }
  let searchTimer
  $('cardFind').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(render,110)}
  $('cardKind').onchange=$('cardGame').onchange=()=>{clearTimeout(searchTimer);render()}
  render()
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
