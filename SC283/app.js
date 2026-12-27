import {retireSubscriptions} from './retire.js'
import {withStreams,adjustLineup} from './streams.js'
import {calendarBase} from './announcements.js'
import {selectedWidgets} from './minimal.js'
import {sidebar,reminders} from './sidebar.js'
import {renderInto} from './markup.js'
import {api} from './platform.js'
import {reader,hasUnread} from './reader.js'
import {preferences} from './preferences.js'
import {commitBookmark} from './bookmarks.js'
import {welcome} from './producer.js'
import {particles} from './effects.js'
import {remind,historyView} from './reminders.js'
import {cancelled} from './changes.js'
import {programRows,finaleDates} from './programs.js'
import {styleHome} from './appearance.js'
import {tr,locale,lang} from './i18n.js'
import {cast,official,profiles,person} from './cast.js'
import {escape as h,pad,url,today,addDays} from './model.js'
import {$,icon,portrait,btn,send,db,toast,fmt,modal} from './ui.js'
import {setupCalendar,openCalendar,updateCalendar,editor} from './calendar.js'
import {leads} from './sources.js'
import {settings,background,stepWall,showSyncProgress,refreshSidebar} from './settings.js'

const engines={google:['Google','https://www.google.com/search?q='],baidu:[tr('百度'),'https://www.baidu.com/s?wd='],biying:[tr('必应'),'https://www.bing.com/search?q='],bilibili:[tr('哔哩哔哩'),'https://search.bilibili.com/all?keyword=']}
const defaultPins=[
  ['YouTube','https://www.youtube.com/'],['X','https://x.com/'],
  ['enza','https://shinycolors.enza.fun/'],['ASOBI','https://asobistore.jp/']
].map(([title,url])=>({title,url}))
const legacy=k=>{const v=localStorage.getItem(k);try{return JSON.parse(v)}catch{return v}}
async function startupData(){
  await retireSubscriptions(api).catch(err=>console.warn('Calendar migration',err.name))
  if(!db.getKeys)return db.get(null)
  const keys=await db.getKeys()
  return db.get(keys.filter(k=>!k.startsWith('artIndex:')&&k!=='repostIndex'&&k!=='calendarUndo'))
}
const [state,snapshot]=await Promise.all([startupData(),fetch('snapshot.json').then(r=>r.json())])
const prefs=await navigator.locks.request('sc283-prefs',async()=>{
  const stored=(await db.get('prefs')).prefs
  const original=JSON.stringify(stored)
  const prefs=stored??{
    theme:cast.find(p=>p.id===legacy('defaultMember'))?.id||'MorinoRinze',
    bookmarks:legacy('userBookmarks')?.filter?.(b=>url(b.url))||defaultPins,
    engine:Object.hasOwn(engines,legacy('defaultSearchEngine'))?legacy('defaultSearchEngine'):'google',
    hidden:Object.entries({clock:'showTimeDisplay',search:'showSearchBox',pins:'showBottomBookmarkBar'}).filter(([,v])=>legacy(v)===false).map(([k])=>k),
    petals:legacy('showSakura')===true,shade:16,fit:'cover',position:50,layout:{}
  }
  if(!prefs.rev21){
    // Migrate only unmodified preset entries. Keep manually added links and titles.
    const isDefault=b=>b.title==='闪耀色彩'&&b.url==='https://shinycolors.idolmaster.jp/'&&!b.id
    const oldSet=prefs.bookmarks.some(isDefault)&&prefs.bookmarks.some(b=>b.url==='https://asobistore.jp/')
    prefs.bookmarks=prefs.bookmarks.filter(b=>!(oldSet&&b.title==='哔哩哔哩'&&b.url==='https://www.bilibili.com/'&&!b.id))
      .map(b=>isDefault(b)?{title:'enza',url:'https://shinycolors.enza.fun/'}:b)
    prefs.rev21=true
    prefs.effects=prefs.petals?['petals']:[]
    prefs.zoom=100
  }
  // Retain the previous effect slot and any custom intensity on upgrade.
  if(prefs.effects?.includes('prism')||prefs.effectLevels?.prism!=null){
    prefs.effects=[...new Set((prefs.effects||[]).map(k=>k==='prism'?'diamondDust':k))]
    if(prefs.effectLevels?.prism!=null){
      prefs.effectLevels.diamondDust??=prefs.effectLevels.prism
      delete prefs.effectLevels.prism
    }
  }
  if(!prefs.frames){
    prefs.frames={}
    prefs.frames[prefs.custom?(typeof prefs.custom==='string'?prefs.custom:'background'):prefs.theme]={fit:prefs.fit,zoom:prefs.zoom,legacyX:prefs.position}
  }
  if(!prefs.rev216){
    prefs.following=cast.map(p=>p.id).filter(id=>!Array.isArray(state.filter)||state.filter.includes(id))
    prefs.lead=null
    prefs.alerts='follow'
    prefs.rev216=true
    prefs.introDone=!!stored||!!legacy('defaultMember')
  }
  if(original!==JSON.stringify(prefs))await db.set({prefs,prefsMigrated:true})
  return prefs
})
Object.assign(state,{prefs,manual:{},asOf:snapshot.asOf,settings:(tab)=>settings(state,tab)})
const widgets={brand:tr('企划标志'),clock:tr('时钟日期'),search:tr('搜索框'),pins:tr('书签'),upcoming:tr('近期出演'),theme:tr('壁纸切换')}
const movable={...widgets,calendarTool:tr('出演日历'),layoutTool:tr('调整布局'),prefsTool:tr('设置')}
state.widgets=widgets
preferences(state)
state.reapply=apply
state.updateDays=updateCalendar
state.history=()=>historyView(state)
state.editLayout=startLayout
let editing=false,savedLayout
for(const [key,e] of Object.entries(state))if(key.startsWith('event:'))state.manual[key.slice(6)]=e
if(!state.feeds)state.feeds={}
if(!state.zone)state.zone='jst'
const bundled=new Map(snapshot.events.map(e=>[e.id,e]))
function enrich(e){
  const original=bundled.get(e.id)
  return e.guests===undefined&&original?.guests?.length?{...e,guests:original.guests}:e
}
let builtDay,builtFrom
function materialize(from){
  builtDay=today()
  const base=withStreams(calendarBase(state.schedule,snapshot),state.liveSchedule,state.clues).map(enrich)
  const subscribed=state.importedCalendar||[]
  builtFrom=from||addDays(builtDay,-60)
  state.finales=finaleDates(base,state.schedule?.episodes,state.schedule?.finales)
  const rows=programRows([...base,...subscribed],state.schedule?.episodes,builtDay,state.manual,state.schedule?.offAir,state.finales,builtFrom)
  const adjusted=adjustLineup(rows,state.liveSchedule)
  state.omitted=new Set([...Object.keys(state.schedule?.offAir||{}),...adjusted.filter(cancelled).flatMap(e=>[e.id,...e.aliases||[]])])
  state.raw=adjusted.filter(e=>!cancelled(e))
  if(state.clues)for(const lead of leads(state.feeds)){
    if(!state.raw.some(e=>e.id==='air:'+lead.id.slice(5)||e.date===lead.date&&e.time===lead.time&&e.cast.some(id=>lead.cast.includes(id))))state.raw.push(lead)
  }
}
state.rebuildCalendar=()=>materialize(builtFrom)
state.coverMonth=from=>{if(from<builtFrom)materialize(from)}
materialize()
function tick(){
  if(builtDay!==today())materialize()
  const d=new Date()
  styleHome(state.prefs)
  $('hour').textContent=pad(d.getHours())+':'+pad(d.getMinutes())
  renderInto($('date'),new Intl.DateTimeFormat(locale,{month:'long',day:'numeric'}).format(d)+' <i></i> '+new Intl.DateTimeFormat(locale,{weekday:'long'}).format(d))
  updateCalendar()
}
function paintTheme(){
  const p=person[state.prefs.theme]||person.MorinoRinze
  renderInto($('theme'),btn('back',tr('上一张壁纸'),'left')+`<button class="themeLabel" title="${tr('打开壁纸库')}">${icon('photo',16)} ${state.prefs.custom?tr('我的壁纸'):p.idol}</button>`+btn('forward',tr('下一张壁纸'),'right'))
  $('theme').querySelector('.themeLabel').onclick=()=>state.settings('wall')
  $('theme').querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>{
    stepWall(state,b.dataset.cmd==='back'?-1:1)
  })
}
let lastPins
function apply(){
  background(state)
  queueMicrotask(()=>styleHome(state.prefs))
  paintTheme()
  const pref=state.prefs
  document.body.classList.toggle('minimal',!!pref.minimal)
  document.body.classList.toggle('daily',!pref.minimal&&!!pref.daily)
  const allowed=selectedWidgets(pref)
  for(const k of ['dock','notebook','petals'])$(k).classList.toggle('miniHidden',!!pref.minimal&&!allowed.includes(k))
  document.body.classList.toggle('miniTools',!!pref.minimal&&allowed.some(k=>k.endsWith('Tool')))
  const minimal=$('minimal')
  minimal.title=tr(pref.minimal?'退出极简模式':'极简模式')
  minimal.setAttribute('aria-label',minimal.title)
  minimal.setAttribute('aria-pressed',!!pref.minimal)
  renderInto(minimal,icon(pref.minimal?'expand':'collapse'))
  for(const k in movable){
    const el=$(k),pos=pref.layout[k]
    el.hidden=pref.minimal?!allowed.includes(k):pref.hidden.includes(k)
    el.removeAttribute('style')
    if(pos){
      const width=Math.min(Math.max(pos.w*innerWidth,minSize[k][0]),Math.max(100,innerWidth-96))
      const height=Math.min(Math.max(pos.h*innerHeight,minSize[k][1]),innerHeight-10)
      Object.assign(el.style,{left:Math.max(innerWidth>460?85:6,Math.min(innerWidth-width-5,pos.x*innerWidth))+'px',
        top:Math.max(4,Math.min(innerHeight-height-5,pos.y*innerHeight))+'px',width:width+'px',height:height+'px',transform:'none',right:'auto',bottom:'auto'})
    }
  }
  paintEngine()
  const pins=JSON.stringify(pref.bookmarks)
  if(pins!==lastPins){lastPins=pins;paintPins()}
  requestAnimationFrame(pinArrows)
}
const minSize={brand:[70,35],clock:[135,64],search:[200,34],pins:[120,68],upcoming:[210,58],theme:[160,34],calendarTool:[80,30],layoutTool:[30,30],prefsTool:[30,30]}
function startLayout(){
  if(state.prefs.minimal){state.prefs.minimal=false;state.save();apply()}
  $('modal').close();$('veil').click()
  savedLayout=structuredClone(state.prefs.layout);editing=true
  document.body.classList.add('editing')
  for(const k in movable){
    const el=$(k),cover=document.createElement('div')
    cover.className='mover'
    renderInto(cover,`<i>${movable[k]}</i><b>${icon('resize',18)}</b>`)
    cover.onpointerdown=evt=>{
      if(evt.button!==0)return
      evt.preventDefault()
      const resize=!!evt.target.closest('b')
      const rect=el.getBoundingClientRect(),W=innerWidth,H=innerHeight
      const startX=evt.clientX,startY=evt.clientY
      cover.setPointerCapture(evt.pointerId)
      el.classList.add('drag')
      cover.onpointermove=move=>{
        let {x,y,width:w,height:h}=rect
        const dx=move.clientX-startX,dy=move.clientY-startY
        if(resize){
          w=Math.min(W-x-5,Math.max(minSize[k][0],w+dx))
          h=Math.min(H-y-5,Math.max(minSize[k][1],h+dy))
        }else{
          x=Math.max(W>460?85:5,Math.min(W-w-5,x+dx))
          y=Math.max(5,Math.min(H-h-5,y+dy))
        }
        Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',right:'auto',bottom:'auto',transform:'none'})
        state.prefs.layout[k]={x:x/W,y:y/H,w:w/W,h:h/H}
      }
      cover.onlostpointercapture=()=>{cover.onpointermove=null;el.classList.remove('drag')}
    }
    el.append(cover)
  }
  $('editing').hidden=false
  renderInto($('editing'),`<span>${tr('拖动组件移动 · 右下角缩放')}</span>${btn('reset',tr('恢复默认布局'),'','soft',tr('重置'))}${btn('cancel',tr('取消'),'','soft',tr('取消'))}${btn('save',tr('完成编辑'),'check','primary',tr('完成'))}`)
}
function endLayout(action){
  document.querySelectorAll('.mover').forEach(m=>m.remove())
  if(action==='cancel')state.prefs.layout=savedLayout
  if(action==='reset')state.prefs.layout={}
  editing=false;document.body.classList.remove('editing');$('editing').hidden=true
  state.redraw();tick()
  if(action==='reset'){const before=savedLayout;startLayout();savedLayout=before}
  if(action==='save')state.save().then(ok=>{if(ok)toast(tr('已保存布局'))})
}
$('editing').onclick=e=>{const key=e.target.closest('button')?.dataset.cmd;if(key)endLayout(key)}
window.onresize=()=>{if(!editing)apply()}
function paintEngine(){
  const id=Object.hasOwn(engines,state.prefs.engine)?state.prefs.engine:'google'
  if(api.search?.search){
    $('engine').hidden=true
    $('term').placeholder=tr('使用 %s 搜索').replace('%s','Firefox')
    renderInto($('go'),icon('search',21))
    return
  }
  renderInto($('engine'),`<img src="icons/${id}.png" alt="${engines[id][0]}">${icon('down',13)}`)
  $('term').placeholder=tr('使用 %s 搜索').replace('%s',engines[id][0])
  renderInto($('go'),icon('search',21))
  renderInto($('engines'),Object.entries(engines).map(([k,[name]])=>`<button data-key="${k}"><img src="icons/${k}.png">${name}${id===k?icon('check',14):''}</button>`).join(''))
}
function chooseEngine(key){
  state.prefs.engine=key;state.save();paintEngine();$('term').focus()
}
$('engine').onclick=()=>$('engines').hidden=!$('engines').hidden
$('engines').onclick=e=>{const k=e.target.closest('button')?.dataset.key;if(k)chooseEngine(k)}
document.addEventListener('click',e=>{if(!e.target.closest('#engine'))$('engines').hidden=true})
$('query').onsubmit=async e=>{
  e.preventDefault();const text=$('term').value.trim()
  if(!text)return
  if(url(text))return api.tabs.create({url:url(text)})
  if(api.search?.search){
    try{return await api.search.search({query:text})}
    catch{return toast(tr('搜索失败'))}
  }
  api.tabs.create({url:(engines[state.prefs.engine]||engines.google)[1]+encodeURIComponent(text)})
}
function favicon(b){
  if(b.customIcon)return '<img alt="" src="'+h(b.customIcon)+'">'

  const domain=new URL(b.url).hostname
  if(/^(?:.*\.)?bilibili\.com$/.test(domain))return '<img src="icons/bilibili.png">'
  if(/^(?:.*\.)?youtube\.com$/.test(domain))return '<i class="yt"></i>'
  if(domain==='x.com')return icon('x',24)
  if(domain==='shinycolors.enza.fun'||domain==='shinycolors.idolmaster.jp')return '<img src="shinymasu/シャニマス-logo.png">'
  if(domain==='asobistore.jp')return '<i class="asobi">A</i>'
  return '<em class="autoIcon">'+h(Array.from(b.title||domain)[0].toUpperCase())+'</em>'
}
const browserIcon=site=>api.runtime.getURL('_favicon/')+'?size=64&pageUrl='+encodeURIComponent(site)
async function iconBytes(site){
  const r=await fetch(browserIcon(site),{signal:AbortSignal.timeout(1500)})
  if(!r.ok)throw Error()
  return new Uint8Array(await r.arrayBuffer())
}
let generic
async function resolveIcon(el,site){
  if(!api.runtime.getManifest().permissions.includes('favicon'))return
  const img=new Image()
  img.alt='';img.referrerPolicy='no-referrer'
  // Chromium may return its generic globe even for an unknown site.
  try{
    const [bytes,blank]=await Promise.all([iconBytes(site),generic??=iconBytes('https://sc283.invalid/').catch(()=>[])])
    if(bytes.length&&(bytes.length!==blank.length||bytes.some((v,i)=>v!==blank[i]))){
      img.src=browserIcon(site)
      await img.decode()
      el.replaceWith(img);return
    }
  }catch{}

}
function loadIcons(root,site){
  for(const el of root.querySelectorAll('.autoIcon'))resolveIcon(el,site||el.closest('a').href)

}
function paintPins(){
  const pins=state.prefs.bookmarks
  renderInto($('links'),pins.map((b,i)=>`<a class="pin" target="_blank" rel="noopener noreferrer" data-pin="${i}" href="${h(url(b.url))}" title="${h(b.title)} · ${tr('右键编辑')}"><span>${favicon(b)}</span><b>${h(b.title)}</b></a>`).join('')+
    `<button class="pin" title="${tr('新增书签')}" id="addPin"><span>${icon('plus',22)}</span><b>${tr('添加')}</b></button>`)
  loadIcons($('links'))
  $('addPin').onclick=()=>pinForm();requestAnimationFrame(pinArrows)
}
$('links').oncontextmenu=e=>{const a=e.target.closest('[data-pin]');if(a){e.preventDefault();pinForm(+a.dataset.pin)}}
function pinForm(i){
  const pins=state.prefs.bookmarks,p=pins[i]
  modal(p?tr('编辑书签'):tr('新增书签'),`<form id="pinForm"><div class="reading">
    <label>${tr('名称')}<input name="pinTitle" maxlength="45" value="${h(p?.title)}" placeholder="${tr('留空时使用域名')}" autofocus></label>
    <label>${tr('网址')}<input name="url" value="${h(p?.url)}" placeholder="https://…" required></label>
    <div class="pinIcons"><span id="pinPreview"></span><input hidden type="file" id="pinFile" accept="image/*">
      <button type="button" class="soft" id="pinUpload">${tr('更换图标')}</button>
      <button type="button" class="soft" id="pinAuto">${tr('自动识别')}</button></div>
    <label>${tr('排列位置')}<input type="number" min="1" max="${pins.length+(p?0:1)}" name="order" value="${(i??pins.length)+1}"></label></div>
    <footer>${p?btn('delete',tr('删除'),'trash','danger',tr('删除')):''}<span class="spacer"></span><button class="primary">${tr('保存书签')}</button></footer></form>`)
  const form=$('pinForm'),preview=$('pinPreview'),file=$('pinFile')
  const address=raw=>url(/^[a-z]+:/i.test(raw)?raw:'https://'+raw)
  let customIcon=p?.customIcon
  function refresh(){
    const site=address(form.elements.url.value.trim())
    renderInto(preview,site||customIcon?favicon({url:site,customIcon}):icon('link'))
    if(site)loadIcons(preview,site)
  }
  refresh()
  form.elements.url.onchange=refresh
  $('pinAuto').onclick=()=>{customIcon=undefined;refresh()}
  $('pinUpload').onclick=()=>file.click()
  file.onchange=async()=>{
    const src=file.files[0]
    if(!src)return
    const u=URL.createObjectURL(src),img=new Image()
    form.inert=true
    try{
      img.src=u;await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=96
      const scale=96/Math.max(img.naturalWidth,img.naturalHeight)
      const w=img.naturalWidth*scale,y=img.naturalHeight*scale
      canvas.getContext('2d').drawImage(img,(96-w)/2,(96-y)/2,w,y)
      customIcon=canvas.toDataURL()
      if(form.isConnected)refresh()
    }catch{toast(tr('无法读取图标'))}
    finally{URL.revokeObjectURL(u);form.inert=false;file.value=''}
  }
  const done=async(item,position)=>{
    if(form.inert)return
    form.inert=true
    try{
      await navigator.locks.request('sc283-prefs',()=>commitBookmark(db,pins,{index:i,item,position}))
      if(form.isConnected)$('modal').close()
    }catch(err){
      form.inert=false
      toast(tr(err.message==='stale'?'书签已在其他标签页更改，请重新打开':'书签保存失败'))
    }
  }
  if(p)form.querySelector('[data-cmd=delete]').onclick=()=>done()
  $('pinForm').onsubmit=e=>{
    e.preventDefault()
    const f=Object.fromEntries(new FormData(e.target)),raw=f.url.trim()
    const site=address(raw)
    if(!site)return toast(tr('请输入有效的 HTTP 或 HTTPS 网址'))
    done({...(customIcon?{customIcon}:{}),url:site,title:f.pinTitle.trim()||new URL(site).hostname},f.order?+f.order-1:undefined)
  }
}
function pinArrows(){
  const el=$('links')
  $('pinsPrev').disabled=el.scrollLeft<1
  $('pinsNext').disabled=el.scrollLeft+el.clientWidth>=el.scrollWidth-1
}
for(const [id,dir,name] of [['pinsPrev',-1,tr('上一组书签')],['pinsNext',1,tr('下一组书签')]]){
  const b=$(id)
  renderInto(b,icon(dir<0?'left':'right',16))
  b.title=name+' · '+(tr('也可滚轮翻动'))
  b.setAttribute('aria-label',name)
  b.onclick=()=>$('links').scrollBy({left:dir*$('links').clientWidth*.85,behavior:'smooth'})
}
$('links').onscroll=pinArrows
new ResizeObserver(pinArrows).observe($('links'))
$('links').addEventListener('wheel',e=>{
  if(e.ctrlKey||!e.deltaY)return
  e.preventDefault();$('links').scrollLeft+=e.deltaY*(e.deltaMode?30:1)
},{passive:false})
const feedReader=reader(state,dots)
function timeline(p){
  if(editing)return
  if(!$('timeline').hidden&&feedReader.selected===p.id)return $('veil').click()
  feedReader.open(p)
}
let dockKey='',observer
const combined={id:'combined',name:tr('关注动态')}
function makeDock(){
  const {following,lead}=state.prefs
  const {visible}=sidebar(state.prefs)
  const key=JSON.stringify([following,lead,visible])
  if(key===dockKey)return dots()
  dockKey=key
  renderInto($('company'),'')
  renderInto($('portraits'),'')
  const priority=p=>p===official?0:p.id===lead?1:following.includes(p.id)?2:3
  for(const p of profiles.filter(p=>visible.includes(p.id)).sort((a,b)=>priority(a)-priority(b))){
    const b=document.createElement('button')
    b.className='avatar';b.dataset.profile=p.id
    b.classList.toggle('favorite',p.id===lead)
    b.title=(p.id===lead?'★ ':'')+p.name+' · '+p.idol+'　@'+p.handle
    b.setAttribute('aria-label',b.title)
    renderInto(b,portrait(p)+'<i></i>')
    b.onclick=()=>timeline(p)
    $(p===official?'company':'portraits').append(b)
  }
  renderInto($('scrollMore'),icon('down',15))
  const rail=$('portraits'),arrow=$('scrollMore')
  rail.hidden=!rail.childElementCount
  arrow.hidden=true
  const atEnd=()=>rail.scrollTop+rail.clientHeight>=rail.scrollHeight-2
  arrow.onclick=()=>rail.scrollTo({top:atEnd()?0:rail.scrollHeight,behavior:'smooth'})
  rail.onscroll=()=>{
    arrow.classList.toggle('reverse',atEnd())
    arrow.title=atEnd()?tr('回到顶部'):tr('直达底部')
    arrow.hidden=!rail.clientHeight||rail.scrollHeight<=rail.clientHeight
  }
  const mix=document.createElement('button')
  mix.id='mix'
  mix.title=combined.name
  mix.setAttribute('aria-label',mix.title)
  renderInto(mix,icon('list',20))
  mix.onclick=()=>timeline(combined)
  $('company').append(mix)
  observer?.disconnect()
  observer=new ResizeObserver(()=>requestAnimationFrame(rail.onscroll))
  observer.observe(rail)
  rail.scrollTop=0
  dots()
}
function dots(){
  const enabled=reminders(state.prefs)
  document.querySelectorAll('#dock .avatar').forEach(b=>{
    const id=b.dataset.profile
    b.classList.toggle('current',feedReader.selected===id)
    const unread=enabled.has(id)&&hasUnread(state,id)
    b.classList.toggle('unread',unread)
    b.setAttribute('aria-label',b.title+(unread?' · '+tr('未读'):''))
  })
  const mix=$('mix')
  if(mix){
    const n=state.prefs.following.filter(id=>enabled.has(id)&&hasUnread(state,id)).length
    mix.dataset.unread=n||''
    mix.title=combined.name+(n?' · '+tr('未读')+' '+n:'')
    mix.setAttribute('aria-label',mix.title)
  }
}
$('veil').onclick=()=>{
  $('calendar').hidden=$('timeline').hidden=$('veil').hidden=true
  feedReader.close()
}
renderInto($('tools'),btn('calendar',tr('出演日历'),'calendar','tool calendarBtn',tr('出演日历'))+btn('layout',tr('调整布局'),'layout','tool')+btn('prefs',tr('设置'),'settings','tool'))
for(const button of [...$('tools').children]){
  const host=document.createElement('div')
  host.id=button.dataset.cmd+'Tool'
  host.className='widget toolHost'
  button.replaceWith(host);host.append(button)
}
$('minimal').onclick=async()=>{
  if(editing)return
  state.prefs.minimal=!state.prefs.minimal
  apply()
  await state.save()
}
$('tools').onclick=e=>{
  if(editing)return
  const k=e.target.closest('button')?.dataset.cmd
  if(k==='calendar')openCalendar()
  if(k==='layout')startLayout()
  if(k==='prefs')state.settings('wall')
}
document.addEventListener('keydown',e=>{
  if($('modal').open||$('monthPicker'))return
  if(e.key==='Escape'){
    if(editing)endLayout('cancel')
    else {$('veil').click();$('engines').hidden=true}
  }
})
$('modal').addEventListener('close',()=>{if($('modal').contains($('toast')))document.body.append($('toast'))})
state.updateDock=()=>{makeDock();refreshSidebar(state.prefs)}
state.redraw=()=>{
  apply();state.updateDock();updateCalendar();remind(state)
  if(feedReader.selected==='combined')feedReader.paint()
}
api.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local')return
  let cal=false,feed=false
  for(const [k,{newValue:v,oldValue}] of Object.entries(changes)){
    if(k==='prefs'&&v){state.receive(v);if(editing)continue}
    if(k.startsWith('artIndex:')||k==='repostIndex'||k==='calendarUndo')continue
    if(k==='prefs'&&v&&oldValue){
      const {sidebar:side,...other}=v
      const {sidebar:oldSide,...oldOther}=oldValue
      if(JSON.stringify(side)!==JSON.stringify(oldSide)&&JSON.stringify(other)===JSON.stringify(oldOther)){
        state.updateDock()
        continue
      }
      const {effects,effectLevels,cardEffects,...rest}=v
      const {effects:oldEffects,effectLevels:oldLevels,cardEffects:oldCards,...prev}=oldValue
      if(JSON.stringify(rest)===JSON.stringify(prev)){
        particles(state.prefs)
        continue
      }
    }
    if(k!=='prefs')state[k]=v
    if(k==='calendarProgress'){
      const label=document.getElementById('calendarProgress')
      if(label&&v)label.textContent=tr('全员复查')+' · '+(v.accounts+v.names)+' / 57'
    }
    if(k.startsWith('event:')){
      if(v===undefined)delete state.manual[k.slice(6)]
      else state.manual[k.slice(6)]=v
      cal=true
    }
    if(['schedule','liveSchedule','filter','primary','clues','zone','importedCalendar','calendarAuto','calendarAudit','calendarView','dismissedEvents','showEstimates'].includes(k))cal=true
    if(['feeds','feedInfo'].includes(k))feed=true
    if(['autoFeed','feedInfo'].includes(k))showSyncProgress(state)
    if((k==='showEstimates'||k==='clues')&&$(k))$(k).checked=k==='showEstimates'?v!==false:!!v
    if(['feedInfo','autoFeed'].includes(k))feedReader.status()
    if(k.startsWith('seen:')){
      feedReader.updateRead()
      if(v?.through&&v.through!==oldValue?.through)feedReader.marked(k.slice(5))
    }
    if(k==='timeline:'+feedReader.selected)feedReader.paint()
    if(k==='prefs'&&v)state.redraw()
  }
  if(cal||Object.keys(changes).some(k=>k==='prefs'||k.startsWith('notice:')))remind(state)
  if(feed){
    dots()
    const changed=changes.feeds
    if(changed)feedReader.changed(changed)
  }
  if(cal||changes.feeds&&state.clues){materialize();updateCalendar();state.recheckCalendar?.()}
})
document.title='283プロデューサー手帳 · '+tr('新标签页')
document.documentElement.lang=locale
for(const [id,attr,key] of [['term','aria-label',tr('搜索')],['engine','title',tr('切换搜索引擎')],['go','title',tr('搜索')],['pins','aria-label',tr('书签')],['dock','aria-label',tr('成员动态')]])$(id).setAttribute(attr,tr(key))
document.addEventListener('visibilitychange',()=>{
  document.body.classList.toggle('paused',document.hidden)
  if(!document.hidden&&!editing){
    tick()

    syncHome()
  }
})
matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change',()=>background(state))
apply();setupCalendar(state);makeDock();tick();remind(state)
let lastMinute=Math.floor(Date.now()/60000)
setInterval(()=>{
  if(!editing&&!document.hidden&&Math.floor(Date.now()/60000)!==lastMinute){
    lastMinute=Math.floor(Date.now()/60000)
    tick()
  }
},1000)

function syncHome(){
  if(document.hidden||state.autoFeed===false)return
  send('home').catch(()=>{})
}
syncHome()
setInterval(syncHome,180000)
send('check').catch(()=>{})
if(location.hash==='#calendar')openCalendar()
if(sessionStorage.intro||(!state.prefs.introDone&&!location.hash&&!sessionStorage.reopen))welcome(state)
else if(location.hash==='#settings'||sessionStorage.reopen){
  const tab=sessionStorage.reopen||'wall'
  sessionStorage.removeItem('reopen')
  state.settings(tab)
}
