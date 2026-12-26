import {remind,historyView} from './reminders.js'
import {cancelled} from './changes.js'
import {programRows} from './programs.js'
import {styleHome} from './appearance.js'
import {tr,locale,lang} from './i18n.js'
import {cast,official,profiles,person} from './cast.js'
import {escape as h,pad,url,isUnread,today} from './model.js'
import {$,icon,portrait,btn,send,db,toast,fmt,modal} from './ui.js'
import {setupCalendar,openCalendar,updateCalendar,editor} from './calendar.js'
import {leads} from './sources.js'
import {settings,background,stepWall} from './settings.js'

const engines={google:['Google','https://www.google.com/search?q='],baidu:[tr('百度'),'https://www.baidu.com/s?wd='],biying:[tr('必应'),'https://www.bing.com/search?q='],bilibili:[tr('哔哩哔哩'),'https://search.bilibili.com/all?keyword=']}
const defaultPins=[
  ['YouTube','https://www.youtube.com/'],['X','https://x.com/'],
  ['enza','https://shinycolors.enza.fun/'],['ASOBI','https://asobistore.jp/']
].map(([title,url])=>({title,url}))
const legacy=k=>{const v=localStorage.getItem(k);try{return JSON.parse(v)}catch{return v}}
const [state,snapshot]=await Promise.all([db.get(null),fetch('snapshot.json').then(r=>r.json())])
const prefs=state.prefs??{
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
  await db.set({prefs,prefsMigrated:true})
}
if(!prefs.frames){
  prefs.frames={}
  prefs.frames[prefs.custom?(typeof prefs.custom==='string'?prefs.custom:'background'):prefs.theme]={fit:prefs.fit,zoom:prefs.zoom,legacyX:prefs.position}
  await db.set({prefs})
}
Object.assign(state,{prefs,manual:{},asOf:snapshot.asOf,settings:(tab)=>settings(state,tab)})
const widgets={brand:tr('企划标志'),clock:tr('时钟日期'),search:tr('搜索框'),pins:tr('书签'),upcoming:tr('近期出演'),theme:tr('壁纸切换')}
const movable={...widgets,calendarTool:tr('出演日历'),layoutTool:tr('调整布局'),prefsTool:tr('设置')}
state.widgets=widgets
state.save=()=>db.set({prefs:state.prefs})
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
function materialize(){
  state.raw=programRows([...(state.schedule?.events||snapshot.events).map(enrich),...(state.curated||[]),...(state.subscription?.remote===state.remote?state.subscription?.events||[]:[]),
    ...(state.clues?leads(state.feeds):[])],state.schedule?.episodes,today(),state.manual,state.schedule?.offAir).filter(e=>!cancelled(e))
}
materialize()
function tick(){
  const d=new Date()
  styleHome(state.prefs)
  $('hour').textContent=pad(d.getHours())+':'+pad(d.getMinutes())
  $('date').innerHTML=new Intl.DateTimeFormat(locale,{month:'long',day:'numeric'}).format(d)+' <i></i> '+new Intl.DateTimeFormat(locale,{weekday:'long'}).format(d)
  updateCalendar()
}
function paintTheme(){
  const p=person[state.prefs.theme]||person.MorinoRinze
  $('theme').innerHTML=btn('back',tr('上一张壁纸'),'left')+`<button class="themeLabel" title="${tr('打开壁纸库')}">${icon('photo',16)} ${state.prefs.custom?tr('我的壁纸'):p.idol}</button>`+btn('forward',tr('下一张壁纸'),'right')
  $('theme').querySelector('.themeLabel').onclick=()=>state.settings('wall')
  $('theme').querySelectorAll('[data-cmd]').forEach(b=>b.onclick=()=>{
    stepWall(state,b.dataset.cmd==='back'?-1:1)
  })
}
function apply(){
  background(state)
  queueMicrotask(()=>styleHome(state.prefs))
  paintTheme()
  const pref=state.prefs
  for(const k in movable){
    const el=$(k),pos=pref.layout[k]
    el.hidden=pref.hidden.includes(k)
    el.removeAttribute('style')
    if(pos){
      const width=Math.min(Math.max(pos.w*innerWidth,minSize[k][0]),Math.max(100,innerWidth-96))
      const height=Math.min(Math.max(pos.h*innerHeight,minSize[k][1]),innerHeight-10)
      Object.assign(el.style,{left:Math.max(innerWidth>460?85:6,Math.min(innerWidth-width-5,pos.x*innerWidth))+'px',
        top:Math.max(4,Math.min(innerHeight-height-5,pos.y*innerHeight))+'px',width:width+'px',height:height+'px',transform:'none',right:'auto',bottom:'auto'})
    }
  }
  paintEngine();paintPins();requestAnimationFrame(pinArrows)
}
const minSize={brand:[70,35],clock:[135,64],search:[200,34],pins:[120,68],upcoming:[210,58],theme:[160,34],calendarTool:[80,30],layoutTool:[30,30],prefsTool:[30,30]}
function startLayout(){
  $('modal').close();$('veil').click()
  savedLayout=structuredClone(state.prefs.layout);editing=true
  document.body.classList.add('editing')
  for(const k in movable){
    const el=$(k),cover=document.createElement('div')
    cover.className='mover'
    cover.innerHTML=`<i>${movable[k]}</i><b>${icon('resize',18)}</b>`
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
  $('editing').innerHTML=`<span>${tr('拖动组件移动 · 右下角缩放')}</span>${btn('reset',tr('恢复默认布局'),'','soft',tr('重置'))}${btn('cancel',tr('取消'),'','soft',tr('取消'))}${btn('save',tr('完成编辑'),'check','primary',tr('完成'))}`
}
function endLayout(action){
  document.querySelectorAll('.mover').forEach(m=>m.remove())
  if(action==='cancel')state.prefs.layout=savedLayout
  if(action==='reset')state.prefs.layout={}
  editing=false;document.body.classList.remove('editing');$('editing').hidden=true
  apply();tick()
  if(action==='reset'){const before=savedLayout;startLayout();savedLayout=before}
  if(action==='save'){state.save();toast(tr('已保存布局'))}
}
$('editing').onclick=e=>{const key=e.target.closest('button')?.dataset.cmd;if(key)endLayout(key)}
window.onresize=()=>{if(!editing)apply()}
function paintEngine(){
  const id=state.prefs.engine
  $('engine').innerHTML=`<img src="icons/${id}.png" alt="${engines[id][0]}">${icon('down',13)}`
  $('term').placeholder=tr('使用 %s 搜索').replace('%s',engines[id][0])
  $('go').innerHTML=icon('search',21)
  $('engines').innerHTML=Object.entries(engines).map(([k,[name]])=>`<button data-key="${k}"><img src="icons/${k}.png">${name}${id===k?icon('check',14):''}</button>`).join('')
}
function chooseEngine(key){
  state.prefs.engine=key;state.save();paintEngine();$('term').focus()
}
$('engine').onclick=()=>$('engines').hidden=!$('engines').hidden
$('engines').onclick=e=>{const k=e.target.closest('button')?.dataset.key;if(k)chooseEngine(k)}
document.addEventListener('click',e=>{if(!e.target.closest('#engine'))$('engines').hidden=true})
$('term').onkeydown=e=>{
  if(e.key==='Tab'&&!e.shiftKey){
    e.preventDefault();const keys=Object.keys(engines)
    chooseEngine(keys[(keys.indexOf(state.prefs.engine)+1)%keys.length])
  }
}
$('query').onsubmit=e=>{
  e.preventDefault();const text=$('term').value.trim()
  if(text)chrome.tabs.create({url:url(text)||engines[state.prefs.engine][1]+encodeURIComponent(text)})
}
function favicon(b){
  const domain=new URL(b.url).hostname
  if(domain.endsWith('bilibili.com'))return '<img src="icons/bilibili.png">'
  if(domain.endsWith('youtube.com'))return '<i class="yt"></i>'
  if(domain==='x.com')return icon('x',24)
  if(domain==='shinycolors.enza.fun'||domain==='shinycolors.idolmaster.jp')return '<img src="shinymasu/シャニマス-logo.png">'
  if(domain==='asobistore.jp')return '<i class="asobi">A</i>'
  return h((b.title||domain).slice(0,1).toUpperCase())
}
function paintPins(){
  const pins=state.prefs.bookmarks
  $('links').innerHTML=pins.map((b,i)=>`<a class="pin" target="_blank" rel="noopener noreferrer" data-pin="${i}" href="${h(url(b.url))}" title="${h(b.title)} · ${tr('右键编辑')}"><span>${favicon(b)}</span><b>${h(b.title)}</b></a>`).join('')+
    `<button class="pin" title="${tr('新增书签')}" id="addPin"><span>${icon('plus',22)}</span><b>${tr('添加')}</b></button>`
  $('addPin').onclick=()=>pinForm();requestAnimationFrame(pinArrows)
}
$('links').oncontextmenu=e=>{const a=e.target.closest('[data-pin]');if(a){e.preventDefault();pinForm(+a.dataset.pin)}}
function pinForm(i){
  const pins=state.prefs.bookmarks,p=pins[i]
  modal(p?tr('编辑书签'):tr('新增书签'),`<form id="pinForm"><div class="reading">
    <label>${tr('名称')}<input name="name" maxlength="45" value="${h(p?.title)}" placeholder="${tr('留空时使用域名')}" autofocus></label>
    <label>${tr('网址')}<input name="url" value="${h(p?.url)}" placeholder="https://…" required></label>
    <label>${tr('排列位置')}<input type="number" min="1" max="${pins.length+(p?0:1)}" name="order" value="${(i??pins.length)+1}"></label></div>
    <footer>${p?btn('delete',tr('删除'),'trash','danger',tr('删除')):''}<span class="spacer"></span><button class="primary">${tr('保存书签')}</button></footer></form>`)
  const done=()=>{state.save();paintPins();$('modal').close()}
  if(p)$('pinForm').querySelector('[data-cmd=delete]').onclick=()=>{pins.splice(i,1);done()}
  $('pinForm').onsubmit=e=>{
    e.preventDefault()
    const f=Object.fromEntries(new FormData(e.target)),raw=f.url.trim()
    const site=url(/^[a-z]+:/i.test(raw)?raw:'https://'+raw)
    if(!site)return toast(tr('请输入有效的 HTTP 或 HTTPS 网址'))
    if(p)pins.splice(i,1)
    pins.splice(+f.order-1,0,{url:site,title:f.name.trim()||new URL(site).hostname});done()
  }
}
function pinArrows(){
  const el=$('links')
  $('pinsPrev').disabled=el.scrollLeft<1
  $('pinsNext').disabled=el.scrollLeft+el.clientWidth>=el.scrollWidth-1
}
for(const [id,dir,name] of [['pinsPrev',-1,tr('上一组书签')],['pinsNext',1,tr('下一组书签')]]){
  const b=$(id)
  b.innerHTML=icon(dir<0?'left':'right',16)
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
// Social rail. A red dot is acknowledged only by selecting that specific profile.
let selected=null
const pending=new Set(),attempts=new Map()
async function refreshPosts(p){
  if(pending.has(p.id))return
  pending.add(p.id);attempts.set(p.id,Date.now())
  if(selected===p.id)timeline(p,true)
  try{
    if(p===official||state.useLegacy===true)await send('feed')
    if(p!==official&&(!state.useLegacy||!(await db.get('feedInfo')).feedInfo?.ok?.includes(p.id)))await send('member',p.id)
    if(selected===p.id){const posts=(await db.get('feeds')).feeds?.[p.id];if(posts?.length)await db.set({['seen:'+p.id]:posts[0].id})}
  }catch{toast(tr('暂时无法连接，已保留本地内容'))}
  finally{pending.delete(p.id);if(selected===p.id&&!$('timeline').hidden)timeline(p,true)}
}
function makeDock(){
  for(const p of profiles){
    const b=document.createElement('button')
    b.className='avatar';b.dataset.profile=p.id
    b.title=p.name+' · '+p.idol+'　@'+p.handle
    b.setAttribute('aria-label',b.title)
    b.innerHTML=portrait(p)+'<i></i>'
    b.onclick=()=>timeline(p)
    $(p===official?'company':'portraits').append(b)
  }
  $('scrollMore').innerHTML=icon('down',15)
  const rail=$('portraits'),arrow=$('scrollMore')
  const atEnd=()=>rail.scrollTop+rail.clientHeight>=rail.scrollHeight-2
  arrow.onclick=()=>rail.scrollTo({top:atEnd()?0:rail.scrollHeight,behavior:'smooth'})
  rail.onscroll=()=>{
    arrow.classList.toggle('reverse',atEnd())
    arrow.title=atEnd()?tr('回到顶部'):tr('直达底部')
    arrow.hidden=rail.scrollHeight<=rail.clientHeight
  }
  new ResizeObserver(rail.onscroll).observe(rail)
  dots()
}
function dots(){
  document.querySelectorAll('.avatar').forEach(b=>{
    const id=b.dataset.profile
    b.classList.toggle('current',selected===id)
    b.classList.toggle('unread',isUnread(state.feeds[id]?.[0],state['seen:'+id]))
  })
}
function timeline(p,refresh=false){
  if(editing)return
  const tl=$('timeline')
  const old=refresh?tl.querySelector('.posts')?.scrollTop||0:0
  $('calendar').hidden=true
  $('veil').hidden=tl.hidden=false;selected=p.id
  const posts=(state.feeds[p.id]||[]).map(t=>({...t,author:t.author||p.handle})),info=state.feedInfo
  if(posts.length&&!refresh){
    const key='seen:'+p.id;state[key]=posts[0].id;db.set({[key]:posts[0].id})
  }
  dots()
  const page='https://x.com/'+p.handle
  const refreshing=pending.has(p.id)
  if(!refresh&&p!==official&&!refreshing&&Date.now()-Math.max(attempts.get(p.id)||0,info?.times?.[p.id]||0)>60000){
    void refreshPosts(p);return
  }
  const recent=info?.ok.includes(p.id)
  const status=info?.times[p.id]?tr('上次获取')+' '+fmt(info.times[p.id]):tr('未取得数据')
  tl.innerHTML=`<header><a class="openProfile" title="${tr('在新标签页打开 X 主页')}" href="${page}" target="_blank" rel="noopener noreferrer">${portrait(p)}${icon('link',12)}</a><div><h2>${p.name}</h2><a href="${page}" target="_blank" rel="noreferrer">@${p.handle}</a></div><span class="spacer"></span>
      ${btn('refresh',tr('刷新动态'),'refresh',refreshing?'icon spin':'icon')}${btn('hide',tr('关闭'),'close')}</header>
    <div class="row profileLine"><span>${p.idol}${p.unit?' · '+p.unit:''}</span>
    </div>
    <div class="subline">${refreshing||!info?tr('正在获取…'):(recent?'':tr('本次未取得 ·')+' ')+status}</div>
    <div class="posts">${posts.map((t,i)=>`<article class="post">
      <div class="row"><b>@${h(t.author)}</b><span class="spacer"></span><time>${fmt(t.time)}</time></div>
      <p>${h(t.text)}</p>
      <div class="media">${t.media.map(src=>`<a href="${h(src)}" target="_blank" rel="noreferrer"><img src="${h(src)}" loading="lazy" referrerpolicy="no-referrer" alt="${tr('推文配图')}"></a>`).join('')}</div>
      <div class="row"><button class="text" data-draft="${i}">${icon('calendar',14)} ${tr('加入日历')}</button><span class="spacer"></span>
      <a class="text" href="https://x.com/${h(t.author)}/status/${t.id}" target="_blank" rel="noreferrer">${tr('查看原帖')} ${icon('link',14)}</a></div></article>`).join('')||
    `<div class="empty">${icon('x',32)}<p>${info&&!refreshing?tr('暂时没有可用动态'):tr('正在获取公开动态…')}</p>${info&&!refreshing?'<a class="text" target="_blank" rel="noreferrer" href="'+page+'">'+tr('在新标签页打开 X 主页')+'</a>':''}</div>`}</div>`
  tl.querySelector('.posts').scrollTop=old
  tl.onclick=async e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.draft){
      const t=posts[b.dataset.draft]
      editor(null,{date:today(),title:t.text.slice(0,56),note:t.text.slice(0,1800),link:page+'/status/'+t.id,cast:p===official?[]:[p.id]});return
    }
    switch(b.dataset.cmd){
      case 'hide':return $('veil').click()
      case 'refresh':
        return refreshPosts(p)
    }
  }
}
$('veil').onclick=()=>{
  $('calendar').hidden=$('timeline').hidden=$('veil').hidden=true
  selected=null;dots()
}
$('tools').innerHTML=btn('calendar',tr('出演日历'),'calendar','tool calendarBtn',tr('出演日历'))+btn('layout',tr('调整布局'),'layout','tool')+btn('prefs',tr('设置'),'settings','tool')
for(const button of [...$('tools').children]){
  const host=document.createElement('div')
  host.id=button.dataset.cmd+'Tool'
  host.className='widget toolHost'
  button.replaceWith(host);host.append(button)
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
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='local')return
  let cal=false,feed=false
  for(const [k,{newValue:v}] of Object.entries(changes)){
    if(k==='prefs'&&editing)continue
    state[k]=v
    if(k.startsWith('event:')){
      if(v===undefined)delete state.manual[k.slice(6)]
      else state.manual[k.slice(6)]=v
      cal=true
    }
    if(['schedule','filter','primary','clues','zone','subscription','remote','curated'].includes(k))cal=true
    if(['feeds','feedInfo'].includes(k))feed=true
    if(k.startsWith('seen:'))dots()
    if(k==='prefs'&&v){apply();if(!document.getElementById('calendar').hidden)updateCalendar()}
  }
  if(cal||Object.keys(changes).some(k=>k==='prefs'||k.startsWith('notice:')))remind(state)
  if(feed){dots();if(selected&&!$('timeline').hidden)timeline(person[selected],true)}
  if(cal||feed&&state.clues){materialize();updateCalendar()}
})
document.title='283プロデューサー手帳 · '+tr('新标签页')
document.documentElement.lang=locale
for(const [id,attr,key] of [['term','aria-label',tr('搜索')],['engine','title',tr('切换搜索引擎')],['go','title',tr('搜索')],['pins','aria-label',tr('书签')],['dock','aria-label',tr('成员动态')]])$(id).setAttribute(attr,tr(key))
apply();setupCalendar(state);makeDock();tick();remind(state)
let lastMinute=new Date().getMinutes()
setInterval(()=>{
  if(!editing&&new Date().getMinutes()!==lastMinute){
    lastMinute=new Date().getMinutes()
    tick()
  }
},1000)
if(!state.prefsMigrated)db.set({prefs:state.prefs,prefsMigrated:true})
send('check').catch(()=>{})
if(location.hash==='#calendar')openCalendar()
if(location.hash==='#settings'||sessionStorage.reopen){
  const tab=sessionStorage.reopen||'wall'
  sessionStorage.removeItem('reopen')
  state.settings(tab)
}
