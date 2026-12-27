import {renderInto} from './markup.js'
import {pad,inputTime,today} from './model.js'
import {icon,btn} from './ui.js'
import {tr,locale} from './i18n.js'
const monthText=(d,style='short')=>new Intl.DateTimeFormat(locale,{month:style,timeZone:'UTC'}).format(new Date(d))
export const monthLabel=d=>new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d))
export const weekdayNames=Array.from({length:7},(_,i)=>new Intl.DateTimeFormat(locale,{weekday:locale==='en-US'?'short':'narrow',timeZone:'UTC'}).format(new Date(Date.UTC(2023,0,1+i))))
export function pickDate(anchor,date,withDay,onPick){
  const popup=document.createElement('dialog')
  popup.id='monthPicker'
  const [yy,mm]=date.split('-').map(Number)
  let year=yy,month=mm
  document.body.append(popup)
  function render(){
    const first=year+'-'+pad(month)+'-01',start=new Date(first).getUTCDay(),length=new Date(Date.UTC(year,month,0)).getUTCDate()
    renderInto(popup,`<div class="yearRow">${btn('yearBack',tr('上一年'),'left')}<strong>${year}</strong>${btn('yearNext',tr('下一年'),'right')}</div>
      <div class="months">${Array.from({length:12},(_,i)=>`<button type="button" data-month="${i+1}" aria-pressed="${i+1===month}">${monthText(year+'-'+pad(i+1)+'-01')}</button>`).join('')}</div>
      ${withDay?`<div class="dates">${weekdayNames.map(n=>`<small>${n}</small>`).join('')}${Array.from({length},(_,i)=>{
        const d=first.slice(0,8)+pad(i+1)
        return `<button data-date="${d}" type="button" aria-pressed="${d===date}" ${!i?'style="grid-column:'+(start+1)+'"':''}>${i+1}</button>`
      }).join('')}</div>`:''}
      <div class="row">${btn('current',tr('今天'),'','text',tr('今天'))}<span class="spacer"></span>${btn('dismiss',tr('取消'),'','text',tr('取消'))}</div>`)
    const r=anchor.getBoundingClientRect(),box=popup.getBoundingClientRect()
    popup.style.left=Math.max(6,Math.min(innerWidth-box.width-6,r.left+r.width/2-box.width/2))+'px'
    popup.style.top=Math.max(6,Math.min(innerHeight-box.height-6,r.bottom+8))+'px'
  }
  function done(d){popup.close();if(d)onPick(d)}
  popup.onclose=()=>popup.remove()
  popup.addEventListener('wheel',e=>{if(!e.ctrlKey)e.preventDefault()},{passive:false})
  popup.onclick=e=>{
    const b=e.target.closest('button')
    if(!b){
      const r=popup.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)done()
      return
    }
    const {cmd,date,month:m}=b.dataset
    if(cmd==='dismiss')return done()
    if(cmd==='current')return done(today())
    if(date)return done(date)
    if(m){
      month=+m
      if(!withDay)return done(year+'-'+pad(month)+'-01')
    }else year=Math.min(9999,Math.max(1000,year+(cmd==='yearNext'?1:-1)))
    render()
    if(cmd)popup.querySelector('[data-cmd="'+cmd+'"]').focus({preventScroll:true})
  }
  popup.showModal();render()
}
export function timeField(key,name,value){
  return `<div class="timeField"><label for="t-${key}">${name}</label><div>
    <input autocomplete="off" id="t-${key}" name="${key}" placeholder="HH:mm" value="${value||''}" maxlength="5" inputmode="numeric">
    <button type="button" data-min="00">:00</button><button type="button" data-min="30">:30</button>
  </div></div>`
}
export function connectTimes(form){
  for(const field of form.querySelectorAll('.timeField')){
    const input=field.querySelector('input')
    const fix=minute=>{
      const fallback=inputTime(form.elements.time.value).split(':')[0]||new Date(Date.now()+32400000).getUTCHours()
      input.value=inputTime(input.value,input.name==='end',minute,fallback)
    }
    input.onblur=()=>fix()
    input.onkeydown=e=>{
      if(e.key==='Enter')fix()
    }
    field.querySelectorAll('button').forEach(b=>b.onclick=()=>{fix(b.dataset.min);input.focus();input.select()})
  }
}
