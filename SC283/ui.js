import {renderInto} from './markup.js'
import {api} from './platform.js'
import {tr,locale,lang} from './i18n.js'
import {escape as esc} from './model.js'
export const $=id=>document.getElementById(id)
const paths={
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  collapse:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  calendar:'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M3 10h18M8 2v5m8-5v5M8 14h1m6 0h1m-8 4h1m6 0h1',
  layout:'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM3 9h18M10 9v12',
  settings:'M9 3l.6-1h4.8l.6 2 2 1 2-.5 2.4 4-1.4 2v3l1.4 2-2.4 4-2-.5-2 1-.6 2H9.6L9 20l-2-1-2 .5-2.4-4 1.4-2v-3l-1.4-2 2.4-4L7 5l2-1z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  plus:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18 18 6',check:'m4 12 5 5L20 6',
  left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',down:'m5 9 7 7 7-7',up:'m5 15 7-7 7 7',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',arrow:'M4 12h16m-7-7 7 7-7 7',
  link:'M14 3h7v7M21 3 10 14M10 5H5Q3 5 3 7v12q0 2 2 2h12q2 0 2-2v-5',
  refresh:'M21 4v6h-6M3 20v-6h6M4 8a9 9 0 0 1 16-1l1 3M3 14l1 3a9 9 0 0 0 16-1',
  edit:'M14 5l5 5m-16 11 6-1L21 8a2 2 0 0 0 0-3l-2-2a2 2 0 0 0-3 0L4 15z',
  pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l6-6 3 3 3-2 6 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  resize:'M20 5 5 20m15-7-7 7',star:'M12 2Q12 12 22 12 12 12 12 22 12 12 2 12 12 12 12 2Z',
  x:'M4 3h5l12 18h-5zM20 3l-6.7 7.55M4 21l6.7-7.55',
  save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  trash:'M4 6h16M9 3h6M6 6l1 15h10l1-15M10 10v7m4-7v7',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  filter:'M3 7h9m4 0h5M3 17h5m4 0h9M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0'
}
export const icon=(n,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`
export const btn=(key,label,ico,cls='icon',inner='')=>`<button type="button" class="${cls}" data-cmd="${key}" title="${esc(label)}" aria-label="${esc(label)}">${ico?icon(ico):''}${inner}</button>`
export const portrait=(p,cls='')=>`<img class="face ${cls}" style="--c:${p.color}" src="${p.img}" alt="${p.idol}" draggable="false">`
export const fmt=d=>d?new Date(d).toLocaleString(locale,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):tr('尚未更新')
let timer
export function toast(txt){
  $('toast').textContent=txt
  $('toast').hidden=false
  if($('modal').open)$('modal').append($('toast'))
  else document.body.append($('toast'))
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3600)
}
export function modal(title,inner,cls='') {
  const d=$('modal')
  if(d.contains($('toast')))document.body.append($('toast'))
  d.className=cls
  renderInto(d,`<header><h2>${esc(title)}</h2>${btn('close',tr('关闭'),'close')}</header>`+inner)
  d.querySelector('[data-cmd=close]').onclick=()=>d.close()
  if(!d.open)d.showModal()
  d.scrollTop=0
  d.querySelector('[autofocus]')?.focus()
}
export const db=api.storage.local
export const send=(type,id)=>api.runtime.sendMessage({type,id}).then(r=>{if(r?.error)throw Error(r.error);return r})
export function download(data,name,type='application/json'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type}))
  a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
