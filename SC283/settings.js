import {sidebar,columns} from './sidebar.js'
import {minimalPanel,bindMinimal} from './minimal.js'
import {calendarFile,readCalendarFile} from './local-calendar.js'
import {showImport} from './import-dialog.js'
import {portable,readBackup} from './backup.js'
import {saveDisplay} from './preferences.js'
import {renderInto} from './markup.js'
import {api} from './platform.js'
import {peopleHTML,bindProducer,languages} from './producer.js'
import {bindExport} from './folders.js'
import {details} from './catalog.js'
import {browseCards,activeCard,imageKey,cardBlob,presetFile,sourceName} from './cards.js'
import {stylePanel,bindStyle} from './appearance.js'
import {tr,locale,region} from './i18n.js'
import {cast,person,profiles} from './cast.js'
import {escape as h} from './model.js'
import {$,icon,btn,portrait,toast,modal,send,fmt,db,download} from './ui.js'
export function showSyncProgress(state){
  const last=$('feedAt')
  if(last){
    last.textContent=tr(state.autoFeed===false?'已暂停':'每 3 分钟')+' · '+fmt(state.feedInfo?.at)
    for(const el of document.querySelectorAll('[data-sync-time]'))el.textContent=fmt(state.feedInfo?.times?.[el.dataset.syncTime])
  }
}
let resolution=''
let wallKey='',objectURL,wallVersion=0
function images(op,key,value){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('sc283-gallery',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('images')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const base=open.result
      const tx=base.transaction('images',op==='get'||op==='getAllKeys'?'readonly':'readwrite'),store=tx.objectStore('images')
      const q=op==='put'?store.put(value,key):op==='getAllKeys'?store.getAllKeys():store[op](key)
      tx.oncomplete=()=>{resolve(q.result);base.close()}
      tx.onabort=()=>{reject(tx.error);base.close()}
    }
  })
}
const fileKey=p=>typeof p.custom==='string'?p.custom:'background'
import {particles,effectPanel,bindEffects} from './effects.js'
let aspect=16/9,current
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
function frame(p){
  if(!p.frames)p.frames={[imageKey(p)]:{fit:p.fit||'cover',zoom:p.zoom||100,legacyX:p.position}}
  return p.frames[imageKey(p)]??={fit:'cover',zoom:100,x:0,y:0}
}
// Offsets are fractions of the viewport, not percentages of the cropped strip.
function bounds(f){
  const ratio=innerWidth/innerHeight
  const fitWidth=(aspect>ratio)===(f.fit==='contain')
  const w=(fitWidth?1:aspect/ratio)*f.zoom/100,h=w*ratio/aspect
  const maxX=(1+w)/2-Math.min(w*.3,.12),maxY=(1+h)/2-Math.min(h*.3,.12)
  const x=clamp(f.x??((f.legacyX??50)-50)/100*(1-w),-maxX,maxX)
  const y=clamp(f.y||0,-maxY,maxY)
  return {w,h,x,y,maxX,maxY}
}
function framing(p){
  const f=frame(p),{w,h,x,y,maxX,maxY}=bounds(f)
  if($('previewBox')){ $('previewBox').style.aspectRatio=innerWidth+'/'+innerHeight; $('previewBox').style.setProperty('--screen-ratio',innerWidth/innerHeight) }
  for(const el of [$('wall'),$('previewImg')]){
    if(!el)continue
    el.style.backgroundSize=w*100+'% '+h*100+'%'
    // Lengths in viewport pixels are converted to the preview's local coordinate system.
    el.style.backgroundPosition=(.5+x-w/2)*el.clientWidth+'px '+(.5+y-h/2)*el.clientHeight+'px'
    if(el.id==='previewImg'){
      el.style.backgroundImage=$('wall').style.backgroundImage
      $('previewBg').style.backgroundImage=$('backfill').style.backgroundImage
    }
  }
  $('shade').style.opacity=p.shade/100
  if($('fxPreview'))$('fxPreview').style.transform='scale('+$('previewBox').clientWidth/innerWidth+')'
  if($('previewMask'))$('previewMask').style.opacity=p.shade/100
  if($('fit'))$('fit').value=f.fit
  for(const [k,v] of Object.entries({zoom:f.zoom,darkness:p.shade,position:100*x/maxX,vertical:100*y/maxY})){
    const el=$(k)
    if(el){
      el.value=Math.round(v*10)/10
      $(k+'Value').value=el.value
    }
  }
  if($('fullZoom'))$('fullZoom').value=f.zoom
}
window.addEventListener('resize',()=>current&&framing(current.prefs))
function move(p,x,y){
  const f=frame(p),{maxX,maxY}=bounds(f)
  f.x=clamp(x,-maxX,maxX);f.y=clamp(y,-maxY,maxY)
  framing(p)
}
function zoomAt(p,zoom,u=0,v=0){
  const f=frame(p),{x,y}=bounds(f),old=f.zoom
  f.zoom=clamp(Math.round(zoom*10)/10,25,400)
  move(p,u+(x-u)*f.zoom/old,v+(y-v)*f.zoom/old)
}
function attachPan(state,el){
  let drag
  el.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return
    el.setPointerCapture(e.pointerId)
    drag={...bounds(frame(state.prefs)),sx:e.clientX,sy:e.clientY}
  }
  el.onpointermove=e=>{
    if(!drag||!el.hasPointerCapture(e.pointerId))return
    move(state.prefs,drag.x+(e.clientX-drag.sx)/el.clientWidth,drag.y+(e.clientY-drag.sy)/el.clientHeight)
  }
  el.onlostpointercapture=()=>{drag=null;state.save()}
  el.addEventListener('wheel',e=>{
    if(!e.deltaY)return
    e.preventDefault()
    const r=el.getBoundingClientRect(),p=state.prefs
    zoomAt(p,frame(p).zoom*Math.exp(-clamp(e.deltaY*(e.deltaMode?20:1),-130,130)*.001),
      (e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5)
    state.save()
  },{passive:false})
}
function resetFraming(state,fit){
  Object.assign(frame(state.prefs),{fit,zoom:100,x:0,y:0})
  framing(state.prefs);state.save()
}
function editPercent(input,commit){
  let before
  input.onfocus=()=>{before=input.value;input.select()}
  input.onpointerdown=()=>{
    if(document.activeElement!==input)input.addEventListener('click',()=>input.select(),{once:true})
  }
  input.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape'||e.key==='Enter'){
      e.preventDefault()
      if(e.key==='Escape')input.value=before
      input.blur()
    }
  }
  input.onblur=()=>{
    const value=input.valueAsNumber
    input.value=Number.isFinite(value)?clamp(Math.round(value*10)/10,+input.min,+input.max):before
    if(before!==input.value)commit(+input.value)
  }
}
function setupFraming(state){
  framing(state.prefs)
  $('fit').onchange=e=>resetFraming(state,e.target.value)
  for(const id of ['darkness','zoom','position','vertical']){
    const el=$(id)
    el.oninput=()=>{
      const p=state.prefs,{x,y,maxX,maxY}=bounds(frame(p)),v=+el.value
      if(id==='darkness'){p.shade=v;framing(p)}
      if(id==='zoom')zoomAt(p,v)
      if(id==='position')move(p,v/100*maxX,y)
      if(id==='vertical')move(p,x,v/100*maxY)
    }
    el.onchange=()=>state.save()
    editPercent($(id+'Value'),v=>{
      el.value=v
      el.oninput()
      state.save()
    })
  }
  $('frameReset').onclick=()=>resetFraming(state,frame(state.prefs).fit)
  attachPan(state,$('previewBox'))
}
function fullFrame(state){
  const d=$('modal')
  d.classList.add('framing')
  const over=document.createElement('div')
  over.id='fullEditor'
  renderInto(over,`<div id="panSurface" tabindex="0"></div><div class="panTools">
    <span>${tr('拖动平移 · 滚轮缩放')}</span>
    ${btn('minus','−','','soft','−')}${percent('fullZoom',tr('缩放'),frame(state.prefs).zoom,25,400)}${btn('plus','+','','soft','+')}
    ${btn('contain',tr('适应屏幕'),'','soft',tr('适应屏幕'))}
    ${btn('cover',tr('铺满屏幕'),'','soft',tr('铺满屏幕'))}
    ${btn('center',tr('居中'),'','soft',tr('居中'))}
    ${btn('finish',tr('完成'),'check','primary',tr('完成'))}</div>`)
  d.append(over)
  framing(state.prefs)
  editPercent($('fullZoom'),value=>{zoomAt(state.prefs,value);state.save()})
  attachPan(state,$('panSurface'))
  $('panSurface').focus()
  over.addEventListener('pointerdown',e=>{
    if(e.target.id==='panSurface')over.classList.add('dragging')
  })
  over.addEventListener('lostpointercapture',()=>over.classList.remove('dragging'))
  over.onclick=e=>{
    const c=e.target.closest('button')?.dataset.cmd,p=state.prefs
    if(c==='finish'){d.close();return}
    if(c==='center')move(p,0,0)
    else if(c==='cover'||c==='contain')return resetFraming(state,c)
    else if(c==='plus'||c==='minus')zoomAt(p,frame(p).zoom+(c==='plus'?5:-5))
    else return
    state.save()
  }
  over.onkeydown=e=>{
    const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!dir)return
    e.preventDefault()
    const p=state.prefs,{x,y}=bounds(frame(p)),step=e.shiftKey?10:1
    move(p,x+dir[0]*step/innerWidth,y+dir[1]*step/innerHeight);state.save()
  }
  d.addEventListener('close',()=>{over.remove();d.classList.remove('framing')},{once:true})
}

export async function background(state){
  const p=state.prefs,wall=$('wall')
  current=state;framing(p);particles(p)
  const key=imageKey(p)
  if(key===wallKey){
    try{
      const old=JSON.parse(localStorage.getItem('firstWall')||'{}')
      if(old.key===key&&(old.pos!==wall.style.backgroundPosition||old.size!==wall.style.backgroundSize||old.shade!==p.shade/100)){
        localStorage.setItem('firstWall',JSON.stringify({...old,shade:p.shade/100,w:innerWidth,h:innerHeight,size:wall.style.backgroundSize,pos:wall.style.backgroundPosition}))
      }
    }catch{}
    return
  }
  wallKey=key;resolution=''
  const version=++wallVersion
  let src,nextURL,provider=''
  if(p.custom)try {
    const file=await images('get',fileKey(p))
    if(version!==wallVersion)return
    if(file)src=nextURL=URL.createObjectURL(file)
    else toast(tr('本机未找到自定义壁纸，请重新选择'))
  }catch(e){console.error('Wallpaper storage',e);toast(tr('无法读取自定义壁纸'))}
  const card=activeCard(p)
  if(card)src=presetFile(card.path)
  if(card&&!src){
    try{
      const art=await cardBlob(card.path,true)
      if(version!==wallVersion)return
      provider=sourceName(art)
      src=nextURL=URL.createObjectURL(art)
    }catch{if(version===wallVersion)toast(tr('暂时无法加载壁纸，请检查网络'))}
  }
  if(!src){
    if(version===wallVersion)wallKey=''
    return
  }
  const img=new Image()
  img.src=src
  img.fetchPriority='high'
  try{await img.decode()}catch{
    if(nextURL)URL.revokeObjectURL(nextURL)
    if(version===wallVersion){wallKey='';toast(tr('暂时无法加载壁纸，请检查网络'))}
    return
  }
  if(version!==wallVersion){if(nextURL)URL.revokeObjectURL(nextURL);return}
  const previous=objectURL
  objectURL=nextURL
  resolution=img.naturalWidth?img.naturalWidth+' × '+img.naturalHeight+(provider?' · '+provider:''):''
  if($('wallSize'))$('wallSize').textContent=resolution
  aspect=img.naturalWidth/img.naturalHeight||16/9
  wall.style.backgroundImage='url("'+src+'")'
  let backdrop=wall.style.backgroundImage
  if(p.custom&&img.naturalWidth){
    const probe=document.createElement('canvas')
    probe.width=probe.height=12
    const ctx=probe.getContext('2d')
    ctx.drawImage(img,0,0,12,12)
    const alpha=ctx.getImageData(0,0,12,12).data
    if(alpha.filter((v,i)=>i%4===3&&v<128).length>15)
      backdrop='radial-gradient(ellipse at 73% 34%,#9fbce8 0%,#4b699e 43%,#1c2b54 90%)'
  }
  $('backfill').style.backgroundImage=backdrop
  framing(state.prefs)
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(previous)URL.revokeObjectURL(previous)
    if(version!==wallVersion)return
    const cover=$('firstPaint')
    if(cover){
      cover.classList.add('ready')
      setTimeout(()=>{cover.remove();document.documentElement.style.removeProperty('--first-image')},220)
    }
    try{
      const old=JSON.parse(localStorage.getItem('firstWall')||'{}')
      let preview=old?.key===key&&old.preview
      if(!preview){
        const small=document.createElement('canvas')
        const scale=Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight))
        small.width=Math.max(1,Math.round(img.naturalWidth*scale))
        small.height=Math.max(1,Math.round(img.naturalHeight*scale))
        small.getContext('2d').drawImage(img,0,0,small.width,small.height)
        preview=small.toDataURL('image/jpeg',.83)
      }
      localStorage.setItem('firstWall',JSON.stringify({key,preview,file:card&&presetFile(card.path),shade:p.shade/100,w:innerWidth,h:innerHeight,size:wall.style.backgroundSize,pos:wall.style.backgroundPosition}))
    }catch{}
  }))
}
export async function stepWall(state,dir){
  const saved=await images('getAllKeys').catch(()=>[])
  const p=state.prefs
  const index=p.custom?cast.length+saved.indexOf(fileKey(p)):cast.findIndex(c=>c.id===p.theme)
  const total=cast.length+saved.length
  const n=(index+dir+total)%total
  if(n<cast.length)changeWall(state,cast[n].id)
  else selectFile(state,saved[n-cast.length])
}
function changeWall(state,id){
  state.prefs.theme=id;state.prefs.custom=null
  state.reapply();state.save()
}
function selectFile(state,id){
  state.prefs.custom=id;state.reapply();state.save();if($('modal').open)$('modal').close()
}
async function upload(state,file){
  if(!file||!/^image\/(webp|png|jpeg|avif|gif|bmp)$/.test(file.type))return toast(tr('请选用 PNG、JPG、GIF、AVIF 或 WebP 图片'))
  try{
    const image=await createImageBitmap(file);const portraitFit=image.width/image.height<innerWidth/innerHeight*.86;image.close()
    const id='photo-'+Date.now()+'-'+crypto.randomUUID()
    await images('put',id,file)
    state.prefs.frames[id]={fit:portraitFit?'contain':'cover',zoom:100,x:0,y:0}
    state.prefs.custom=id;state.reapply();state.save()
    settings(state,'wall');fullFrame(state)
  }catch{toast(tr('图片无法读取或本机存储不足'))}
}
let thumbnails=[]
function releaseThumbs(){thumbnails.forEach(u=>URL.revokeObjectURL(u));thumbnails=[]}
$('modal').addEventListener('close',releaseThumbs)
async function savedImages(state){
  const holder=$('savedWalls')
  try{
    const keys=await images('getAllKeys')
    if(keys.length)holder.hidden=false
    for(const key of keys.reverse()){
      const file=await images('get',key)
      if(!holder.isConnected||!file)return
      const src=URL.createObjectURL(file)
      thumbnails.push(src)
      const entry=document.createElement('div')
      entry.className='saved'+(state.prefs.custom&&fileKey(state.prefs)===key?' active':'')
      renderInto(entry,`<button class="chooseSaved" title="${tr('使用这张壁纸')}"><img data-local-src="${h(src)}" alt="${tr('我的壁纸')}"></button>${btn('remove',tr('删除壁纸'),'close')}`)
      entry.firstChild.onclick=()=>selectFile(state,key)
      entry.lastChild.onclick=async()=>{
        if(!confirm(tr('从本机壁纸库中删除这张图片？')))return
        await images('delete',key);delete state.prefs.frames[key];delete state.prefs.cardEffects?.[key];state.save()
        if(state.prefs.custom&&fileKey(state.prefs)===key)changeWall(state,state.prefs.theme)
        settings(state,'wall')
      }
      holder.append(entry)
    }
  }catch(e){console.error('Wallpaper storage',e);toast(tr('无法读取自定义壁纸'))}
}

const toggler=(id,label,bool)=>`<label class="switchLine">${label}<input type="checkbox" role="switch" id="${id}" ${bool?'checked':''}></label>`
const percent=(id,label,val,min,max)=>`<span class="editPercent"><input id="${id}" aria-label="${label} (%)" type="number" step="0.1" min="${min}" max="${max}" value="${val}">%</span>`
const slider=(id,label,val,min=0,max=100)=>`<div class="slider"><label for="${id}">${label}</label><input id="${id}" type="range" step="0.1" value="${val}" min="${min}" max="${max}">${percent(id+'Value',label,val,min,max)}</div>`
export function settings(state,tab='wall'){
  releaseThumbs()
  const p=state.prefs,s=state.schedule,feed=state.feedInfo
  const tabs={wall:tr('壁纸'),home:tr('主页组件'),producer:tr('我的担当'),sidebar:tr('侧栏'),sync:tr('同步与数据')}
  const content={
    sidebar:tab==='sidebar'?sidebarPanel(p):'',
    producer:tab==='producer'?peopleHTML()+`<div class="row"><button id="showIntro" class="text">${tr('重新引导')}</button><span class="spacer"></span><button id="savePeople" class="primary">${tr('保存')}</button></div>`:'',
    wall:`<section class="wallEditor">
      <h3 class="wallTitle">${p.custom?tr('我的壁纸'):h((person[p.theme]?.idol||'')+'　'+(activeCard(p)?.title||''))}</h3>
      <div class="row toolsRow">${btn('custom',tr('从文件选择'),'photo','soft',tr('选择图片'))}${btn('folder',tr('本地图库'),'layout','soft',tr('本地图库'))}
      <input hidden type="file" id="image" accept="image/png,image/jpeg,image/gif,image/webp,image/avif">
      <input hidden type="file" webkitdirectory id="folder">
      <span class="spacer"></span>
      <select id="fit" aria-label="${tr('壁纸填充')}"><option value="cover">${tr('铺满屏幕')}</option><option value="contain">${tr('适应屏幕')}</option></select></div>
      <div class="previewRow"><div id="previewBox" title="${tr('拖动平移 · 滚轮缩放')}"><div id="previewBg"></div><div id="previewImg"></div><div id="previewMask"></div><div id="fxPreview" aria-hidden="true"></div></div>
      <div>${slider('darkness',tr('背景暗度'),p.shade)}${slider('zoom',tr('缩放'),frame(p).zoom,25,400)}${slider('position',tr('左右取景'),0,-100,100)}${slider('vertical',tr('上下取景'),0,-100,100)}
      <div class="row">${btn('expand',tr('全屏取景'),'layout','soft',tr('全屏取景'))}<span class="spacer"></span><button id="frameReset" class="text">${tr('重置')}</button></div></div></div>
      <div class="wallExport"><span id="wallSize">${resolution}</span><button type="button" class="soft" id="saveOriginal">${tr('保存原图')}</button><button type="button" class="text" id="showOriginal">${tr('打开目录')}</button><button type="button" class="text" id="chooseRoot" ${api.downloads?'hidden':''}>${tr('更改目录')}</button>
        <span id="wallLocation">SC283 / Wallpapers</span></div>
      <section id="savedWalls" hidden><strong>${tr('我的壁纸')}</strong></section>
      </section>
      <section class="wallCast">
      <div class="castHeading"><h3>${tr('卡面索引')}</h3><small>${tr('选择偶像查看卡面')}</small></div>
      <div class="wallGrid">${cast.map(c=>`<button class="wallChoice ${!p.custom&&p.theme===c.id?'selected':''}" data-id="${c.id}" title="${c.idol}">${portrait(c)}<span>${c.idol}</span></button>`).join('')}</div>
      </section>${effectPanel()}
      `,
    home:`${toggler('minimalMode',tr('极简模式'),p.minimal)}${minimalPanel()}${toggler('dailyMode',tr('日常模式'),!p.minimal&&p.daily)}${stylePanel(p)}<div class="row toolsRow">${tr('拖动可移动组件，右下角调整大小。')}<span class="spacer"></span>${btn('layout',tr('调整布局'),'layout','primary',tr('调整布局'))}</div>
      <div class="widgetList">${Object.entries(state.widgets).map(([k,v])=>toggler(k+'Toggle',v,!p.hidden.includes(k))).join('')}</div>
      <button class="soft" id="resetLayout">${tr('恢复默认布局')}</button>`,
    sync:`<div class="syncLine"><b>${tr('出演日历')}</b><span>${tr(state.calendarAuto?'每两小时':'手动维护')}</span></div>
      ${toggler('calendarAuto',tr('自动查找公开活动'),!!state.calendarAuto)}
      ${state.calendarAudit?`<details><summary>${tr('最近一次全员复查')} · ${fmt(state.calendarAudit.at)}</summary><p>${tr('活动页')} ${state.calendarAudit.actors}/28　${tr('账号')} ${state.calendarAudit.accounts}/29　${tr('姓名搜索')} ${state.calendarAudit.names}/28</p>${state.calendarAudit.indexes<29||state.calendarAudit.profiles<29?`<p>Yahoo! ${state.calendarAudit.indexes}/29　FxTwitter ${state.calendarAudit.profiles}/29</p>`:''}${state.calendarAudit.failed.length?`<p>${tr('待重试')} · ${h(state.calendarAudit.failed.join('、'))}</p>`:''}</details>`:''}
      ${toggler('showEstimates',tr('显示推算日程'),state.showEstimates!==false)}
      ${toggler('clues',tr('显示待核实的日程'),state.clues)}
      <div class="syncLine"><b>${tr('成员动态')}</b><span id="feedAt">${state.autoFeed===false?tr('已暂停'):tr('每 3 分钟')} · ${fmt(feed?.at)}</span></div>
      ${toggler('autoFeed',tr('自动更新动态'),state.autoFeed!==false)}
      <details><summary>${tr('各成员上次成功获取时间')}</summary>${profiles.map(c=>`<div class="syncLine"><span>${c.name}</span><span data-sync-time="${c.id}">${fmt(feed?.times?.[c.id])}</span></div>`).join('')}</details>
      <section class="backupPanel">
      <h3>${tr('本地备份与迁移')}</h3>
      <p>${tr('可在 Chrome 和 Firefox 之间迁移担当、关注、侧栏、书签和日程。')}</p>
      <label class="restoreDisplay"><input type="checkbox" id="restoreDisplay" checked> ${tr('导入时一并恢复主页模式、组件显隐、提醒和日历显示偏好')}</label>
      <div class="row backupActions">${btn('backup',tr('导出备份'),'save','primary',tr('导出备份'))}
      ${btn('restoreBackup',tr('导入备份'),'up','soft',tr('导入备份'))}
      <input id="backupFile" type="file" accept=".json,application/json" hidden></div>
      <small>${tr('不含壁纸、动态、已读状态和联网开关。备份含私人信息，请妥善保管。')}</small>
      </section>
      <h3>${tr('仅迁移日历')}</h3>
      <div class="row backupActions">${btn('export',tr('导出本地日历'),'','soft',tr('导出本地日历'))}
      ${btn('importLocal',tr('导入本地日历'),'','soft',tr('导入本地日历'))}<input type="file" id="calendarFile" accept=".json,application/json" hidden></div>`
  }
  modal(tr('主页设置'),`<div class="tabs">${Object.entries(tabs).map(([k,v])=>`<button class="${tab===k?'on':''}" data-tab="${k}">${v}</button>`).join('')}</div><div class="reading settings">${content[tab]}</div>`,'config')
  const d=$('modal')
  const langBox=document.createElement('select')
  langBox.id='language'
  langBox.setAttribute('aria-label','语言 / 言語 / Language')
  renderInto(langBox,languages)
  if(tab==='wall'){
    d.classList.add('wallConfig')
    d.querySelector('header h2').after(d.querySelector('.tabs'))
  }
  langBox.value=region
  d.querySelector('header h2').after(langBox)
  langBox.onchange=()=>{
    localStorage.setItem('sc283Language',langBox.value)
    sessionStorage.reopen=tab
    location.reload()
  }
  d.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>settings(state,b.dataset.tab))
  function on(k,fn){d.querySelector('[data-cmd='+k+']').onclick=fn}
  if(tab==='sidebar')return bindSidebar(state)
  if(tab==='producer')return bindProducer(state)
  if(tab==='wall'){
    setupFraming(state)
    bindExport(p,prefs=>prefs.custom?images('get',fileKey(prefs)):cardBlob(activeCard(prefs).path,true))
    savedImages(state)
    on('expand',()=>fullFrame(state))
    bindEffects(state,d,editPercent)
    d.querySelectorAll('.wallChoice').forEach(b=>b.onclick=()=>{
      const c=person[b.dataset.id]
      browseCards(c,state,card=>{
        const p=state.prefs
        p.cards??={}
        if(card){
          p.cards[c.id]=card
          p.frames??={}
          if(details(card.path).portrait)p.frames[card.path]??={fit:'contain',zoom:100,x:0,y:0}
        }
        else delete p.cards[c.id]
        changeWall(state,c.id);d.close()
      },()=>settings(state,'wall')).catch(()=>toast(tr('卡面暂时无法加载，请重试')))
    })
    on('custom',()=>$('image').click());on('folder',()=>$('folder').click())
    $('image').onchange=e=>upload(state,e.target.files[0])
    $('folder').onchange=e=>{
      const files=Array.from(e.target.files).filter(f=>/^image\/(webp|png|jpeg|avif|gif|bmp)$/.test(f.type))
      if(!files.length)return toast(tr('此文件夹内没有可用图片'))
      const urls=files.map(f=>URL.createObjectURL(f))
      modal(tr('本地图库'),`<div class="reading gallery">${urls.map((u,i)=>`<button title="${h(files[i].name)}"><img loading="lazy" data-local-src="${h(u)}"></button>`).join('')}</div>`,'large')
      d.querySelectorAll('.gallery button').forEach((b,i)=>b.onclick=()=>upload(state,files[i]))
      d.addEventListener('close',()=>urls.forEach(u=>URL.revokeObjectURL(u)),{once:true})
    }
  }else if(tab==='home'){
    bindStyle(state)
    const panel=bindMinimal(state.prefs,()=>{state.save();state.reapply()})
    panel.hidden=!state.prefs.minimal
    for(const key of ['minimal','daily'])$(key+'Mode').onchange=async e=>{
      state.prefs[key]=e.target.checked
      if(key==='daily')state.prefs.minimal=false
      $('minimalMode').checked=!!state.prefs.minimal
      $('dailyMode').checked=!state.prefs.minimal&&!!state.prefs.daily
      panel.hidden=!state.prefs.minimal
      await state.save()
      state.reapply()
    }
    on('layout',state.editLayout)
    for(const k in state.widgets)$(k+'Toggle').onchange=evt=>{
      const pref=state.prefs
      pref.hidden=evt.target.checked?pref.hidden.filter(v=>v!==k):[...pref.hidden,k]
      state.save();state.reapply()
    }
    $('resetLayout').onclick=()=>{state.prefs.layout={};state.prefs.hidden=[];delete state.prefs.minimalWidgets;state.prefs.daily=state.prefs.minimal=false;state.save();state.reapply();d.close()}
  }else{
    showSyncProgress(state)
    $('autoFeed').onchange=async e=>{
      const box=e.target
      try{
        await db.set({autoFeed:box.checked,homeRun:0})
        if(!$('autoFeed'))return
        $('feedAt').textContent=tr(box.checked?'每 3 分钟':'已暂停')+' · '+fmt(state.feedInfo?.at)
        if(box.checked)send('home').catch(()=>toast(tr('读取失败')))
      }catch{box.checked=!box.checked;toast(tr('保存失败，请重试'))}
    }
    $('calendarAuto').onchange=async e=>{
      const box=e.target
      try{
        await db.set({calendarAuto:box.checked})
        state.calendarAuto=box.checked
        if(box.checked)send('calendar').catch(()=>toast(tr('读取失败')))
        if($('calendarAuto')===box)settings(state,'sync')
      }catch{box.checked=!box.checked;toast(tr('保存失败，请重试'))}
    }
    for(const key of ['showEstimates','clues'])$(key).onchange=e=>{
      const box=e.target
      saveDisplay({[key]:box.checked}).catch(()=>{box.checked=!box.checked;toast(tr('保存失败，请重试'))})
    }
    on('backup',()=>{
      const text=JSON.stringify(portable(state.prefs,state.manual,state),null,2)
      download(text,'SC283-'+new Date().toISOString().slice(0,10)+'.json')
    })
    const backup=$('backupFile')
    on('restoreBackup',()=>backup.click())
    backup.onchange=async()=>{
      const file=backup.files[0]
      backup.value=''
      if(!file)return
      let input
      try{
        if(file.size>10*1024*1024)throw Error()
        input=readBackup(JSON.parse(await file.text()))
      }catch{return toast(tr('备份无效或文件超过 10 MB'))}
      if(!backup.isConnected||!d.open)return
      if(!$('restoreDisplay').checked)delete input.display
      await showImport(input.events,input,backup,()=>settings(state,'sync'))
    }
    localFiles(d,state,on)
  }
}

function localFiles(dialog,state,on){
  on('export',()=>download(JSON.stringify(calendarFile(state.manual),null,2),'SC283-calendar.json'))
  const file=$('calendarFile')
  on('importLocal',()=>file.click())
  file.onchange=async()=>{
    const chosen=file.files[0]
    file.value=''
    if(!chosen)return
    let rows
    try{
      if(chosen.size>10*1024*1024)throw Error()
      rows=readCalendarFile(JSON.parse(await chosen.text()))
    }catch{return toast(tr('备份无效或文件超过 10 MB'))}
    if(!file.isConnected||!dialog.open)return
    await showImport(rows,null,file,()=>settings(state,'sync'))
  }
}



function sidebarPanel(prefs){
  const choices=sidebar(prefs)
  const names={visible:tr('显示头像'),dots:tr('未读红点')}
  return `<section id="sideList">
    <div class="sideRow sideHead"><strong>${tr('成员动态')}</strong>${columns.map(key=>`
      <div><b>${names[key]}</b><span data-total="${key}">${choices[key].length}</span>
      <select data-preset="${key}" aria-label="${names[key]} · ${tr('批量选择')}">
      <option value="" disabled selected>${tr('批量选择')}</option>
      <option value="all">${tr('全选')}</option><option value="following">${tr('仅关注')}</option><option value="none">${tr('清空')}</option>
      </select></div>`).join('')}</div>
    ${profiles.map(p=>`<div class="sideRow">
      <div class="sideName">${portrait(p)}<div>${h(p.name)}<small>${h(p.idol)}</small></div></div>
      ${columns.map(key=>`<label class="switchLine"><input type="checkbox" role="switch" aria-label="${h(p.name)} · ${names[key]}" data-side="${key}" value="${p.id}" ${choices[key].includes(p.id)?'checked':''}></label>`).join('')}
    </div>`).join('')}</section>`
}
export function refreshSidebar(prefs){
  const list=$('sideList')
  if(!list?.closest('dialog[open]'))return
  const chosen=sidebar(prefs)
  for(const key of columns){
    const selection=chosen[key]
    list.querySelector('[data-total="'+key+'"]').textContent=selection.length
    for(const input of list.querySelectorAll('[data-side="'+key+'"]'))input.checked=selection.includes(input.value)
  }
}
function bindSidebar(state){
  const list=$('sideList')
  list.onchange=event=>{
    const input=event.target,key=input.dataset.side||input.dataset.preset
    if(!columns.includes(key))return
    const items=[...list.querySelectorAll('[data-side="'+key+'"]')]
    if(input.dataset.preset){
      for(const item of items)item.checked=input.value==='all'||input.value==='following'&&state.prefs.following.includes(item.value)
      input.selectedIndex=0
    }
    const selected=items.filter(item=>item.checked).map(item=>item.value)
    state.prefs.sidebar={...state.prefs.sidebar,[key]:selected}
    state.updateDock()
    state.save()
  }
}
