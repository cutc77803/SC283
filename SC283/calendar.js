import {airDate,groupKey,policyChange} from './airing.js'
import {grouped,groupTitle,nativeRule,sameRule,applyGroup,editDraft,editSchedule,projectEdit,previewParts,endGroup,promoteOne,restoreOriginal,attendance,manageList,earliest} from './events.js'
import {renewSchedule,rangeDialog,stopLabel} from './schedule-panel.js'
import {alertSelect,announceLocal,alertLabel} from './alerts.js'
import {saveDisplay} from './preferences.js'
import {asInput,slotId,relatedParts,endSchedule,manualRows,visibleSlots,expand,occurrence,ruleLabel,seriesChanges,resolveSlot,slots,overridden} from './recurrence.js'
import {planSave,commitCalendar,historyOf} from './local-calendar.js'
import {conflictSources,timeConflicts} from './conflicts.js'
import {bindRepeat,repeatFields} from './repeat-form.js'
import {isPlayer} from './track.js'
import {renderInto} from './markup.js'
import {guestNames,ordered} from './lineup.js'
import {birthdays} from './birthdays.js'
import {brief,tagList} from './programs.js'
import {holiday} from './appearance.js'
import {poster} from './poster.js'
import {eventCount,tr,locale,lang} from './i18n.js'
import {cast,person} from './cast.js'
import {countdown,today,addDays,pad,isDay,validHours,inputTime,civil,broadcast,url,visibleEvents,timeLabel,escape as h,showEvent} from './model.js'
import {$,icon,btn,portrait,modal,toast,db,send,fmt,download} from './ui.js'
import {pickDate,timeField,connectTimes,monthLabel,weekdayNames} from './picker.js'
const weekdays=weekdayNames
const cal=$('calendar')
let data,opening,active,focused,mode='month',syncing=false
const dayName=d=>new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'}).format(new Date(d))
const airDay=()=>broadcast({date:today(),time:new Date(Date.now()+32400000).toISOString().slice(11,16)},data.zone).date
function noteOf(e){
  if(!['radio','official','community','clue'].includes(e.source))return e.note
  if(e.replayUntil){
    const end=showEvent(e.replayUntil,data.zone)
    const zoneLabel=data.zone==='local'?tr('本地时间'):'JST'
    return tr('需持当日配信票 · 仅声音出演')+'\n'+tr('回放截止')+'　'+end.date+' '+end.time+' '+zoneLabel
  }
  return (e.note||'').replace('公演終了後',tr('演出结束后')).replace('入场 ',tr('入场')+' ').replace('（'+'日本时间'+'）',' (JST)').replace(/^radiko 节目表 · /,'').replace('按推文自动提取，请对照原文确认。',tr('时间待核实'))
}
const zone=()=>data.zone==='local'?tr('本地时间'):tr('日本时间')
const everyone=cast.map(p=>p.id)
let temporary=null
const filter=()=>temporary??everyone
function annual(){
  const now=Number(today().slice(0,4))
  return [...new Set([String(now),String(now+1),opening?.slice(0,4),opening&&addDays(opening,-9).slice(0,4),opening&&String(Number(opening.slice(0,4))+1),active?.slice(0,4)].filter(Boolean))].flatMap(birthdays)
}

const values=()=>Object.values(data.manual).filter(Boolean)
const sources=()=>[...data.raw,...annual()]
const mapAt=(from,to,limit)=>manualRows(data.manual,sources(),from,to,data.omitted,limit)
const repeating=e=>grouped(e,data.raw)
const view=()=>data.calendarView||'all'
const visible=e=>(data.showEstimates!==false||!e.forecast)&&(view()==='all'||view()==='personal'&&e.source==='personal'||view()==='series'&&repeating(e)||view()==='attending'&&e.attending)
const match=(e,q)=>!q||[e.title,e.short,e.place,e.note,e.tags,e.program,...e.guests||[],...e.cast.flatMap(id=>[person[id]?.name,person[id]?.idol,person[id]?.handle])].some(t=>t&&String(t).normalize('NFKC').toLowerCase().includes(q.normalize('NFKC').toLowerCase().trim()))
const range=()=>[addDays(opening||today(),-9),addDays(opening||today(),65)]
export const list=(from=range()[0],to=range()[1])=>visibleEvents(sources(),mapAt(from,to),filter(),data.zone,data.primary).filter(visible)
let query=''
function allowEvent(e){
  if(!visible(e))change({calendarView:e.source==='personal'?'personal':'all'})
  if(e.cast.length&&!e.cast.some(id=>filter().includes(id)))temporary=[...filter(),e.cast[0]]
  if(!match(e,query))query=''
}
function viewTools(){
  return `<div class="viewSwitch">${[['all','全部日程'],['personal','自建'],['series','重复日程'],['attending','计划参加']].map(([k,l])=>`<button type="button" data-view="${k}" aria-pressed="${view()===k}">${tr(l)}</button>`).join('')}</div>
    <label class="findEvent">${icon('search',15)}<input id="calendarSearch" type="search" autocomplete="off" placeholder="${tr('搜索本月')}" aria-label="${tr('搜索本月')}" value="${h(query)}"></label>`
}
function searchCalendar(){
  const input=$('calendarSearch')
  if(!input)return
  let composing=false
  const find=()=>{
    if(composing||query===input.value)return
    const caret=input.selectionStart
    query=input.value
    render()
    $('calendarSearch').focus()
    $('calendarSearch').setSelectionRange(caret,caret)
  }
  input.oncompositionstart=()=>composing=true
  input.oncompositionend=()=>{composing=false;find()}
  input.oninput=find
  input.onkeydown=e=>{if(e.key==='Escape'&&input.value){e.stopPropagation();e.preventDefault();input.value='';find()}}
}
function visibleCast(e) {return e.cast.filter(id=>filter().includes(id)).map(id=>person[id]).filter(Boolean)}
function stripe(e) {
  const colors=visibleCast(e).map(p=>p.color)
  return colors.length?'linear-gradient(to bottom,'+colors.map((v,i)=>v+' '+100*i/colors.length+'% '+100*(i+1)/colors.length+'%').join(',')+')':'#6385da'
}
const compact=e=>e.fields?.includes('title')&&!e.fields?.includes('short')?e.title:brief(e)
const chipTitle=e=>compact(e).replace(/^同時視聴会 DAY([1-9])$/,(_,n)=>tr('同看会')+' D'+n)
const forecast=e=>e.forecast?`<small class="estimate">${tr('按常规排期推算')}</small>`:''
const badges=e=>tagList(e).map(tag=>`<a class="hash" target="_blank" rel="noopener noreferrer" href="https://x.com/search?q=${encodeURIComponent('#'+tag)}&amp;src=typed_query&amp;f=live">#${h(tag)}</a>`).join(' ')
export function setupCalendar(state) {
  data=state
  if(data.primary){data.primary=false;db.set({primary:false})}
  updateCalendar()
}
export function updateCalendar(){
  if(document.body.classList.contains('editing'))return
  const day=airDay(),ids=data.prefs.following,now=Date.now()
  const marker=$('detailRemaining')
  if(marker){
    const event=rawEvent(marker.dataset.event)
    marker.textContent=event?countdown(event,now)||'':''
    marker.hidden=!marker.textContent
  }
  const upcoming=Object.values({...Object.fromEntries(sources().map(e=>[e.id,e])),...mapAt(addDays(today(),-1),'9999-12-30',6)})
  announceLocal(data,upcoming,e=>{allowEvent(e);openCalendar(e.date,e.id);detail(e.id)})
  const pending=upcoming.filter(e=>e&&visible(e)&&(e.attending||e.source==='personal'||!e.cast.length||e.cast.some(id=>ids.includes(id))))
    .sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
  let next,label='',untimed
  for(const raw of pending){
    if(!raw.time){
      if(!untimed&&raw.date>=today(data.zone))untimed=raw
      continue
    }
    const remaining=countdown(raw,now)
    if(remaining===null)continue
    next=broadcast(raw,data.zone);label=remaining;break
  }
  if(untimed&&(!next||untimed.date<next.date)){next=untimed;label=''}
  const p=next?person[next.cast.find(id=>id===data.prefs.lead)||next.cast.find(id=>ids.includes(id))]:null
  renderInto($('upcoming'),`<button id="nextEvent" title="${next?h(next.title):tr('查看日历')}">
  <span class="eventDate"><small>${new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'}).format(new Date(next?.date||day))}</small>${+(next?.date||day).slice(8)}</span>
  <span class="nextCopy"><span>${next?`${h(p?.name||tr(next.source==='official'?'闪耀色彩官方':'个人日程'))}<i></i>${next.time||timeLabel(next)} ${data.zone==='local'?tr('本地'):'JST'}`:tr('近期出演')}</span>
  <b>${next?h(compact(next)):tr('查看出演日历')}</b>${label?`<small class="countdown">${label}${next.forecast?' · '+tr('按常规排期推算'):''}</small>`:''}</span>${p?portrait(p):''}${icon('right',15)}</button>`)
  $('nextEvent').onclick=()=>openCalendar(next?.date,next?.id)
  if(!cal.hidden)render()
}
let resizeTimer
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(!cal.hidden&&!$('modal').open)render()},100)})
export function openCalendar(d,id) {
  if(cal.hidden){temporary=null;query=''}
  active=d||airDay();focused=id
  opening=active.slice(0,7)+'-01'
  $('timeline').querySelectorAll('video').forEach(v=>v.pause())
  $('timeline').hidden=true
  $('veil').hidden=cal.hidden=false
  render()
}
function browse(d){
  opening=d.slice(0,7)+'-01'
  active=opening;focused=undefined
  render()
}
function shift(n){
  const date=new Date(opening)
  date.setUTCMonth(date.getUTCMonth()+n)
  browse(date.toISOString().slice(0,10))
}
function lineup(e){
  const ids=filter()
  const members=ordered(e.cast,ids).filter(id=>person[id]).map(id=>{
    const p=person[id]
    return `<span class="${ids.includes(id)?'following':''}">${portrait(p)} ${p.name}</span>`
  })
  const others=guestNames(e.guests).map(name=>`<span class="extra">${h(name)}</span>`)
  return members.length||others.length?`<span class="casttags" aria-label="${tr('出演嘉宾')}">${members.concat(others).join('')}</span>`:''
}
function summary(e,full=false) {
  const names=visibleCast(e)
  const mark=e.attending?'✓ '+tr('计划参加'):e.forecast?tr('推算'):e.seriesId?'↻ '+tr('重复日程'):''
  const people=full?lineup(e):names.length?`<span class="castline">${names.slice(0,4).map(p=>portrait(p)).join('')} ${names.length>3?tr('%s 人').replace('%s',names.length):names.map(p=>p.name).join('、')}</span>`:''
  return `<article class="item ${focused===e.id?'focus':''}" style="--bar:${stripe(e)}">
    <button class="itemBody" data-detail="${h(e.id)}">
    <span class="row"><strong>${timeLabel(e)}</strong>${mark?'<small class="cycleLabel">'+mark+'</small>':''}${e.celebrant&&e.allDay?'🎂':''}</span>
    <b>${h(full||e.celebrant?e.title:compact(e))}</b>
    ${e.place?`<span class="place">${icon('pin',13)}${h(e.place)}</span>`:''}
    ${people}</button></article>`
}
function render() {
  data.coverMonth?.(addDays(opening,-9))
  const prevScroll=cal.querySelector('.agenda')?.scrollTop||0
  const prevDay=cal.querySelector('.items')?.scrollTop||0
  const same=cal.dataset.month===opening
  const sameDay=cal.dataset.selectedDay===active
  const sameFocus=cal.querySelector('#dayDetails')?.dataset.focus===(focused||'')
  cal.dataset.month=opening
  cal.dataset.selectedDay=active
  const ids=filter()
  const all=list().filter(e=>match(e,query))
  const mo=opening.slice(0,7),day=airDay()
  const byDate=Object.groupBy?Object.groupBy(all,e=>e.date):all.reduce((o,e)=>{(o[e.date]??=[]).push(e);return o},{})
  const days=new Date(Date.UTC(+mo.slice(0,4),+mo.slice(5),0)).getUTCDate()
  const start=new Date(opening).getUTCDay()
  const rows=Math.ceil((start+days)/7)
  const months=Object.keys(byDate).filter(d=>d.startsWith(mo))
  const info=data.schedule
  const audit=data.calendarAudit
  const status=!data.calendarAuto&&!audit?tr('手动维护'):audit&&audit.at>=(info?.checked||0)?tr(audit.partial?'部分未更新':'已同步')+' · '+tr('账号')+' '+audit.accounts+'/29 · '+tr('姓名搜索')+' '+audit.names+'/28':info?(info.failures?.length?tr('部分未更新'):tr('已同步'))+' '+fmt(info.success):tr('离线数据 ·')+' '+data.asOf
  const tiles=Array.from({length:rows*7},(_,i)=>{
    const d=addDays(opening,i-start),events=byDate[d]||[]
    const max=innerHeight<740?1:innerHeight<900?2:3
    // Explicit participation wins a place on crowded dates without reordering the day list.
    const priority=events.filter(e=>e.attending||e.source==='personal'||e.source==='edit'||e.featured)
      .sort((a,b)=>Number(!!b.attending)-Number(!!a.attending)).slice(0,max)
    const remaining=events.filter(e=>!priority.includes(e)).slice(0,max-priority.length)
    const preview=events.filter(e=>priority.includes(e)||remaining.includes(e))
    const fest=data.prefs.holidays===false?'':holiday(d)
    return `<div class="day ${d===day?'today':''} ${d===active?'picked':''} ${d.startsWith(mo)?'':'outside'}" data-day="${d}">
      <button class="daynum" aria-label="${d}，${eventCount(events.length)}">${Number(d.slice(8))}</button>
      ${fest?`<span class="festival" title="${h(fest)}">${h(fest)}</span>`:''}
      ${events.length>max?`<small>+${events.length-max}</small>`:''}
      ${preview.map(e=>`<button class="chip ${e.source==='personal'?'ownChip':''}" data-event="${h(e.id)}" style="--bar:${stripe(e)};--c:${visibleCast(e)[0]?.color||'#93b7fa'}" aria-label="${h(timeLabel(e)+' '+e.title)}" title="${h(timeLabel(e)+' '+e.title)}">${e.celebrant&&e.allDay?'':(e.time||'·')+' '}${(e.attending?'✓ ':e.seriesId?'↻ ':e.forecast?'≈ ':'')+h(chipTitle(e))}</button>`).join('')}</div>`
  }).join('')
  const chosen=byDate[active]||[]
  const week=Array.from(weekdays,s=>`<b>${s}</b>`).join('')
  const agenda=months.map(d=>`<h4>${dayName(d)}</h4>${byDate[d].map(e=>summary(e)).join('')}`).join('')
  const nextDay=Object.keys(byDate).find(d=>d>active)
  const blank=`<div class="empty">${icon('calendar',30)}<p>${ids.length?tr('暂无符合筛选的活动'):tr('点选上方头像，显示声优的出演')}</p>
    ${nextDay?`<button class="text" data-day="${nextDay}">${tr('下个有活动的日期 ·')} ${nextDay.slice(5)} →</button>`:''}</div>`
  const side=cal.querySelector('#dayDetails')
  const keepSide=sameDay&&side&&side.dataset.focus===(focused||'')&&side.dataset.body===JSON.stringify([chosen,ids,data.zone,nextDay])
  renderInto(cal,`<header class="calHead">
    <h2>${icon('calendar',23)} ${tr('出演日历')}</h2>
    <div class="row monthbar">${btn('prev',tr('上个月'),'left')}<button type="button" id="monthJump" title="${tr('选择月份')}">${monthLabel(opening)} ${icon("calendar",17)}</button>${btn('next',tr('下个月'),'right')}
    ${btn('now',tr('今天'),'','soft',tr('今天'))}</div>
    <div class="spacer"></div>${btn('mode',mode==='month'?tr('列表'):tr('月历'),mode==='month'?'list':'calendar','soft',mode==='month'?tr('列表'):tr('月历'))}
    ${btn('refresh',tr('联网复查全员'),'refresh',syncing?'icon spin':'icon')}
    ${btn('new',tr('添加日程'),'plus','primary',tr('添加日程'))}${btn('exit',tr('关闭日历'),'close')}</header>
    <div class="selectors"><div class="quick">
    ${btn('follow',tr('我的关注'),'star','soft',tr('关注'))}
    <button class="soft" data-cmd="all">${tr('全选')}</button><button class="soft" data-cmd="none">${tr('清空')}</button></div>
    <div class="choices">${cast.map(p=>`<button class="choice" title="${p.name} · ${p.idol}${tr('（右键只看此人）')}" aria-label="${p.name}" aria-pressed="${ids.includes(p.id)}" data-id="${p.id}">${portrait(p)}</button>`).join('')}</div></div>
    <div class="row calInfo"><span id="filterHint">${ids.length===1?tr('只看')+' '+person[ids[0]].name:tr('已选')+' '+ids.length+' / 28'}</span><span class="help">${tr('点击切换 · 右键只看一人')}</span>
    <div class="spacer"></div>${viewTools()}<button class="text" data-cmd="zone">${zone()} ⇄</button></div>
    <div class="calBody ${mode==='agenda'?'listView':mode}">
    ${mode==='month'?`<div class="monthBox"><div class="week">${week}</div><div class="grid" style="--rows:${rows}">${tiles}</div></div>
      `:`<div class="agenda">${agenda||`<div class="empty">${icon('calendar',30)}<p>${tr('暂无符合筛选的活动')}</p></div>`}</div>`}
      <aside id="dayDetails"><div class="row"><h3>${dayName(active)}</h3><span>${eventCount(chosen.length)}</span>${btn('new',tr('添加日程'),'plus','icon dayPlus')}</div>
      <div class="items">${chosen.map(e=>summary(e,true)).join('')||blank}</div></aside>
    </div>
    <footer><span id="calendarProgress" title="${tr(data.calendarAuto?'每两小时':'手动维护')}">${syncing?tr('正在更新出演信息…'):status}</span><span class="spacer"></span>
      <button class="text" data-cmd="history">${tr('变更历史')}</button><button class="text" data-cmd="sources">${tr('日历设置')}</button><button class="text" data-cmd="restore">${tr('管理日程')}</button>
      <button class="text" data-cmd="ics" title="${tr('计划从所选月份导出 12 个月')}">${tr('导出 12 个月')}</button>
      ${btn('png',tr('保存图片'),'photo','soft',tr('保存图片'))}</footer>`)
  searchCalendar()
  const panel=$('dayDetails')
  if(keepSide)panel.replaceWith(side)
  else {
    panel.dataset.focus=focused||''
    panel.dataset.body=JSON.stringify([chosen,ids,data.zone,nextDay])
  }
  $('monthJump').onclick=()=>pickDate($('monthJump'),opening,false,browse)
  if(sameDay&&sameFocus)$('dayDetails').querySelector('.items').scrollTop=prevDay
  if(mode==='agenda'&&same)cal.querySelector('.agenda').scrollTop=prevScroll
  if(!keepSide&&(!sameDay||!sameFocus)){
    const f=cal.querySelector('.items .focus')
    if(f)f.scrollIntoView({block:'nearest'})
    if(mode==='agenda'&&!same)cal.querySelector('.agenda .focus')?.scrollIntoView({block:'nearest'})
  }
}
function change(values) {
  if(values.filter){temporary=values.filter;render();return}
  if(values.calendarView){
    data.calendarView=values.calendarView
    // A reminder can open an event before a calendar month has been selected.
    if(!cal.hidden)render()
  }
  saveDisplay(values).catch(()=>toast(tr('保存失败，请重试')))
}
let lastWheel=0
cal.addEventListener('wheel',evt=>{
  if(cal.scrollHeight>cal.clientHeight+1||evt.ctrlKey||Math.abs(evt.deltaY)<Math.abs(evt.deltaX)||!evt.deltaY)return
  const agenda=evt.target.closest('.agenda')
  if(evt.target.closest('#dayDetails')||!agenda&&!evt.target.closest('.monthbar,.monthBox')&&mode!=='agenda')return
  const dir=Math.sign(evt.deltaY)
  if(agenda&&(dir<0?agenda.scrollTop>1:agenda.scrollTop+agenda.clientHeight<agenda.scrollHeight-1))return
  evt.preventDefault()
  if(Date.now()-lastWheel<330)return
  lastWheel=Date.now()
  shift(dir)
  if(dir<0&&mode==='agenda'){
    const el=cal.querySelector('.agenda')
    el.scrollTop=el.scrollHeight
  }
},{passive:false})
cal.oncontextmenu=e=>{
  const p=e.target.closest('[data-id]')
  if(p){e.preventDefault();change({filter:[p.dataset.id]})}
}
cal.onclick=async evt=>{
  const b=evt.target.closest('button')
  if(b?.dataset.id){
    const id=b.dataset.id,ids=filter()
    change({filter:ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]})
    return
  }
  if(b?.dataset.view){query='';change({calendarView:b.dataset.view});return}
  const day=evt.target.closest('[data-day]')?.dataset.day
  if(day){
    if(mode==='agenda')mode='month'
    if(b?.dataset.event&&(day===active||innerWidth>819)){
      openCalendar(day,b.dataset.event)
      return detail(b.dataset.event)
    }
    openCalendar(day,b?.dataset.event)
    return
  }
  if(b?.dataset.detail){
    const id=b.dataset.detail
    if(b.closest('.agenda')){active=broadcast(rawEvent(id),data.zone).date;focused=id;render()}
    return detail(id)
  }
  switch(b?.dataset.cmd){
    case 'prev':return shift(-1)
    case 'next':return shift(1)
    case 'now':return openCalendar()
    case 'follow':return change({filter:data.prefs.following})
    case 'all':return change({filter:cast.map(p=>p.id)})
    case 'none':return change({filter:[]})
    case 'new':return editor()
    case 'mode':mode=mode==='month'?'agenda':'month';return render()
    case 'exit':$('veil').click();return
    case 'history':return data.history()
    case 'restore':{
      // Keep the full undo stack out of the startup payload of every new tab.
      try{
        const {calendarUndo}=await db.get('calendarUndo')
        if(cal.hidden||$('modal').open)return
        data.calendarUndo=calendarUndo
        changes()
      }catch{toast(tr('读取失败'))}
      return
    }
    case 'png':{
      const rows=list().filter(e=>e.date.startsWith(opening.slice(0,7)))
      if(!rows.length)return toast(tr('没有可导出的活动'))
      try{await poster(opening,rows,visibleCast,zone(),data.prefs.holidays!==false)}catch(err){console.error(err);toast(tr('无法生成图片'))}
      return
    }
    case 'ics':return exportIcs()
    case 'zone':change({zone:data.zone==='local'?'jst':'local'});return
    case 'sources':return data.settings('sync')
    case 'refresh':
      if(syncing)return
      syncing=true;render()
      try {const r=await send('calendar');toast(r.partial?tr('部分未更新'):tr('已同步'))}
      catch{toast(tr('暂时无法连接，已保留本地内容'))}
      finally{syncing=false;if(!cal.hidden)render()}
  }
}
function rawEvent(id) {
  if(id.startsWith('birthday:')){
    const raw=birthdays(id.slice(9,13)).find(e=>e.id===id)
    return raw&&(manualRows(data.manual,[raw],raw.date,raw.date)[id]||raw)
  }
  if(id.startsWith('local:')&&id.includes('@')){
    const [root,key]=id.split('@')
    return resolveSlot(data.manual[root],key)
  }
  const base=data.raw.find(e=>e.id===id||e.aliases?.includes(id))
  if(!base)return data.manual[id]
  return manualRows(data.manual,[base],base.date,base.date)[base.id]||base
}
export function jumpTo(record){
  const saved=record.after||record.before
  const current=record.after&&rawEvent(saved.id)
  const item=current||saved
  if(!item)return
  openCalendar(broadcast(item,data.zone).date,item.id)
  detail(item.id,current?null:{...saved,archived:record.kind})
}
function detail(id,saved){
  const raw=saved||rawEvent(id)
  if(!raw)return
  id=raw.id
  const e=broadcast(raw,data.zone)
  const remaining=countdown(raw)
  const readonly=!!saved
  const status=saved?tr(({cancel:'场次取消',postponed:'延期待定',removed:'已撤下'})[e.archived]||'当时的记录'):''
  const repeat=!saved&&repeating(raw)
  const adjusted=!!e.exception||data.manual[id]?.source==='edit'&&data.manual[id].fields?.some(k=>k!=='attending'&&k!=='category')
  const seriesRule=repeat?(data.manual[e.seriesId]?.repeat||nativeRule(raw)):null
  modal(tr('日程详情'),`<div class="reading detail">
    ${status?`<strong class="status">${status}</strong>`:''}
    <h2>${h(e.title)}</h2>
    ${repeat?'<div class="repeatPill">↻ '+h(ruleLabel(seriesRule))+(adjusted?' · '+tr('已调整'):'')+'</div>':''}
    ${remaining&&!saved?`<strong class="status" id="detailRemaining" data-event="${h(id)}">${remaining}</strong>`:''}${forecast(e)}<div class="tags">${badges(e)}</div>
    <p>${icon('clock',16)} ${e.date}　${timeLabel(e)}　${zone()}</p>
    ${e.place?`<p>${icon('pin',16)} ${h(e.place)}</p>`:''}
    ${lineup(e)}
    ${e.leadMinutes&&e.time?'<p>'+icon('clock',16)+' '+tr('新标签页提醒')+' · '+alertLabel(e.leadMinutes)+'</p>':''}
    <p class="note">${h(noteOf(e))}</p>
    ${url(e.info)?`<a class="text" target="_blank" rel="noopener noreferrer" href="${h(url(e.info))}">${tr('公告')} ${icon('link',14)}</a>　`:''}
    ${url(e.link)?`<a class="text" target="_blank" rel="noopener noreferrer" href="${h(url(e.link))}">${tr(e.replayUntil?'观看回放':isPlayer(e.link)?'直播链接':'活动链接')} ${icon('link',14)}</a>`:''}
    </div>${readonly?'':`<footer>${btn('delete',tr('删除日程'),'trash','danger',tr('删除'))}
    <button type="button" data-cmd="attend" class="soft attendToggle" aria-pressed="${!!e.attending}">${icon(e.attending?'check':'star',16)}${tr(e.attending?'已加入计划':lang==='zh'?'计划参加':'标记参加')}</button><span class="spacer"></span>
    ${adjusted?btn('revertOne',tr('恢复原日程'),'','text',tr('恢复原日程')):''}
    ${btn('copy',tr('复制'),'','soft',tr('复制'))}
    ${btn('edit',tr('编辑'),'edit','primary',tr('编辑日程'))}</footer>`}`)
  if(readonly)return

  const master=data.manual[e.seriesId]
  const dialog=$('modal')
  const expected={...data.manual}
  dialog.querySelector('[data-cmd=attend]').onclick=async()=>{
    const updated=attendance(expected,raw,!raw.attending)
    const patch=master?seriesChanges(master,raw.occurrence,'one',updated):{[raw.id]:updated}
    if(await saveChanges(patch,raw.title,expected)){
      if(view()==='attending'&&raw.attending)closeAndShow()
      else detail(raw.id)
      toast(tr(raw.attending?'已移出计划':'已加入计划'))
    }
  }
  dialog.querySelector('[data-cmd=copy]').onclick=()=>editor(null,{...raw,id:'',source:'personal',program:'',forecast:false,seriesId:null,occurrence:null,attending:false})
  dialog.querySelector('[data-cmd=edit]').onclick=()=>repeat?chooseScope(master,raw,false,expected):editor(raw,null,{expected})
  dialog.querySelector('[data-cmd=delete]').onclick=()=>repeat?chooseScope(master,raw,true,expected):discard(raw,null,expected)
  const restore=dialog.querySelector('[data-cmd=revertOne]')
  if(restore)restore.onclick=async()=>{
    if(master)return revertOne(master,raw.occurrence)
    if(await saveChanges({[id]:undefined},raw.title,expected)){
      closeAndShow(rawEvent(id))
      toast(tr('已恢复原日程'))
    }
  }
}
const uid=()=> 'local:'+crypto.randomUUID()
function closeAndShow(row){
  $('modal').close()
  if(row){
    allowEvent(row)
    openCalendar(broadcast(row,data.zone).date,row.id)
  }else if(!cal.hidden)render()
}
async function saveChanges(updates,label,expected=data.manual,move=null){
  const plan=move?.plan||planSave(expected,updates,label)
  if(!plan?.changes?.length)return true
  try{
    const result=await navigator.locks.request('sc283-local-calendar',()=>commitCalendar(db,plan,move?.action,
      move?{expectedHistory:move.record}:{}))
    if(!result)return false
    const {patch,history}=result
    for(const [id,value] of Object.entries(patch)){
      if(value===undefined)delete data.manual[id]
      else data.manual[id]=value
    }
    data.calendarUndo=history
    if(Object.keys(patch).some(k=>k.startsWith('plan:')))data.rebuildCalendar?.()
    updateCalendar()
    return true
  }catch(err){
    toast(tr(err.message==='stale'?'日程已在其他页面更改，请重新打开':'保存失败，请重试'))
    return false
  }
}
async function revertOne(master,key,done){
  if(!await saveChanges(seriesChanges(master,key,'one',undefined),master.title,{[master.id]:master}))return
  if(done)done()
  else closeAndShow(occurrence(master,key,true))
  toast(tr('已恢复原日程'))
}
async function discard(row,done,expected=data.manual){
  const isSeries=!!row.repeat,personal=row.source==='personal'
  const text=tr(isSeries?'删除整个系列，包括以往日程？':'删除此日程？')
  if(!confirm(text+'\n'+row.title))return
  const current=personal||row.source==='edit'?{[row.id]:expected[row.id]}:{}
  // The manager can still remove a series with every occurrence skipped.
  const patch=isSeries?endSchedule(expected,row,null,'all'):{[row.id]:personal?undefined:null}
  if(!await saveChanges(patch,row.title,isSeries?expected:current))return
  if(done)done()
  else closeAndShow()
  toast(tr('日程已移除'))
}
function chooseScope(master,item,deleting,snapshot=data.manual){
  const key=master?item.occurrence:airDate(item)
  const day=deleting?airDate(item):key
  const expected={...snapshot,...(master?{[master.id]:master}:{})}
  const rule=master?master.repeat:nativeRule(item)
  const scopes=deleting?[
    ['one','仅此次','其他日期不变'],
    ['last','删除此日期之后','保留当天及以前的日程'],
    ['future','此次及以后','包含当天，保留之前的日程'],
    ['pause','暂停一段时间','选择起止日期'],
    ['all','整个系列','包括过去的日程']
  ]:[['one','仅此次','其他日期不变'],['future','此次及以后','之前的日程不变'],['all','整个系列','更改整个系列']]
  const split=master&&relatedParts(expected,master).filter(m=>!m.retainedFrom).length>1
  if(!deleting&&split)scopes.splice(2,0,['part','当前时段','调整这一段的日程'])
  if(!deleting&&master?.originalGroup)scopes[scopes.length-1]=['all','本地系列','调整本地系列的所有日期']
  modal(tr(deleting?'删除重复日程':'编辑重复日程'),`<div class="reading scopeOptions"><h3>${h(item.title)}</h3><p>${day} · ${h(ruleLabel(rule))}</p>
    ${scopes.map(([scope,title,note])=>`<button type="button" class="scopeOption" data-scope="${scope}">
       <span><b>${tr(title)}</b><small>${tr(note)}</small></span>${icon('right',16)}</button>`).join('')}
    <button type="button" class="text" data-dismiss>${tr('取消')}</button></div>`,'seriesScope')
  const root=$('modal')
  root.querySelector('[data-dismiss]').onclick=()=>detail(item.id)
  for(const b of root.querySelectorAll('[data-scope]'))b.onclick=async()=>{
    const scope=b.dataset.scope
    if(!deleting){
      if(scope==='one')return editor(item,null,{master,key,scope,expected})
      if(master){
        const start=scope==='all'&&split?relatedParts(expected,master).filter(m=>m.repeat).sort((a,b)=>a.repeat.start.localeCompare(b.repeat.start))[0]:master
        const row=editDraft(expected,start,key,scope)
        return editor(row,null,{master:start,expected,key:start===master?key:slots(start.repeat,start.repeat.start,'9999-12-30',1)[0],scope})
      }
      const first=scope==='all'?sources().filter(e=>e.program===item.program).sort((a,b)=>a.date.localeCompare(b.date))[0]:null
      const seed=first?rawEvent(first.id)||item:item
      return editor(seed,null,{item,key,scope,expected,rule:nativeRule(seed)})
    }
    if(scope==='pause')return rangeDialog(item,expected,saveChanges,()=>closeAndShow(),()=>chooseScope(master,item,true,expected))
    const updates=master?endSchedule(expected,master,key,scope):endGroup(expected,item,scope)
    const extra=Object.keys(updates).filter(id=>id.startsWith('local:')&&id!==master?.id&&!updates[id]).length
    const suffix=extra?'\n'+tr('同时移除其他 {n} 段日程').replace('{n}',extra):''
    const warning={all:'删除整个系列，包括以往日程？',last:'保留当天，删除此日期之后的日程？',future:'删除此次及以后的日程？'}
    if(warning[scope]&&!confirm(item.title+'\n'+day+' · '+tr(warning[scope])+suffix))return
    b.disabled=true
    if(!await saveChanges(updates,item.title,expected)){b.disabled=false;return}
    closeAndShow()
    toast(tr('日程已移除'))
  }
}
function nextUpcoming(m){
  const day=today()
  const rows=visibleSlots(m,data.manual,addDays(day,-1),'9999-12-30',6+Object.keys(m.exceptions||{}).length)
  return rows.find(e=>e.time?countdown(e)!==null:e.date>=day)
}
function changes(tab='series',term=''){
  const record=data.calendarUndo,history=historyOf(record),snapshot={...data.manual}
  const historyButton=(action,label,symbol)=>{
    const list=history[action],step=list.at(-1)
    const hint=step?tr(label)+' · '+step.label:''
    return step?`<button type="button" id="${action}Calendar" class="text" title="${h(hint)}" aria-label="${h(hint)}">${symbol} ${tr(label)} <small>${list.length}</small></button>`:''
  }
  const entries=Object.entries(data.manual)
  const edits=entries.filter(([id])=>!id.startsWith('local:'))
  const base=sources(),present=mapAt(addDays(today(),-1),addDays(today(),1))
  const active=new Map(base.map(e=>[e.id,Object.hasOwn(present,e.id)?present[e.id]:e]))
  const {repeated,singles}=manageList(base,data.manual,active)
  const exceptions=values().filter(e=>e.repeat).flatMap(m=>Object.keys(m.exceptions||{}).map(d=>({m,d})))
  for(const [id,edit] of edits){
    if(edit!==null&&edit?.source!=='edit')continue
    const m=base.find(e=>e.id===id)
    if(m&&repeating(m))exceptions.push({m,d:airDate(m),native:true,edit})
  }
  for(const entry of repeated){
    if(!entry.native)entry.next=nextUpcoming(entry.item)
  }
  repeated.sort((a,b)=>Number(a.native||false)-Number(b.native||false)||(a.next?.date||'z').localeCompare(b.next?.date||'z'))
  const sections=[['series','重复日程',repeated.length],['once','单次日程',singles.length],['exception','单次调整',exceptions.length],['edit','修改与恢复',edits.length]]
  modal(tr('管理日程'),`<div class="plannerHead">
    <div class="viewSwitch">${sections.map(([k,name,n])=>`<button type="button" data-group="${k}" aria-pressed="${k===tab}">${tr(name)} <small>${n}</small></button>`).join('')}</div>
    <input type="search" id="manageSearch" placeholder="${tr('搜索全部日期')}" aria-label="${tr('搜索全部日期')}" value="${h(term)}">
    </div><div id="plans" class="reading"></div><footer>${historyButton('undo','撤销','↶')}${historyButton('redo','重做','↷')}
    <span class="spacer"></span>${btn('addLocal',tr('添加日程'),'plus','primary',tr('添加日程'))}</footer>`,'manageDialog')
  const root=$('modal'),search=$('manageSearch')
  const again=()=>changes(tab,search.value)
  root.querySelector('[data-cmd=addLocal]').onclick=()=>editor()
  for(const button of root.querySelectorAll('[data-group]'))button.onclick=()=>changes(button.dataset.group,search.value)
  for(const action of ['undo','redo']){
    const button=$(action+'Calendar')
    if(!button)continue
    button.onclick=async()=>{
      if(button.disabled)return
      const buttons=[...root.querySelectorAll('#undoCalendar,#redoCalendar')]
      buttons.forEach(b=>b.disabled=true)
      const plan=history[action].at(-1)
      const ok=await saveChanges({},'',{},{record,plan,action})
      if(!button.isConnected||!root.open)return
      if(!ok){buttons.forEach(b=>b.disabled=false);return}
      again()
      toast(tr(action==='undo'?'已撤销':'已重做')+' · '+plan.label)
    }
  }
  function draw(){
    const q=search.value,rows=[],actions=[]
    function action(label,fn,ico){
      const n=actions.push(fn)-1
      return `<button type="button" class="${ico?'icon':'text'}" data-act="${n}" title="${tr(label)}" aria-label="${tr(label)}">${ico?icon(ico,16):tr(label)}</button>`
    }
    function line(e,note,ops,show){
      if(!match(e,q))return
      const attr=show?' class="planOpen" data-act="'+(actions.push(show)-1)+'"':' disabled'
      rows.push(`<article class="planRow"><button type="button"${attr}><b>${h(e.title)}</b><span>${h(note)}</span></button><div>${ops}</div></article>`)
    }
    const pretty=e=>{const local=broadcast(e,data.zone);return local.date+' '+timeLabel(local)+(e.time?' '+zone():'')}
    function show(e){closeAndShow(e);detail(e.id)}
    if(tab==='once')for(const event of singles){
      line(event,pretty(event),action('编辑',()=>editor(event,null,{expected:snapshot}),'edit')+action('删除',()=>discard(event,again,snapshot),'trash'),()=>show(event))
    }
    if(tab==='series')for(const {item:m,next:n,title,key,cast:ids,native} of repeated){
      const rule=native?nativeRule(m):m.repeat
      const info=native&&data.manual['cut:'+key]?stopLabel(data.manual['cut:'+key]):native&&data.manual['plan:'+key]?.listed?tr('仅已公布'):ruleLabel(rule)
      const desc=info+'  ·  '+(n?tr('下次')+' '+pretty(n):rule.rolling||native?tr('暂无日程'):tr('已结束'))
      const selected=n||(!native?expand(m,m.repeat.start,'9999-12-30',1)[0]:m)
      const open=()=>selected?show(selected):editor(m)
      const edit=()=>selected?chooseScope(native?null:m,selected,false,snapshot):editor(m,null,{expected:snapshot})
      const remove=()=>selected?chooseScope(native?null:m,selected,true,snapshot):discard(m,again,snapshot)
      const later=!native&&m.family&&relatedParts(snapshot,m).some(v=>!v.retainedFrom&&v.id!==m.id&&(v.repeat?.start||v.date)>(m.repeat?.start||m.date))
      const renew=!native&&!later&&(rule.until||rule.count)?action('续排',()=>renewSchedule(m,saveChanges,again,snapshot,
        conflictSources(snapshot,sources(),data.omitted).filter(e=>e.id!==m.id&&(data.showEstimates!==false||!e.forecast)))):''
      const policy=data.manual['plan:'+key]
      const end=data.finales?.[key]
      const listed=native&&rule.rolling&&!data.manual['cut:'+key]?action(policy?.listed||end&&!(policy?.resumeAfter>=end)?'恢复自动续排':'只看已公布',async()=>{
        const patch=policyChange(snapshot,key,title,{listed:!(policy?.listed||end&&!(policy?.resumeAfter>=end)),resumeAfter:end||policy?.resumeAfter||''})
        if(await saveChanges(patch,title,snapshot))again()
      }):''
      line({...m,title,cast:ids},desc,action('编辑',edit,'edit')+renew+listed+action('删除',remove,'trash'),open)
    }
    if(tab==='exception')for(const {m,d,native,edit} of exceptions.sort((a,b)=>a.d.localeCompare(b.d))){
      if(native){
        const r=active.get(m.id)
        const undo=async()=>{if(await saveChanges({[m.id]:undefined},m.title,{[m.id]:edit}))again()}
        line(r||m,d+' · '+(edit?tr('已调整')+(r?' '+pretty(r):''):tr('已跳过')),action('恢复',undo),r?()=>show(r):null)
        continue
      }
      const r=resolveSlot(m,d)
      line(m,d+' · '+(r?tr('已调整')+' '+pretty(r):tr('已跳过')),action('恢复',()=>revertOne(m,d,again)),r?()=>detail(m.id+'@'+d):null)
    }
    if(tab==='edit')for(const [id,edit] of edits){
      const e=edit||base.find(v=>v.id===id)||{title:id,cast:[]}
      const expected={...snapshot,[id]:edit}
      const restore=async v=>{
        const changes=edit===null||edit?.source==='mute'?restoreOriginal(expected,id):{[id]:v}
        const linked=Object.keys(changes).filter(k=>k.startsWith('local:'))
        if(linked.length&&!confirm(tr('恢复原日程会移除以下本地替代日程，继续吗？')+'\n'+linked.map(k=>expected[k].title).join('\n')))return
        if(await saveChanges(changes,e.title,expected))again()
      }
      if(edit?.source==='airing'){
        const key=id.slice(5)
        for(const [i,[a,b]] of edit.pauses.entries())line(e,tr('暂停')+' · '+a+' – '+b,action('恢复',()=>restore(policyChange({[id]:edit},key,e.title,{pauses:edit.pauses.filter((_,j)=>j!==i)})[id])))
        if(edit.listed||edit.resumeAfter)line(e,tr(edit.listed?'仅已公布':'每月自动续排'),action('恢复',()=>restore(policyChange({[id]:edit},key,e.title,{listed:false,resumeAfter:''})[id])))
        continue
      }
      const desc=edit?.source==='mute'?stopLabel(edit):edit?.source==='pattern'?tr('已编辑')+' · '+(edit.from===earliest?tr('整个系列'):edit.from+' →'):tr(edit?'已编辑':'已隐藏')+' · '+(e.date||id)
      line(e,desc,action('恢复',()=>restore(undefined)),edit?.source==='edit'&&active.get(id)?()=>detail(id):null)
    }
    renderInto($('plans'),rows.join('')||`<div class="empty">${icon('calendar',30)}<p>${tr(q?'无匹配结果':'暂无记录')}</p></div>`)
    $('plans').onclick=ev=>{const b=ev.target.closest('[data-act]');if(b)actions[+b.dataset.act]()}
  }
  search.oninput=draw
  draw()
}
export function editor(e=null,draft=null,ctx=null) {
  const expected=ctx?.expected||{...data.manual}
  const orig=asInput(e||draft||{})
  const canRepeat=ctx?.scope!=='one'
  const initialRule=ctx?.rule||e?.repeat||draft?.repeat
  const ids=orig.cast||(filter().length===1?filter():[])
  const priority=p=>ids.includes(p.id)?filter().includes(p.id)?2:1:0
  const d=orig.date||(opening&&active?.slice(0,7)!==opening.slice(0,7)?opening:active)||today()
  modal(e?tr('编辑日程'):tr('添加日程'),`<form id="entry">
  <div class="reading formGrid">
    <label class="wide">${tr('日程名称')}<input name="eventTitle" required maxlength="250" placeholder="${tr('例如　生配信、朗读会、演唱会')}" value="${h(orig.title)}" autofocus></label>
    <div class="dateField"><label for="chooseDate">${tr('日期 · 日本时间')}</label><input type="hidden" name="date" value="${d}"><button type="button" id="chooseDate">${icon('calendar',16)}<span>${d}</span></button></div>
    ${timeField('time',tr('开始时间'),orig.time)}
    ${timeField('end',tr('结束时间'),orig.end)}
    <div class="wide row eventFlags">
      <label><input name="allDay" type="checkbox" ${orig.allDay?'checked':''}> ${tr('全天')}</label>
      <label><input type="checkbox" name="attending" ${orig.attending?'checked':''}> ${tr('计划参加')}</label>
      <span class="help">${tr('凌晨可填 24–28 时，留空待定')}</span>
    </div>
    ${repeatFields(initialRule,canRepeat)}
    ${alertSelect(orig.leadMinutes)}
    <label class="wide">${tr('地点或平台')}<input name="place" maxlength="200" value="${h(orig.place)}"></label>
    <div class="wide actors">${tr('出演嘉宾')} <span class="help">${tr('可多选')}</span>
      <div class="formCast">${[...cast].sort((a,b)=>priority(b)-priority(a)).map(p=>`<label title="${p.idol}"><input type="checkbox" name="cast" value="${p.id}" ${ids.includes(p.id)?'checked':''}>${portrait(p)}${p.name}</label>`).join('')}</div>
      <label class="extraField">${tr('其他嘉宾')}<input name="guests" value="${h(guestNames(orig.guests).join('、'))}" placeholder="${tr('用顿号或逗号分隔')}"></label></div>
    <div class="wide aliasFields"><label>${tr('图片简称')}<input name="short" maxlength="48" placeholder="${tr('可选')}" value="${h(orig.short)}"></label>
       <label>${tr('X 标签')}<input name="tags" maxlength="300" placeholder="#ひとみほ" value="${h(tagList(orig).map(t=>'#'+t).join(' '))}"></label></div>
    <label class="wide">${tr('日程链接')}<input name="link" type="url" value="${h(orig.link)}" placeholder="https://…"></label>
    <label class="wide">${tr('备注')}<textarea name="note" rows="2" maxlength="2000">${h(noteOf(orig))}</textarea></label>
  </div>
  <section id="overlapList" hidden></section>
  <footer>${tr(ctx?.scope==='one'?'仅此次':ctx?.scope==='future'?'此次及以后':ctx?.scope==='part'?'当前时段':initialRule?'整个系列':'仅保存到本机')}<button type="button" id="collision" aria-controls="overlapList" aria-expanded="false" hidden></button><span class="spacer"></span><button class="primary">${tr('保存')}</button></footer>
  </form>`,'large eventEditor')
  const form=$('entry')
  form.querySelector('.formGrid').append(form.querySelector('.actors'))
  const choose=$('chooseDate')
  const originalForm={...e,attending:!!orig.attending,leadMinutes:e?.leadMinutes||0,title:orig.title,date:e?.date,time:e?.time||'',end:e?.end||'',allDay:!!orig.allDay,guests:guestNames(orig.guests),place:orig.place||'',tags:form.elements.tags.value,short:orig.short||'',note:form.elements.note.value,link:orig.link||''}
  const master=ctx?.master||e?.repeat&&e
  const eventKey=ctx?.key||master&&slots(master.repeat,master.repeat.start,'9999-12-30',1)[0]
  const ignored=new Set(master&&canRepeat?relatedParts(expected,master)
    .filter(m=>m.id===master.id||ctx?.scope!=='part'&&(ctx?.scope!=='future'||(m.repeat?.start||m.date)>=eventKey)).map(m=>m.id):[e?.id])
  const checking=()=>master&&!canRepeat?
    {...data.manual,[master.id]:{...master,exceptions:{...master.exceptions,[eventKey]:null}}}:data.manual
  const replacing=row=>ctx?.item&&(row.program===ctx.item.program||row.originalGroup===ctx.item.program)&&
    (ctx.scope==='all'||(row.repeat?.start||airDate(row))>=eventKey)
  let otherEvents
  const inspect=(draft,check)=>{
    const row={...originalForm,...draft,id:e?.id||'preview',title:form.elements.eventTitle.value}
    let parts=[row]
    if(master&&canRepeat)parts=projectEdit(expected,master,eventKey,ctx?.scope||'all',originalForm,row)
    else if(ctx?.item&&sameRule(ctx.rule,row.repeat)){
      const projected={...expected,...applyGroup(expected,ctx,originalForm,row,'preview')}
      parts=conflictSources(projected,sources(),data.omitted).filter(replacing)
    }else if(ctx?.item)parts=[{...row,program:'',originalGroup:ctx.item.program}]
    const rows=draft.repeat&&draft.repeat.freq!=='listed'?previewParts(expected,parts,draft.repeat.start,3):[]
    if(!check)return {rows,matches:[]}
    otherEvents??=conflictSources(checking(),sources(),data.omitted)
      .filter(m=>!ignored.has(m.id)&&!replacing(m)&&(data.showEstimates!==false||!m.forecast))
    return {rows,matches:timeConflicts(parts,otherEvents,data.manual)}
  }
  const repeats=bindRepeat(form,initialRule,inspect)
  const recheck=()=>{
    if(!form.isConnected||!$('modal').open)return
    otherEvents=null
    repeats.refresh()
  }
  data.recheckCalendar=recheck
  $('modal').addEventListener('close',()=>{if(data.recheckCalendar===recheck)delete data.recheckCalendar},{once:true})
  choose.onclick=()=>pickDate(choose,form.elements.date.value,true,date=>{
    const old=form.elements.date.value
    form.elements.date.value=date
    repeats.changeDay(old)
    choose.querySelector('span').textContent=date
  })
  connectTimes(form)
  const signature=()=>JSON.stringify([...form.querySelectorAll('input,select,textarea,button[data-weekday]')].map(el=>el.type==='checkbox'?el.checked:el.dataset.weekday!==undefined?el.getAttribute('aria-pressed'):el.value))
  const initial=signature()
  const cancel=ev=>{
    if(form.isConnected&&initial!==signature()&&!confirm(tr('确定放弃未保存的修改？')))ev.preventDefault()
  }
  const dlg=$('modal')
  dlg.addEventListener('cancel',cancel)
  dlg.addEventListener('close',()=>dlg.removeEventListener('cancel',cancel),{once:true})
  dlg.querySelector('[data-cmd=close]').onclick=ev=>{cancel(ev);if(!ev.defaultPrevented)dlg.close()}
  const toggle=()=>{
    form.querySelectorAll('.timeField button,.timeField input,select[name=leadMinutes]').forEach(el=>el.disabled=form.elements.allDay.checked)
  }
  form.elements.allDay.onchange=toggle;toggle()
  form.onsubmit=async evt=>{
    evt.preventDefault()
    if(e&&initial===signature()){
      closeAndShow()
      return
    }
    const fd=new FormData(form)
    const v=Object.fromEntries(fd)
    v.title=v.eventTitle
    v.time=inputTime(v.time||'')
    v.end=inputTime(v.end||'',true)
    v.attending=!!v.attending
    if(e&&v.title.trim()!==orig.title&&v.short===orig.short)v.short=''
    delete v.eventTitle
    if(!v.title.trim()||!isDay(v.date)||!validHours(v.time,v.end)||v.link&&!url(v.link))return toast(tr('请检查活动名、起止时间和网址'))

    const series=ctx?.master||e?.repeat&&e
    const id=series?.id||e?.id||uid()
    const row={...civil(v),id,forecast:!!orig.forecast&&v.date===orig.date&&v.time===orig.time,program:orig.program||'',title:v.title.trim(),cast:fd.getAll('cast'),guests:guestNames(v.guests),allDay:!!v.allDay,source:id.startsWith('local:')?'personal':'edit'}
    // Keep legacy backup metadata intact when changing unrelated fields.
    if(e?.category)row.category=e.category
    if(e?.family)row.family=e.family
    if(e?.originalGroup)row.originalGroup=e.originalGroup
    if(e?.originalId)row.originalId=e.originalId
    row.leadMinutes=row.time?Number(v.leadMinutes)||0:0
    if(+v.leadMinutes&&!row.time)return toast(tr('请先设置开始时间'))
    if(row.source==='edit'){
      const stored=expected[id]
      row.fields=overridden(originalForm,row,stored?.fields||[])
      if(stored?.source==='edit'&&!stored.fields)delete row.fields
    }
    if(canRepeat){
      try{row.repeat=repeats.read()}catch{return toast(tr('请选择有效的重复日期和结束方式'))}
      if(!row.repeat)delete row.repeat
    }
    if(e?.retainedFrom){
      if(row.repeat)delete row.family
      else row.retainedFrom=e.retainedFrom
    }
    const scope=ctx?.scope||'all'
    const key=ctx?.key||series&&slots(series.repeat,series.repeat.start,'9999-12-30',1)[0]
    const tailId=uid()
    if(row.repeat?.freq==='listed'&&!sameRule(ctx?.rule,row.repeat))return toast(tr('请选择新的重复方式'))
    let updates
    try{
      updates=series?editSchedule(expected,series,key,scope,originalForm,row,tailId):ctx?.item?
        applyGroup(expected,ctx,originalForm,row,tailId):promoteOne(e,row,tailId)
    }catch(err){
      if(err.message==='earlier segment')return toast(tr('开始日期与前一段重叠，请调整日期'))
      if(err.message==='later segment')return toast(tr('与下一段重叠，请缩短日期范围或选择「此次及以后」'))
      throw err
    }
    const removed=Object.keys(updates).filter(k=>k.startsWith('local:')&&!updates[k]&&!expected[k]?.retainedFrom)
    if(removed.length&&!confirm(tr('新规则将替换另外 {n} 段日程，继续保存？').replace('{n}',removed.length)))return
    if(ctx?.item&&updates[tailId]&&!confirm(tr('用新的重复规则替换所选范围的原日程？')))return
    if(series&&scope!=='one'){
      const lost=Object.keys(updates).flatMap(id=>Object.keys(expected[id]?.exceptions||{}))
        .filter(k=>!Object.values(updates).some(e=>Object.hasOwn(e?.exceptions||{},k)))
      if(lost.length&&!confirm(tr('新规则将移除 {n} 条单次调整，继续保存？').replace('{n}',lost.length)))return
    }
    const submit=form.querySelector('button.primary')
    if(submit.disabled)return
    submit.disabled=true
    if(!await saveChanges(updates,row.title,expected)){submit.disabled=false;return}
    if(!form.isConnected)return
    const saved=updates[tailId]||updates[id]||rawEvent(id)
    const selected=scope==='one'&&series?occurrence(saved,key):saved?.repeat?
      (scope==='all'&&series?nextUpcoming(saved):null)||visibleSlots(saved,data.manual,saved.repeat.start,'9999-12-30',1)[0]:saved
    closeAndShow(selected)
    toast(tr('已保存日程'))
  }
}
function exportIcs() {
  const from=opening
  const to=addDays((+opening.slice(0,4)+1)+opening.slice(4),-1)
  const rows=list(addDays(from,-2),addDays(to,2)).filter(e=>e.date>=from&&e.date<=to)
  if(!rows.length)return toast(tr('没有可导出的活动'))
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SC283//Calendar//ZH','CALSCALE:GREGORIAN']
  const txt=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&')
  const utc=d=>d.toISOString().replace(/[-:]/g,'').replace('.000','').replace(/\.\d{3}/,'')
  const iso=(d,t)=>utc(new Date(d+'T'+t+':00+09:00'))
  for(const item of rows){
    const e=rawEvent(item.id)
    const uid=slotId(e)
    lines.push('BEGIN:VEVENT','UID:'+uid+'@sc283.local','DTSTAMP:'+utc(new Date()),'SUMMARY:'+txt((e.forecast?'['+tr('推算')+'] ':'')+e.title))
    if(e.time){
      lines.push('DTSTART:'+iso(e.date,e.time))
      if(e.end)lines.push('DTEND:'+iso(e.end<e.time?addDays(e.date,1):e.date,e.end))
    }else lines.push('DTSTART;VALUE=DATE:'+e.date.replaceAll('-',''))
    lines.push('LOCATION:'+txt(e.place),'DESCRIPTION:'+txt([visibleCast(e).map(p=>p.name).join('、'),!e.time&&!e.allDay?tr('时间待定'):'',e.note,tagList(e).map(t=>'#'+t).join(' '),e.link].filter(Boolean).join('\n')))
    if(e.time&&e.leadMinutes)lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+txt(e.title),'TRIGGER:-PT'+e.leadMinutes+'M','END:VALARM')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  const folded=lines.map(line=>{
    let bytes=0,out=''
    for(const c of line){const n=new TextEncoder().encode(c).length;if(bytes+n>74){out+='\r\n ';bytes=1}out+=c;bytes+=n}
    return out
  })
  download(folded.join('\r\n')+'\r\n','283-'+from+'.ics','text/calendar;charset=utf-8')
}
