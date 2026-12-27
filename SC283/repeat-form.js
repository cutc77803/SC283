import {airDate,horizon} from './airing.js'
import {tr,lang} from './i18n.js'
import {renderInto} from './markup.js'
import {civil,inputTime,broadcast,timeLabel,validHours,isDay,escape as h} from './model.js'
import {dayNames,weekday,weekOrder,normalizeRule,ruleLabel} from './recurrence.js'

const options=(entries,value)=>entries.map(([k,v])=>`<option value="${k}" ${k===value?'selected':''}>${h(v)}</option>`).join('')
const choices=[['',tr('不重复')],['daily',tr('每天')],['weekly',tr('每周')],['monthly',tr('每月')],['yearly',tr('每年')]]
const ends=[['open',tr('不设结束')],['rolling',tr('每月自动续排')],['until',tr('截止日期')],['count',tr('指定次数')]]
export function repeatFields(r,enabled){
  // Existing irregular dates and legacy weekday rules may be retained, never newly created.
  const existing=r?.freq==='listed'?tr('沿用原日期'):['ordinal','last'].includes(r?.freq)?tr('保留原规则'):''
  const modes=existing?[[r.freq==='listed'?'listed':'keep',existing],...choices]:choices
  const selected=existing&&r.freq!=='listed'?'keep':r?.freq||''
  const end=r?.count?'count':r?.until?'until':r?.rolling?'rolling':'open'
  return `<div class="wide repeats" ${enabled?'':'hidden'}>
    <div class="ruleTop"><label for="frequency">${tr('重复')}</label>
    <select id="frequency" aria-label="${tr('重复')}">${options(modes,selected)}</select>
    <label id="gapLabel" class="gapBox" hidden>${tr('间隔')}<input id="every" type="number" min="1" max="99" value="${r?.every||1}"><span id="ruleUnit"></span></label></div>
    <div id="repeatDetails" hidden>
      <div id="weekButtons" role="group" aria-label="${tr('重复日')}">${weekOrder.map(i=>`<button type="button" data-weekday="${i}" aria-pressed="false">${dayNames[i]}</button>`).join('')}</div>
      <div class="ends"><select id="seriesEnd" aria-label="${tr('结束方式')}">${options(ends,end)}</select>
      <input id="until" type="date" aria-label="${tr('截止日期')}" value="${r?.until||''}" hidden>
      <input id="times" type="number" min="1" max="999" aria-label="${tr('次数')}" value="${r?.count||12}" hidden></div>
      <div id="preview" aria-live="polite"></div>
    </div>
  </div>`
}
function showMatches(form,matches){
  const trigger=form.querySelector('#collision'),panel=form.querySelector('#overlapList')
  const expanded=!panel.hidden
  trigger.hidden=!matches.length
  panel.hidden=true
  panel.replaceChildren()
  trigger.textContent=''
  trigger.title=''
  trigger.setAttribute('aria-expanded','false')
  if(!matches.length)return
  const first=matches[0]
  trigger.textContent=tr('时间重叠')+' ('+matches.length+') · '+first.day+' · '+first.other.title
  trigger.title=tr('查看时间冲突')+' · '+trigger.textContent
  const stamp=(row,other)=>{
    const a=broadcast(row),b=broadcast(other)
    return a.date+' · '+timeLabel(a)+' / '+(a.date===b.date?'':b.date+' ')+timeLabel(b)
  }
  function show(total=20){
    panel.hidden=false
    trigger.setAttribute('aria-expanded','true')
    renderInto(panel,`<b>${tr('首次重叠')} · JST</b>${matches.slice(0,total).map(({row,other})=>
      `<div><span>${h(other.title)}</span><small>${h(stamp(row,other))}</small></div>`).join('')}
      ${total<matches.length?`<button type="button" class="text">${tr('查看更多')}</button>`:''}`)
    const more=panel.querySelector('button')
    if(more)more.onclick=()=>show(total+20)
  }
  trigger.onclick=()=>{
    if(panel.hidden)show()
    else{panel.hidden=true;trigger.setAttribute('aria-expanded','false')}
  }
  if(expanded)show()
}
export function bindRepeat(form,rule,inspect){
  const $=id=>form.querySelector('#'+id)
  const times=()=>form.elements.allDay.checked?['','']:[inputTime(form.elements.time.value),inputTime(form.elements.end.value,true)]
  const row=()=>{
    const [time,end]=times()
    return civil({date:form.elements.date.value,allDay:form.elements.allDay.checked,time,end})
  }
  let selected=new Set(rule?.days?.length?rule.days:[weekday(form.elements.date.value)])
  const frequency=()=>$('frequency').value==='keep'?rule.freq:$('frequency').value
  const read=()=>{
    const freq=frequency()
    if(!freq)return
    if(freq==='listed')return {...rule,start:form.elements.date.value}
    return normalizeRule(row(),{start:form.elements.date.value,freq,every:Number($('every').value),days:[...selected],
      rolling:$('seriesEnd').value==='rolling',
      through:$('seriesEnd').value==='rolling'&&rule?.through>=form.elements.date.value?rule.through:'',
      until:$('seriesEnd').value==='until'?$('until').value:'',count:$('seriesEnd').value==='count'?Number($('times').value):0})
  }
  let previous
  function draw(){
    const freq=frequency(),on=!!freq&&freq!=='listed'
    $('gapLabel').hidden=$('repeatDetails').hidden=!on
    $('ruleUnit').textContent=tr(freq==='daily'?'天':freq==='weekly'?'周':freq==='yearly'?'年':'个月')
    if(lang==='en'&&Number($('every').value)===1)$('ruleUnit').textContent=$('ruleUnit').textContent.replace(/s$/,'')
    $('weekButtons').hidden=freq!=='weekly'
    $('every').disabled=!on
    $('until').min=form.elements.date.value
    $('until').required=on&&$('seriesEnd').value==='until'
    $('times').required=on&&$('seriesEnd').value==='count'
    for(const k of ['until','times'])$(k).disabled=$(k).hidden=!$(k).required
    for(const b of form.querySelectorAll('[data-weekday]'))b.setAttribute('aria-pressed',String(selected.has(+b.dataset.weekday)))
    const message=$('preview')
    try{
      const v=row(),r=read()
      const key=JSON.stringify([v,r])
      if(key===previous)return
      const timed=!!(v.time||r&&rule)&&validHours(...times())&&isDay(v.date)
      const {rows,matches}=inspect({...v,repeat:r},timed)
      previous=key
      showMatches(form,matches)
      if(on){
        const preview=rows.slice(0,3).map(airDate)
        const year=r.freq==='yearly'||preview.some(d=>d.slice(0,4)!==r.start.slice(0,4))
        const dates=preview.map(d=>(year?d:d.slice(5)).replaceAll('-','/')).join('　')
        message.textContent=[ruleLabel(r,false),dates||tr('暂无日程'),r.rolling?tr('自动续排至')+' '+horizon(r):''].filter(Boolean).join('  ·  ')
        message.classList.remove('badRule')
      }
    }catch{
      previous=undefined
      showMatches(form,[])
      message.textContent=tr('请选择有效的重复日期和结束方式')
      message.classList.add('badRule')
    }
  }
  form.querySelector('#weekButtons').onclick=ev=>{
    const b=ev.target.closest('[data-weekday]')
    if(!b)return
    const d=+b.dataset.weekday
    if(!selected.delete(d))selected.add(d)
    draw()
  }
  form.addEventListener('input',ev=>{
    if(ev.target.closest('.repeats')||['allDay','time','end'].includes(ev.target.name))draw()
  })
  form.addEventListener('change',draw)
  form.addEventListener('focusout',ev=>{if(['time','end'].includes(ev.target.name))draw()})
  form.addEventListener('click',ev=>{if(ev.target.closest('[data-min]'))draw()})
  draw()
  return {read,refresh:()=>{previous=undefined;draw()},changeDay:old=>{
    if(selected.size===1&&selected.has(weekday(old)))selected=new Set([weekday(form.elements.date.value)])
    draw()
  }}
}
