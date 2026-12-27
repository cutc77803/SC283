import {blocked} from './airing.js'
import {renderInto} from './markup.js'
import {tr} from './i18n.js'
import {person,cast} from './cast.js'
import {broadcast,escape as h,timeLabel,url} from './model.js'
import {modal,$,db,btn,icon,fmt,toast} from './ui.js'
import {isPlayer} from './track.js'
import {cleanNotice} from './changes.js'
import {lineupDelta} from './lineup.js'
import {jumpTo} from './calendar.js'

const panel=document.createElement('aside')
panel.id='notebook'
panel.setAttribute('aria-live','polite')
panel.hidden=true
document.body.append(panel)
let folded=false,displayed=[],last=''
const names=ids=>ids.map(id=>person[id]?.name).filter(Boolean).join('、')
const stamp=(v,zone)=>{const e=broadcast(v,zone);return e.date+' '+timeLabel(e)}
function position(){
  if(panel.hidden||!panel.offsetWidth)return
  const widgets=[...document.querySelectorAll('.widget:not([hidden]),#dock')].map(b=>b.getBoundingClientRect())
  const w=panel.offsetWidth,H=panel.offsetHeight
  let best=Infinity,where
  for(const x of [innerWidth-w-24,110,Math.round((innerWidth-w)/2)]){
    for(const y of [innerHeight-H-105,100,innerHeight-H-18,18,...widgets.flatMap(r=>[r.bottom+12,r.top-H-12])]){
      if(x<90||x+w>innerWidth||y<8||y+H>innerHeight-8)continue
      let score=0
      for(const r of widgets)score+=Math.max(0,Math.min(x+w,r.right+8)-Math.max(x,r.left-8))*Math.max(0,Math.min(y+H,r.bottom+8)-Math.max(y,r.top-8))
      if(score<best){best=score;where=[x,y]}
    }
  }
  if(best>0&&!panel.classList.contains('mini')&&!panel.dataset.expanded){panel.classList.add('mini');position();return}
  const [x,y]=where||[Math.max(6,innerWidth-w-12),72]
  panel.style.left=x+'px';panel.style.top=y+'px'
}
new ResizeObserver(position).observe(panel)
window.addEventListener('resize',position)

function notices(state){
  return Object.entries(state).flatMap(([key,value])=>{
    if(!key.startsWith('notice:'))return []
    const v=cleanNotice(value)
    return v?[[key,v]]:[]
  })
}
export function remind(state){
  const ids=state.prefs.alerts==='off'?[]:state.prefs.alerts==='all'?cast.map(c=>c.id):state.prefs.following??cast.map(c=>c.id)
  const rows=notices(state).filter(([key,v])=>{
    const e=v.after||v.before
    if(state.manual?.[e.id]===null||blocked(state.manual,e))return false
    return !v?.dismissed&&v?.relevant?.some(id=>ids.includes(id))
  })
    .sort((a,b)=>b[1].at-a[1].at)
  const stampKey=JSON.stringify([ids,state.zone,rows.map(([key])=>key)])
  if(last===stampKey){requestAnimationFrame(position);return}
  last=stampKey
  displayed=rows.map(([key])=>key)
  panel.hidden=!rows.length
  if(!rows.length)return
  panel.classList.toggle('mini',folded)
  const html=entries(rows,ids,state)
  renderInto(panel,'<div class="noticeHead" title="'+fmt(rows[0][1].at)+'">'+icon('calendar',18)+'<b>'+tr('日历更新')+'</b><small>'+rows.length+'</small>'+btn('fold',tr(folded?'展开':'收起'),folded?'down':'up')+btn('dismiss',tr('关闭提醒'),'close')+'</div><div class="notices">'+html.join('')+'</div>')
  panel.onclick=async ev=>{
    const b=ev.target.closest('button,article')
    if(!b)return
    if(b.dataset.cmd==='dismiss'){
      const keys=displayed.slice()
      try{await db.set(Object.fromEntries(keys.map(k=>[k,{...state[k],dismissed:true}])))}
      catch{return toast(tr('保存失败，请重试'))}
      const noticeKeys=Object.keys(state).filter(k=>k.startsWith('notice:'))
      const old=Object.entries(await db.get(noticeKeys)).filter(([,v])=>v?.dismissed)
        .sort((a,b)=>b[1].at-a[1].at).slice(300)
      if(old.length)await db.remove(old.map(([k])=>k))
      return
    }
    if(b.dataset.cmd==='fold'){
      folded=!panel.classList.contains('mini')
      panel.dataset.expanded=folded?'':'yes'
      last='';remind(state);return
    }
    const record=rows[Number(b.dataset.index)]?.[1]
    if(record)jumpTo(record)
  }
  requestAnimationFrame(position)
}
function entries(rows,ids,state,history=false){
  return rows.map(([key,v],i)=>{
    const {before:a,after:b,kind,fields=[]}=v,e=b||a
    const selected=history?v.relevant:v.relevant.filter(id=>ids.includes(id))
    const label={cancel:'场次取消',postponed:'延期待定',resumed:'恢复排期',removed:'已撤下',new:'新增',edit:'内容更新'}[kind]
    const diff=(title,old,now)=>'<div class="delta">'+tr(title)+' · <s>'+h(old||tr('尚未公布'))+'</s> → '+h(now||tr('尚未公布'))+'</div>'
    const changes=[]
    if(fields.includes('time')){
      const from=broadcast(a,state.zone),to=broadcast(b,state.zone)
      if(from.date===to.date)changes.push('<div class="delta">'+from.date+'</div>'+diff('时间调整',timeLabel(from),timeLabel(to)))
      else changes.push(diff('时间调整',stamp(a,state.zone),stamp(b,state.zone)))
    }
    else changes.push('<div class="delta">'+h(stamp(e,state.zone))+'</div>')
    if(fields.includes('place'))changes.push(diff('地点调整',a.place,b.place))
    if(fields.includes('cast')){
      const delta=lineupDelta(a,b)
      const minus=delta.minus.join('、'),plus=delta.plus.join('、')
      changes.push('<div class="delta">'+tr('嘉宾调整')+' · '+h([minus?'− '+minus:'',plus?'+ '+plus:''].filter(Boolean).join('　'))+'</div>')
    }
    if(fields.includes('note'))changes.push(diff('备注',a.note,b.note))
    if(fields.includes('link')){
      const brief=u=>{
        if(!url(u))return ''
        const link=new URL(url(u))
        const id=link.searchParams.get('v')||link.pathname.split('/').filter(Boolean).pop()
        return link.hostname.replace(/^www\./,'')+(id&&isPlayer(u)?' / '+id:'')
      }
      if(isPlayer(b.link))changes.push(diff('直播链接',isPlayer(a.link)?brief(a.link):'',brief(b.link)))
      else changes.push(diff('活动链接',a.link,b.link))
    }
    if(fields.includes('title'))changes.push('<div class="delta"><s>'+h(a.title)+'</s></div>')
    if(!a&&b.place)changes.push('<div class="delta">'+h(b.place)+'</div>')
    const title='<button class="noticeLink" data-index="'+i+'">'+h(e.title)+'</button>'
    const when=history?'<time>'+fmt(v.at)+(v.dismissed?' · '+tr('已关闭'):'')+'</time>':''
    return '<article data-index="'+i+'">'+when+'<div class="people '+(!b?'gone':'')+'"><i style="background:'+(person[selected[0]]?.color||'#526cba')+'"></i>'+tr(label)+' · '+h(names(selected))+'</div><b>'+title+'</b>'+changes.join('')+'</article>'
  })
}
export function historyView(state){
  const rows=notices(state)
    .sort((a,b)=>b[1].at-a[1].at)
  const content=entries(rows,[],state,true).join('')||'<p class="empty">'+tr('暂无变更记录')+'</p>'
  modal(tr('变更历史'),'<div class="reading log">'+content+'</div>','calendarLog')
  $('modal').querySelector('.log').onclick=ev=>{
    const b=ev.target.closest('[data-index]')
    if(b)jumpTo(rows[Number(b.dataset.index)][1])
  }
}
