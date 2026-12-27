import {prepareImport,importPlan,commitImport} from './calendar-import.js'
import {tr} from './i18n.js'
import {ruleLabel} from './recurrence.js'
import {person} from './cast.js'
import {broadcast,timeLabel,escape as h} from './model.js'
import {renderInto} from './markup.js'
import {$,db,modal,toast,icon} from './ui.js'

const labels={keep:'保留本机',replace:'使用备份',merge:'补入缺少的日期',copy:'另存副本'}
function describe(e){
  if(!e)return tr('已隐藏')
  if(e.source==='mute')return tr('此次及以后')+' · '+e.date+' · '+tr('已隐藏')
  if(e.source==='airing')return [e.listed&&tr('仅已公布'),...e.pauses.map(p=>tr('暂停')+' '+p.join(' – ')),e.resumeAfter].filter(Boolean).join(' · ')
  const day=broadcast(e)
  return [e.from||day.date,timeLabel(day),e.repeat&&ruleLabel(e.repeat),e.place,
    e.attending&&tr('计划参加'),e.leadMinutes&&tr('提前 {n} 分钟').replace('{n}',e.leadMinutes),
    [...e.cast||[]].map(id=>person[id]?.name).join('、'),e.guests?.join('、'),e.short,e.tags,e.note,e.link].filter(Boolean).join(' · ')
}
function column(side,items){
  return `<div><small>${tr(side)}</small>${Object.entries(items).map(([id,e])=>{
    const changes=Object.entries(e?.exceptions||{})
    return `<div><b>${h(e?.title||id)}</b><span>${h(describe(e))}</span>${changes.length?
      `<details><summary>${tr('单次调整')} · ${changes.length}</summary>${changes.map(([d,v])=>
        `<span>${h(d)} · ${v?h(v.title+' · '+describe(v)):tr('已跳过')}</span>`).join('')}</details>`:''}</div>`
  }).join('')}</div>`
}
const failed=err=>toast(tr(err.message==='stale'?'导入期间日程已更改，请重新选择文件':
  err.message==='stalePrefs'?'导入期间设置已更改，请重新选择文件':'保存失败，请重试'))
async function save(review,selected,portable,done){
  const plan=importPlan(review,selected,tr('备份导入'))
  if(!plan.changes.length&&!portable)return toast(tr('没有可新增的日程'))
  const replaced=review.conflicts.reduce((n,g,i)=>n+(selected[i]==='replace'?Object.keys(g.choices.replace).filter(k=>Object.hasOwn(g.local,k)).length:0),0)
  const messages=[]
  if(portable){
    messages.push(tr('我的关注')+' '+portable.following.length+' · '+tr('书签')+' '+portable.bookmarks.length+' · '+tr('个人日程')+' '+plan.changes.length,
      tr('恢复备份中的担当、关注、侧栏及极简设置，合并书签与活动？'))
    if(portable.display)messages.push(tr('将同时恢复备份中的主页模式、组件显隐、提醒和日历显示偏好。'))
    messages.push(tr('只可撤销日程改动'))
  }else if(!review.conflicts.length)messages.push(tr('导入 {n} 条日程和修改？保留本机已有记录。').replace('{n}',plan.changes.length))
  if(replaced&&selected.includes('replace'))messages.push(tr('将用备份替换 {n} 项本机记录，继续吗？').replace('{n}',replaced))
  if(messages.length&&!confirm(messages.join('\n')))return
  const commit=()=>commitImport(db,review,plan,portable)
  await navigator.locks.request('sc283-local-calendar',()=>portable?navigator.locks.request('sc283-prefs',commit):commit())
  done?.()
  toast(tr('备份已导入'))
}

export async function showImport(rows,portable,source,back){
  try{
    const review=await prepareImport(db,rows,portable)
    if(!source.isConnected||!$('modal').open)return
    const {conflicts,additions,same}=review
    if(!conflicts.length)return await save(review,[],portable)
    const selected=conflicts.map(()=>'keep')
    const size=10
    let start=0
    modal(tr('核对日程'),`<div class="plannerHead">
      <b>${tr('新增')} ${Object.keys(additions).length} · ${tr('相同')} ${same} · ${tr('日程冲突')} ${conflicts.length}</b>
      <div><button type="button" id="keepAll" class="text">${tr('全部保留本机')}</button>
      <button type="button" id="useAll" class="text">${tr('全部使用备份')}</button></div></div>
      <div class="reading" id="compareRows"></div>
      <footer><button id="cancelImport" class="text">${tr('取消')}</button><span class="spacer"></span>
      ${conflicts.length>size?`<button id="olderConflicts" class="icon" aria-label="${tr('上一页')}">${icon('left',17)}</button><small id="pageNo"></small><button id="moreConflicts" class="icon" aria-label="${tr('下一页')}">${icon('right',17)}</button>`:''}
      <button class="primary" id="acceptImport">${tr('导入')}</button></footer>`,'manageDialog importDialog')
    const root=$('compareRows'),apply=$('acceptImport')
    function sync(){
      const changes=selected.filter(k=>k!=='keep').length+Object.keys(additions).length
      apply.disabled=!portable&&!changes
      apply.textContent=tr('导入')+(changes?' ('+changes+')':'')
    }
    function draw(){
      renderInto(root,conflicts.slice(start,start+size).map((group,n)=>{
        const i=start+n
        return `<article class="compareRow"><div class="comparePair">${column('本机',group.local)}${column('备份',group.incoming)}</div>
          <select aria-label="${tr('核对日程')} ${i+1}" data-choice="${i}">${Object.keys(group.choices).map(k=>
            `<option value="${k}" ${selected[i]===k?'selected':''}>${tr(labels[k])}</option>`).join('')}</select></article>`
      }).join(''))
      if($('pageNo')){
        $('pageNo').textContent=(1+start/size)+' / '+Math.ceil(conflicts.length/size)
        $('olderConflicts').disabled=!start
        $('moreConflicts').disabled=start+size>=conflicts.length
      }
      root.scrollTop=0
      sync()
    }
    if($('pageNo')){
      $('olderConflicts').onclick=()=>{start-=size;draw()}
      $('moreConflicts').onclick=()=>{start+=size;draw()}
    }
    root.onchange=e=>{if(e.target.matches('[data-choice]')){selected[+e.target.dataset.choice]=e.target.value;sync()}}
    $('keepAll').onclick=()=>{selected.fill('keep');draw()}
    $('useAll').onclick=()=>{selected.fill('replace');draw()}
    $('cancelImport').onclick=back
    apply.onclick=async()=>{
      apply.disabled=true
      try{await save(review,selected,portable,()=>{if(apply.isConnected&&$('modal').open)back()})}
      catch(err){failed(err)}
      finally{if(apply.isConnected)sync()}
    }
    draw()
  }catch(err){failed(err)}
}
