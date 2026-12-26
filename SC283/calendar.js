import {guestNames,ordered} from './lineup.js'
import {birthdays} from './birthdays.js'
import {brief,tagList} from './programs.js'
import {holiday} from './appearance.js'
import {poster} from './poster.js'
import {eventCount,tr,locale,lang} from './i18n.js'
import {cast,person} from './cast.js'
import {today,addDays,pad,isDay,validHours,civil,broadcast,url,visibleEvents,timeLabel,escape as h,showEvent} from './model.js'
import {$,icon,btn,portrait,modal,toast,db,send,fmt,download} from './ui.js'
import {pickDate,timeField,connectTimes,monthLabel,weekdayNames} from './picker.js'
const weekdays=weekdayNames
const cal=$('calendar')
let data,opening,active,focused,mode='month',syncing=false
const dayName=d=>new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'}).format(new Date(d))
const airDay=()=>broadcast({date:today(),time:new Date(Date.now()+32400000).toISOString().slice(11,16)},data.zone).date
function noteOf(e){
  if(!['radio','official','community','clue'].includes(e.source))return e.note
  return (e.note||'').replace('入场 ',tr('入场')+' ').replace('（'+'日本时间'+'）',' (JST)').replace(/^radiko 节目表 · /,'').replace('按推文自动提取，请对照原文确认。',tr('时间待核实'))
}
const zone=()=>data.zone==='local'?tr('本地时间'):tr('日本时间')
const filter=()=>data.filter??cast.map(p=>p.id)
function annual(){
  const now=Number(today().slice(0,4))
  return [...new Set([String(now),String(now+1),opening?.slice(0,4),active?.slice(0,4)].filter(Boolean))].flatMap(birthdays)
}
export const list=()=>visibleEvents([...data.raw,...annual()],data.manual,filter(),data.zone,data.primary)
function visibleCast(e) {return e.cast.filter(id=>filter().includes(id)).map(id=>person[id]).filter(Boolean)}
function stripe(e) {
  const colors=visibleCast(e).map(p=>p.color)
  return colors.length?'linear-gradient(to bottom,'+colors.map((v,i)=>v+' '+100*i/colors.length+'% '+100*(i+1)/colors.length+'%').join(',')+')':'#6385da'
}
const compact=brief
const forecast=e=>e.forecast?`<small class="estimate">${tr('按常规排期推算')}</small>`:''
const badges=e=>tagList(e).map(tag=>`<a class="hash" target="_blank" rel="noopener noreferrer" href="https://x.com/search?q=${encodeURIComponent('#'+tag)}&amp;src=typed_query&amp;f=live">#${h(tag)}</a>`).join(' ')
export function setupCalendar(state) {
  data=state
  if(data.primary){data.primary=false;db.set({primary:false})}
  updateCalendar()
}
export function updateCalendar(){
  if(document.body.classList.contains('editing'))return
  const {date:day,time:now}=broadcast({date:today(),time:new Date(Date.now()+32400000).toISOString().slice(11,16)},data.zone)
  const next=list().filter(e=>!e.celebrant).find(e=>e.date>day||e.date===day&&(!e.time||(e.end&&e.end<e.time||(e.end||e.time)>=now)))
  const p=next?visibleCast(next)[0]:null
  $('upcoming').innerHTML=`<button id="nextEvent" title="${next?h(next.title):tr('查看日历')}">
  <span class="eventDate"><small>${new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'}).format(new Date(next?.date||day))}</small>${+(next?.date||day).slice(8)}</span>
  <span class="nextCopy"><span>${next?`${h(p?.name||tr('个人日程'))}<i></i>${next.time||timeLabel(next)} ${data.zone==='local'?tr('本地'):'JST'}`:tr('近期出演')}</span>
  <b>${next?h(compact(next)):tr('查看出演日历')}</b></span>${p?portrait(p):''}${icon('right',15)}</button>`
  $('nextEvent').onclick=()=>openCalendar(next?.date,next?.id)
  if(!cal.hidden)render()
}
export function openCalendar(d,id) {
  active=d||airDay();focused=id
  opening=active.slice(0,7)+'-01'
  $('timeline').hidden=true
  $('veil').hidden=cal.hidden=false
  render()
}
function browse(d){
  opening=d.slice(0,7)+'-01'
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
  return `<article class="item ${focused===e.id?'focus':''}" style="--bar:${stripe(e)}">
    <button class="itemBody" data-detail="${h(e.id)}">
    <span class="row"><strong>${timeLabel(e)}</strong>${e.celebrant?'🎂':''}</span>
    <b>${h(full||e.celebrant?e.title:compact(e))}</b>
    ${e.place?`<span class="place">${icon('pin',13)}${h(e.place)}</span>`:''}
    ${e.celebrant?`<span class="birthdayType">${names[0]?portrait(names[0]):'🎂'}${tr(e.voice?'声优生日':'角色生日')}</span>`:full?lineup(e):`<span class="castline">${names.slice(0,4).map(p=>portrait(p)).join('')} ${names.length>3?tr('%s 人').replace('%s',names.length):names.map(p=>p.name).join('、')}</span>`}</button></article>`
}
function render() {
  const prevScroll=cal.querySelector('.agenda')?.scrollTop||0
  const prevDay=cal.querySelector('.items')?.scrollTop||0
  const same=cal.dataset.month===opening
  const sameDay=cal.dataset.selectedDay===active
  const sameFocus=cal.querySelector('#dayDetails')?.dataset.focus===(focused||'')
  cal.dataset.month=opening
  cal.dataset.selectedDay=active
  const ids=filter()
  const all=list()
  const mo=opening.slice(0,7),day=airDay()
  const byDate=Object.groupBy?Object.groupBy(all,e=>e.date):all.reduce((o,e)=>{(o[e.date]??=[]).push(e);return o},{})
  const days=new Date(Date.UTC(+mo.slice(0,4),+mo.slice(5),0)).getUTCDate()
  const start=new Date(opening).getUTCDay()
  const rows=Math.ceil((start+days)/7)
  const months=Object.keys(byDate).filter(d=>d.startsWith(mo))
  const info=data.schedule
  const status=info?(info.failures.length?tr('部分未更新'):tr('已同步'))+' '+fmt(info.success):tr('离线数据 ·')+' '+data.asOf
  const tiles=Array.from({length:rows*7},(_,i)=>{
    const d=addDays(opening,i-start),events=byDate[d]||[]
    const max=innerHeight<740?1:innerHeight<900?2:3
    const fest=data.prefs.holidays===false?'':holiday(d)
    return `<div class="day ${d===day?'today':''} ${d===active?'picked':''} ${d.startsWith(mo)?'':'outside'}" data-day="${d}">
      <button class="daynum" aria-label="${d}，${eventCount(events.length)}">${Number(d.slice(8))}</button>
      ${fest?`<span class="festival" title="${h(fest)}">${h(fest)}</span>`:''}
      ${events.length>max?`<small>+${events.length-max}</small>`:''}
      ${events.slice(0,max).map(e=>`<button class="chip" data-event="${h(e.id)}" style="--bar:${stripe(e)};--c:${visibleCast(e)[0]?.color||'#93b7fa'}" title="${h(timeLabel(e)+' '+e.title)}">${e.celebrant?'':(e.time||'·')+' '}${h(compact(e))}</button>`).join('')}</div>`
  }).join('')
  const chosen=byDate[active]||[]
  const week=Array.from(weekdays,s=>`<b>${s}</b>`).join('')
  const agenda=months.map(d=>`<h4>${dayName(d)}</h4>${byDate[d].map(e=>summary(e)).join('')}`).join('')
  const nextDay=Object.keys(byDate).find(d=>d>active)
  const blank=`<div class="empty">${icon('calendar',30)}<p>${ids.length?tr('暂无符合筛选的活动'):tr('点选上方头像，显示声优的出演')}</p>
    ${nextDay?`<button class="text" data-day="${nextDay}">${tr('下个有活动的日期 ·')} ${nextDay.slice(5)} →</button>`:''}</div>`
  const side=cal.querySelector('#dayDetails')
  const keepSide=sameDay&&side&&side.dataset.focus===(focused||'')&&side.dataset.body===JSON.stringify([chosen,ids,data.zone,nextDay])
  cal.innerHTML=`<header class="calHead">
    <h2>${icon('calendar',23)} ${tr('出演日历')}</h2>
    <div class="row monthbar">${btn('prev',tr('上个月'),'left')}<button type="button" id="monthJump" title="${tr('选择月份')}">${monthLabel(opening)} ${icon("calendar",17)}</button>${btn('next',tr('下个月'),'right')}
    ${btn('now',tr('今天'),'','soft',tr('今天'))}</div>
    <div class="spacer"></div>${btn('mode',mode==='month'?tr('列表'):tr('月历'),mode==='month'?'list':'calendar','soft',mode==='month'?tr('列表'):tr('月历'))}
    ${btn('refresh',tr('立即同步'),'refresh',syncing?'icon spin':'icon')}
    ${btn('new',tr('添加活动'),'plus','primary',tr('添加活动'))}${btn('exit',tr('关闭日历'),'close')}</header>
    <div class="selectors"><div class="quick">
    <button class="soft" data-cmd="all">${tr('全选')}</button><button class="soft" data-cmd="none">${tr('清空')}</button></div>
    <div class="choices">${cast.map(p=>`<button class="choice" title="${p.name} · ${p.idol}${tr('（右键只看此人）')}" aria-label="${p.name}" aria-pressed="${ids.includes(p.id)}" data-id="${p.id}">${portrait(p)}</button>`).join('')}</div></div>
    <div class="row calInfo"><span id="filterHint">${ids.length===1?tr('只看')+' '+person[ids[0]].name:tr('已选')+' '+ids.length+' / 28'}</span><span class="help">${tr('点击切换 · 右键只看一人')}</span>
    <div class="spacer"></div><button class="text" data-cmd="zone">${zone()} ⇄</button></div>
    <div class="calBody ${mode==='agenda'?'listView':mode}">
    ${mode==='month'?`<div class="monthBox"><div class="week">${week}</div><div class="grid" style="--rows:${rows}">${tiles}</div></div>
      `:`<div class="agenda">${agenda||`<div class="empty">${icon('calendar',30)}<p>${tr('暂无符合筛选的活动')}</p></div>`}</div>`}
      <aside id="dayDetails"><div class="row"><h3>${dayName(active)}</h3><span>${eventCount(chosen.length)}</span></div>
      <div class="items">${chosen.map(e=>summary(e,true)).join('')||blank}</div></aside>
    </div>
    <footer><span title="${tr('每两小时')}">${syncing?tr('正在更新出演信息…'):status}</span><span class="spacer"></span>
      <button class="text" data-cmd="history">${tr('变更历史')}</button><button class="text" data-cmd="sources">${tr('同步设置')}</button><button class="text" data-cmd="restore">${tr('本地修改')}</button>
      <button class="text" data-cmd="ics">${tr('导出日历')}</button>
      ${btn('png',tr('保存图片'),'photo','soft',tr('保存图片'))}</footer>`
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
  Object.assign(data,values);db.set(values);updateCalendar()
}
let lastWheel=0
cal.addEventListener('wheel',evt=>{
  if(evt.ctrlKey||Math.abs(evt.deltaY)<Math.abs(evt.deltaX)||!evt.deltaY)return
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
  const day=evt.target.closest('[data-day]')?.dataset.day
  if(day){
    if(mode==='agenda')mode='month'
    if(b?.dataset.event&&day===active)return detail(b.dataset.event)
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
    case 'all':return change({filter:cast.map(p=>p.id)})
    case 'none':return change({filter:[]})
    case 'new':return editor()
    case 'mode':mode=mode==='month'?'agenda':'month';return render()
    case 'exit':$('veil').click();return
    case 'history':return data.history()
    case 'restore':return changes()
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
      try {const r=await send('calendar');toast(r.actors<28||r.primary<3||r.radio<5||!r.guide?tr('部分未更新'):tr('已同步'))}
      catch{toast(tr('暂时无法连接，已保留本地内容'))}
      finally{syncing=false;if(!cal.hidden)render()}
  }
}
function rawEvent(id) {
  if(id.startsWith('birthday:'))return birthdays(id.slice(9,13)).find(e=>e.id===id)
  return data.manual[id]||data.raw.find(e=>e.id===id||e.aliases?.includes(id))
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
  const e=broadcast(raw)
  const readonly=e.celebrant||saved
  const status=e.celebrant?tr(e.voice?'声优生日':'角色生日'):saved?tr(({cancel:'场次取消',removed:'已撤下'})[e.archived]||'当时的记录'):''
  modal(tr('活动详情'),`<div class="reading detail">
    
    ${status?`<strong class="status">${status}</strong>`:''}
    <h2>${h(e.title)}</h2>
    ${forecast(e)}<div class="tags">${badges(e)}</div>
    <p>${icon('clock',16)} ${e.date}　${timeLabel(e)}　${tr('日本时间')}</p>
    ${e.place?`<p>${icon('pin',16)} ${h(e.place)}</p>`:''}
    ${e.celebrant?'':lineup(e)}
    <p class="note">${h(noteOf(e))}</p>
    ${url(e.info)?`<a class="text" target="_blank" rel="noopener noreferrer" href="${h(url(e.info))}">${tr('公告')} ${icon('link',14)}</a>　`:''}
    ${url(e.link)?`<a class="text" target="_blank" rel="noopener noreferrer" href="${h(url(e.link))}">${tr('活动链接')} ${icon('link',14)}</a>`:''}
    </div>${readonly?'':`<footer>${btn('delete',tr('删除活动'),'trash','danger',tr('删除'))}<span class="spacer"></span>
    ${btn('edit',tr('编辑'),'edit','primary',tr('编辑活动'))}</footer>`}`)
  if(readonly)return
  $('modal').querySelector('[data-cmd=edit]').onclick=()=>editor(raw)
  $('modal').querySelector('[data-cmd=delete]').onclick=()=>{
    if(!confirm(tr('删除这条活动？只影响本机，之后可从「本地修改」恢复同步活动。')))return
    if(e.source==='personal')remove(id)
    else save(id,null)
    $('modal').close();toast(tr('已从本机日历删除'))
  }
}
function save(id,e){
  data.manual[id]=e;db.set({['event:'+id]:e});updateCalendar()
}
function remove(id) {
  delete data.manual[id];db.remove('event:'+id);updateCalendar()
}
function changes(){
  const ids=Object.keys(data.manual).filter(id=>!id.startsWith('local:'))
  modal(tr('本地修改'),`<div class="reading"><p>${tr('恢复后将重新采用同步来源的版本。自己新增的活动请在活动详情中管理。')}</p>${ids.map(id=>{
    const e=rawEvent(id)
    return `<p class="restore"><span>${data.manual[id]?tr('已编辑'):tr('已隐藏')} · ${h(e?.title||id)}</span> <button class="soft" data-reset="${h(id)}">${tr('恢复')}</button></p>`
  }).join('')||`<p>${tr('还没有修改过同步活动。')}</p>`}</div>`)
  $('modal').querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{remove(b.dataset.reset);changes()})
}
export function editor(e=null,draft=null) {
  const orig=broadcast(e||draft||{})
  const ids=orig.cast||(filter().length===1?filter():[])
  const priority=p=>ids.includes(p.id)?filter().includes(p.id)?2:1:0
  const d=orig.date||(opening&&active?.slice(0,7)!==opening.slice(0,7)?opening:active)||today()
  modal(e?tr('编辑活动'):tr('添加活动'),`<form id="entry">
  <div class="reading formGrid">
    <label class="wide">${tr('活动名称')}<input name="title" required maxlength="250" placeholder="${tr('例如　生配信、朗读会、演唱会')}" value="${h(orig.title)}" autofocus></label>
    <div class="dateField"><label for="chooseDate">${tr('日期 · 日本时间')}</label><input type="hidden" name="date" value="${d}"><button type="button" id="chooseDate">${icon('calendar',16)}<span>${d}</span></button></div>
    ${timeField('time',tr('开始时间'),orig.time)}
    ${timeField('end',tr('结束时间'),orig.end)}
    <label class="wide row"><input name="allDay" type="checkbox" ${orig.allDay?'checked':''}> ${tr('全天')}　<span class="help">${tr('凌晨 0–4 时归前一天 24–28 时，留空为待定')}</span></label>
    <label class="wide">${tr('地点或平台')}<input name="place" maxlength="200" value="${h(orig.place)}"></label>
    <div class="wide actors">${tr('出演嘉宾')} <span class="help">${tr('可多选，留空为个人日程')}</span>
      <div class="formCast">${[...cast].sort((a,b)=>priority(b)-priority(a)).map(p=>`<label title="${p.idol}"><input type="checkbox" name="cast" value="${p.id}" ${ids.includes(p.id)?'checked':''}>${portrait(p)}${p.name}</label>`).join('')}</div>
      <label class="extraField">${tr('其他嘉宾')}<input name="guests" value="${h(guestNames(orig.guests).join('、'))}" placeholder="${tr('用顿号或逗号分隔')}"></label></div>
    <div class="wide aliasFields"><label>${tr('图片简称')}<input name="short" maxlength="48" placeholder="${tr('可选')}" value="${h(orig.short)}"></label>
       <label>${tr('X 标签')}<input name="tags" maxlength="300" placeholder="#ひとみほ" value="${h(tagList(orig).map(t=>'#'+t).join(' '))}"></label></div>
    <label class="wide">${tr('活动链接')}<input name="link" type="url" value="${h(orig.link)}" placeholder="https://…"></label>
    <label class="wide">${tr('备注')}<textarea name="note" rows="2" maxlength="2000">${h(noteOf(orig))}</textarea></label>
  </div>
  <footer>${tr('仅保存到本机')}<span class="spacer"></span><button class="primary">${tr('保存活动')}</button></footer>
  </form>`,'large eventEditor')
  const form=$('entry')
  form.querySelector('.formGrid').append(form.querySelector('.actors'))
  const choose=$('chooseDate')
  choose.onclick=()=>pickDate(choose,form.elements.date.value,true,date=>{
    form.elements.date.value=date
    choose.querySelector('span').textContent=date
  })
  connectTimes(form)
  const toggle=()=>form.querySelectorAll('.timeField button,.timeField input').forEach(el=>el.disabled=form.elements.allDay.checked)
  form.elements.allDay.onchange=toggle;toggle()
  form.onsubmit=evt=>{
    evt.preventDefault()
    const fd=new FormData(form)
    const v=Object.fromEntries(fd)
    if(!v.title.trim()||!isDay(v.date)||!validHours(v.time,v.end)||v.link&&!url(v.link))return toast(tr('请检查活动名、起止时间和网址'))
    const id=e?.id||'local:'+crypto.randomUUID()
    const row={...civil(v),id,forecast:!!orig.forecast&&v.date===orig.date&&v.time===orig.time,program:orig.program||'',title:v.title.trim(),cast:fd.getAll('cast'),guests:guestNames(v.guests),allDay:!!v.allDay,source:id.startsWith('local:')?'personal':'edit'}
    if(row.cast.length&&!row.cast.some(p=>filter().includes(p)))change({filter:[...filter(),row.cast[0]]})
    save(id,row);$('modal').close();openCalendar(broadcast(row,data.zone).date,id);toast(tr('已保存活动'))
  }
}
function exportIcs() {
  const rows=list()
  if(!rows.length)return toast(tr('没有可导出的活动'))
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SC283//Calendar//ZH','CALSCALE:GREGORIAN']
  const txt=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&')
  const utc=d=>d.toISOString().replace(/[-:]/g,'').replace('.000','').replace(/\.\d{3}/,'')
  const iso=(d,t)=>utc(new Date(d+'T'+t+':00+09:00'))
  for(const item of rows){
    const e=rawEvent(item.id)
    lines.push('BEGIN:VEVENT','UID:'+e.id+'@sc283.local','DTSTAMP:'+utc(new Date()),'SUMMARY:'+txt(e.title))
    if(e.time){
      lines.push('DTSTART:'+iso(e.date,e.time))
      if(e.end)lines.push('DTEND:'+iso(e.end<e.time?addDays(e.date,1):e.date,e.end))
    }else lines.push('DTSTART;VALUE=DATE:'+e.date.replaceAll('-',''))
    lines.push('LOCATION:'+txt(e.place),'DESCRIPTION:'+txt([e.celebrant?'':visibleCast(e).map(p=>p.name).join('、'),!e.time&&!e.allDay?tr('时间待定'):'',e.note,tagList(e).map(t=>'#'+t).join(' '),e.link].filter(Boolean).join('\n')),'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  const folded=lines.map(line=>{
    let bytes=0,out=''
    for(const c of line){const n=new TextEncoder().encode(c).length;if(bytes+n>74){out+='\r\n ';bytes=1}out+=c;bytes+=n}
    return out
  })
  download(folded.join('\r\n')+'\r\n','283-'+today()+'.ics','text/calendar;charset=utf-8')
}
