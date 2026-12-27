import {timeConflicts} from './conflicts.js'
import {airDate,groupKey,policyChange,horizon,monthEnd,finiteRule} from './airing.js'
import {series} from './series.js'
import {tr} from './i18n.js'
import {escape as h,addDays,isDay,today} from './model.js'
import {extendSchedule,scheduledEnd,slots,rejoinRetained} from './recurrence.js'
import {modal,toast,icon,btn,$} from './ui.js'

const dateOK=v=>isDay(v)&&v>='1000-01-01'&&v<='9999-12-30'
const when=(text,d)=>tr(text)+' '+d
const button=(cmd,key,style='soft')=>btn(cmd,tr(key),'',style,tr(key))
const stopDay=cut=>{
  if(cut.air)return cut.after?addDays(cut.date,-1):cut.date
  const s=series[cut.id.slice(4)]
  return s?.time&&s.time<'05:00'?addDays(cut.date,-1):cut.date
}
export const stopLabel=cut=>cut.date==='1000-01-01'?tr('已删除整个系列'):when(cut.after?'保留至':'移除自',stopDay(cut))

export function rangeDialog(item,manual,save,done,back){
  const day=airDate(item),k=groupKey(item),id='plan:'+k
  const existing=manual[id],pauses=existing?.pauses||[]
  modal(tr('暂停一段时间'),`<div class="reading rangePanel">
    <h3>${h(item.title)}</h3>
    <label>${tr('开始日期')}<input id="pauseStart" type="date" value="${day}" required></label>
    <label>${tr('结束日期（含当天）')}<input id="pauseEnd" type="date" min="${day}" value="${day}" required></label>
    <small id="resumeDate"></small></div><footer>${button('back','返回','text')}<span class="spacer"></span>${button('pause','保存','primary')}</footer>`,'seriesScope')
  const start=$('pauseStart'),end=$('pauseEnd')
  const draw=()=>{
    end.min=start.value
    if(end.value<start.value)end.value=start.value
    $('resumeDate').textContent=dateOK(end.value)?when('恢复日期',addDays(end.value,1)):''
  }
  draw()
  start.oninput=end.oninput=draw
  $('modal').querySelector('[data-cmd=back]').onclick=back
  $('modal').querySelector('[data-cmd=pause]').onclick=async()=>{
    if(!start.reportValidity()||!end.reportValidity()||!dateOK(start.value)||!dateOK(end.value))return
    const pair=[start.value,end.value]
    if(pauses.some(([a,b])=>a<=pair[1]&&b>=pair[0]))return toast(tr('日期范围重叠'))
    if(pauses.length>=1000)return toast(tr('保存失败，请重试'))
    if(await save(policyChange(manual,k,item.title,{pauses:[...pauses,pair]}),item.title,manual)){
      done()
      toast(tr('日程已暂停'))
    }
  }
}

export function renewSchedule(master,save,done,manual,others=[]){
  const rule=master.repeat
  const current=scheduledEnd(rule)
  let auto,once
  try{
    auto=extendSchedule(rule,true)
    once=extendSchedule(rule,false)
  }catch{return toast(tr('已达到可排日期上限'))}
  const next=slots(once,addDays(current,1),once.until,3)
  const open=finiteRule(rule,'')
  const upcoming=slots(open,addDays(current,1),'9999-12-30',3)
  const options=[['open','不设结束',upcoming.join(' / '),open],
    ['rolling','每月自动续排',when('自动续排至',horizon(auto)),auto],
    ['month',once.until>monthEnd(current,1)?'续排至下次':'续排一个月',when('截至',once.until)+(next.length?' · '+next.map(d=>d.slice(5)).join(' / '):''),once]]
  const from=addDays(current,1+Number(master.date!==rule.start))
  const warnings=options.map(([,,,repeat])=>{
    const changes=rejoinRetained(manual,{[master.id]:{...master,repeat}})
    const [hit]=timeConflicts([changes[master.id]],others.filter(e=>!Object.hasOwn(changes,e.id)),manual,today(),from)
    return hit?`<small class="renewWarning">${tr('时间重叠')} · ${hit.day} · ${h(hit.other.title)}</small>`:''
  })
  modal(tr('续排'),`<div class="reading scopeOptions"><h3>${h(master.title)}</h3><p>${when('当前排至',current)}</p>
    ${options.map(([id,name,note],i)=>`<button class="scopeOption" data-renew="${id}"><span><b>${tr(name)}</b><small>${h(note)}</small>${warnings[i]}</span>${icon('right',16)}</button>`).join('')}
    <button type="button" class="text" data-dismiss>${tr('返回')}</button></div>`,'seriesScope')
  const root=$('modal')
  root.querySelector('[data-dismiss]').onclick=done
  for(const b of root.querySelectorAll('[data-renew]'))b.onclick=async()=>{
    const repeat=options.find(([k])=>b.dataset.renew===k)[3]
    b.disabled=true
    const changes=rejoinRetained(manual,{[master.id]:{...master,repeat}})
    if(await save(changes,master.title,manual)){done();toast(tr('已更新日程'))}
    else b.disabled=false
  }
}
