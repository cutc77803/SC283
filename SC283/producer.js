import {minimalPanel,bindMinimal,selectedWidgets} from './minimal.js'
import {cast} from './cast.js'
import {region,tr} from './i18n.js'
import {$,btn,modal,portrait} from './ui.js'

const all=cast.map(p=>p.id)
export const languages='<option value="zh">简体中文</option><option value="ja">日本語</option><option value="en">English (US)</option><option value="en-AU">English (Australia)</option>'
const modes=['极简模式','日常模式','制作人模式']
const tips=['自选组件','增加书签和近期出演','全部组件与成员动态']
const modesHTML=()=>'<div class="modes">'+modes.map((m,i)=>`<button data-mode="${i}"><b>${tr(m)}</b><small>${tr(tips[i])}</small></button>`).join('')+'</div>'
export function peopleHTML(){
  return `<div class="peopleEdit">
    <label class="row"><b>${tr('主担当')}</b><select id="lead"><option value="">${tr('暂不指定')}</option>${cast.map(p=>`<option value="${p.id}">${p.idol} · ${p.name}</option>`).join('')}</select></label>
    <div class="row"><b id="followCount"></b><span class="spacer"></span><button class="text" id="onlyLead">${tr('仅主担当')}</button><button class="text" id="followAll">${tr('全选')}</button><button class="text" id="followNone">${tr('清空')}</button></div>
    <div class="peopleGrid">${cast.map(p=>`<button style="--support:${p.color}" data-follow="${p.id}" title="${p.unit} · ${p.name}">${portrait(p)}<span>${p.idol}</span></button>`).join('')}</div>
    <label class="row">${tr('变更提醒')}<select id="alerts"><option value="follow">${tr('我的关注')}</option><option value="all">${tr('全部成员')}</option><option value="off">${tr('关闭')}</option></select></label>
    <label class="row"><input id="useWall" type="checkbox">${tr('同时切换到主担当壁纸')}</label>
  </div>`
}
function bindPeople(draft){
  const lead=$('lead'),alerts=$('alerts'),wall=$('useWall')
  lead.value=draft.lead||''
  alerts.value=draft.alerts
  const chosen=new Set(draft.following)
  const buttons=[...document.querySelectorAll('[data-follow]')]
  function sync(){
    if(lead.value)chosen.add(lead.value)
    $('onlyLead').hidden=!lead.value
    wall.disabled=!lead.value
    wall.checked=!!lead.value&&draft.useWall
    draft.lead=lead.value||null
    draft.following=all.filter(id=>chosen.has(id))
    $('followCount').textContent=tr('我的关注')+' · '+chosen.size+' / 28'
    buttons.forEach(b=>{
      b.setAttribute('aria-pressed',chosen.has(b.dataset.follow))
      b.classList.toggle('lead',lead.value===b.dataset.follow)
    })
  }
  lead.onchange=sync
  alerts.onchange=()=>draft.alerts=alerts.value
  wall.onchange=()=>draft.useWall=wall.checked
  $('onlyLead').onclick=()=>{chosen.clear();sync()}
  $('followAll').onclick=()=>{all.forEach(id=>chosen.add(id));sync()}
  $('followNone').onclick=()=>{lead.value='';chosen.clear();sync()}
  buttons.forEach(b=>b.onclick=()=>{
    const id=b.dataset.follow
    if(chosen.has(id)){chosen.delete(id);if(lead.value===id)lead.value=''}
    else chosen.add(id)
    sync()
  })
  sync()
}
function draftOf(p,first=false){
  return {lead:p.lead,following:[...p.following],alerts:p.alerts,useWall:first,mode:2,minimalWidgets:selectedWidgets(p)}
}
async function commit(state,draft,mode=false){
  const {lead,following,alerts,useWall}=draft,p=state.prefs
  Object.assign(p,{lead,following,alerts,introDone:true})
  if(useWall&&lead){p.theme=lead;p.custom=null}
  if(mode){
    p.minimalWidgets=draft.minimalWidgets
    p.minimal=draft.mode===0
    p.daily=draft.mode===1
  }
  if(!await state.save())return
  state.redraw()
  $('modal').close()
}
export function bindProducer(state){
  const draft=draftOf(state.prefs)
  bindPeople(draft)
  $('savePeople').onclick=()=>commit(state,draft)
  $('showIntro').onclick=()=>welcome(state,true)
}
export function welcome(state,replay=false){
  const draft=draftOf(state.prefs,!replay)
  draft.mode=state.prefs.minimal?0:state.prefs.daily?1:2
  const d=$('modal')
  function skip(){
    state.prefs.introDone=true
    state.save()
    d.close()
  }
  function step(n){
    const titles=['欢迎使用制作人手帐','我的担当','选择主页模式']
    const body=n===0?`<div class="intro"><img src="shinymasu/シャニマス-title.png" alt="283"><p>${tr('在新标签页查看喜欢的偶像、声优动态和出演日程。')}</p>
      <label>语言 / 言語 / Language　<select id="introLang">${languages}</select></label></div>
      `:n===1?peopleHTML():modesHTML()+minimalPanel()
    modal(tr(titles[n]),`<div class="reading settings">${body}</div>
      <footer><button class="text" id="skip">${tr('跳过')}</button><span class="spacer"></span><small>${n+1} / 3</small>
      ${n?btn('prev',tr('上一步'),'left','soft',tr('上一步')):''}
      <button class="primary" id="continue">${tr(n===2?'完成':'下一步')}</button></footer>`,'config onboarding')
    $('skip').onclick=d.querySelector('[data-cmd=close]').onclick=skip
    d.oncancel=e=>{e.preventDefault();skip()}
    if(n===0){
      $('introLang').value=region
      $('introLang').onchange=e=>{
        localStorage.setItem('sc283Language',e.target.value)
        sessionStorage.intro='1'
        location.reload()
      }
    }
    if(n===1)bindPeople(draft)
    if(n===2){
      const buttons=d.querySelectorAll('[data-mode]')
      const panel=bindMinimal(draft)
      const select=i=>{panel.hidden=i!==0;draft.mode=i;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j))}
      buttons.forEach((b,i)=>b.onclick=()=>select(i))
      select(draft.mode)
    }
    if(n)d.querySelector('[data-cmd=prev]').onclick=()=>step(n-1)
    $('continue').onclick=()=>n===2?commit(state,draft,true):step(n+1)
  }
  d.addEventListener('close',()=>d.oncancel=null,{once:true})
  step(0)
  sessionStorage.removeItem('intro')
}
