import {slotId} from './recurrence.js'
import {cancelled} from './changes.js'
import {tr} from './i18n.js'
import {broadcast,escape as h,timeLabel} from './model.js'
import {renderInto} from './markup.js'
import {icon,btn,db,toast} from './ui.js'

export const minutes=[5,10,15,30,60,1440]
export function alertLabel(n){
  return n===1440?tr('提前一天'):n?tr('提前 {n} 分钟').replace('{n}',n):tr('不提醒')
}
export function alertSelect(value=0){
  return `<label class="wide alarmSetting"><span>${icon('clock',15)} ${tr('新标签页提醒')}</span>
    <select name="leadMinutes">${[0,...minutes].map(n=>`<option value="${n}" ${value===n?'selected':''}>${alertLabel(n)}</option>`).join('')}</select>
  </label>`
}
function pending(events,dismissed,now){
  const due=new Map()
  for(const e of events){
    if(!e?.time||!minutes.includes(e.leadMinutes)||e.allDay||cancelled(e))continue
    const at=Date.parse(e.date+'T'+e.time+':00+09:00')
    const key=slotId(e)+'#'+at
    if(!Number.isFinite(at)||now<at-e.leadMinutes*60000||now>=at+60000||dismissed?.[key]||dismissed?.[e.id+'#'+at])continue
    due.set(key,{e,at,key,delta:Math.max(0,Math.ceil((at-now)/60000))})
  }
  return [...due.values()].sort((a,b)=>a.at-b.at||a.key.localeCompare(b.key))
}
let last=''
export function announceLocal(state,events,open){
  let host=document.getElementById('calendarBell')
  const due=pending(events,state.dismissedEvents,Date.now())
  if(!due.length){
    last=''
    if(host&&!host.hidden){host.hidden=true;host.replaceChildren();host.onclick=null}
    return
  }
  if(!host){
    host=document.createElement('aside')
    host.id='calendarBell'
    host.setAttribute('aria-live','polite')
    document.body.append(host)
  }
  host.hidden=false
  const stamp=JSON.stringify([state.zone,due.map(({key,e,delta})=>[key,e.id,e.title,e.end,delta])])
  if(last===stamp)return
  last=stamp
  const previous=host.querySelector('.bellItems')?.scrollTop||0
  const focused=host.contains(document.activeElement)?document.activeElement:null
  const index=focused?.closest('[data-reminder]')?.dataset.reminder
  const head=due.length>1?`<strong>${tr('新标签页提醒')} · ${due.length}</strong>`:''
  renderInto(host,head+'<div class="bellItems">'+due.map(({e,delta},i)=>{
    const item=broadcast(e,state.zone)
    const label=delta?tr('{n} 分钟后开始').replace('{n}',delta):tr('正在开始')
    const title=label+' · '+timeLabel(item)+' '+(state.zone==='local'?tr('本地'):'JST')
    return `<div data-reminder="${i}"><button class="openReminder" type="button" title="${h(e.title)}">${icon('clock',22)}<span><small>${h(title)}</small><b>${h(e.title)}</b></span></button>${btn('dismissLocal',tr('关闭提醒')+' · '+e.title,'close')}</div>`
  }).join('')+'</div>')
  host.querySelector('.bellItems').scrollTop=previous
  if(index!=null){
    const row=host.querySelectorAll('[data-reminder]')[Math.min(+index,due.length-1)]
    row.querySelector(focused.dataset.cmd?'[data-cmd=dismissLocal]':'.openReminder').focus({preventScroll:true})
  }
  host.onclick=async ev=>{
    const button=ev.target.closest('button')
    if(!button)return
    const {e,key,at}=due[button.closest('[data-reminder]').dataset.reminder]
    if(button.classList.contains('openReminder'))return open(broadcast(e,state.zone))
    try{
      await navigator.locks.request('sc283-local-calendar',async()=>{
        const {dismissedEvents={}}=await db.get('dismissedEvents')
        const cutoff=Date.now()-60000
        const entries=Object.entries(dismissedEvents).filter(([,ms])=>ms>cutoff)
        await db.set({dismissedEvents:Object.fromEntries([...entries,[key,at]])})
      })
    }catch{toast(tr('保存失败，请重试'))}
  }
}
