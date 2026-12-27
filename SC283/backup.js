import {selectedWidgets} from './minimal.js'
import {sidebar,readSidebar} from './sidebar.js'
import {cast} from './cast.js'
import {url} from './model.js'
import {calendarFile,readCalendarFile,importRows} from './local-calendar.js'

// Deliberately exclude origins, permissions, media, downloaded posts and local file handles.
const members=new Set(cast.map(p=>p.id))
const schema='sc283/portable/1'
const widgets=['brand','clock','search','pins','upcoming','theme']
const homeKeys=['alerts','minimal','daily','holidays','hidden']
export const calendarKeys=['zone','calendarView','showEstimates','clues']
const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(value,k)).map(k=>[k,value[k]]))
function displayOf(prefs,state){
  return {
    alerts:prefs.alerts??'follow',minimal:!!prefs.minimal,daily:!!prefs.daily,holidays:prefs.holidays!==false,
    hidden:widgets.filter(k=>prefs.hidden?.includes(k)),
    zone:state.zone??'jst',calendarView:state.calendarView??'all',
    showEstimates:state.showEstimates!==false,clues:!!state.clues
  }
}
// Keep this allowlist separate from network switches, browser permissions and device-specific layout.
function readDisplay(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid display settings')
  const display=pick(value,[...homeKeys,...calendarKeys])
  const valid={
    alerts:['follow','all','off'],zone:['local','jst'],calendarView:['all','attending','series','personal']
  }
  for(const [k,v] of Object.entries(display)){
    if(k==='hidden'){
      if(!Array.isArray(v)||v.length>widgets.length||v.some(id=>!widgets.includes(id)))throw Error('Invalid widget')
      display.hidden=[...new Set(v)]
    }else if(valid[k]?!valid[k].includes(v):typeof v!=='boolean')throw Error('Invalid display setting')
  }
  return display
}
export function portable(prefs,manual,state){
  const {lead,following,bookmarks}=prefs
  const {events,edits}=calendarFile(manual)
  return {schema,edits,sidebar:sidebar(prefs),minimalWidgets:selectedWidgets(prefs),lead:lead||null,following,bookmarks:bookmarks.map(({title,url})=>({title,url})),events,
    ...(state?{display:displayOf(prefs,state)}:{})}
}
export function readBackup(data){
  if(data?.schema!==schema||!Array.isArray(data.following)||!Array.isArray(data.bookmarks)||
     data.following.length>members.size||data.following.some(id=>!members.has(id))||
     data.lead!==null&&!members.has(data.lead))throw Error('Invalid backup')
  const following=[...new Set([data.lead,...data.following].filter(Boolean))]
  const bookmarks=data.bookmarks.map(b=>{
    if(typeof b?.title!=='string'||typeof b.url!=='string'||!url(b.url))throw Error('Invalid bookmark')
    return {title:b.title.slice(0,100)||new URL(b.url).hostname,url:url(b.url)}
  })
  const events=readCalendarFile(data)
  return {lead:data.lead,following,bookmarks,events,...(Object.hasOwn(data,'sidebar')?{sidebar:readSidebar(data.sidebar)}:{}),
    ...(Array.isArray(data.minimalWidgets)?{minimalWidgets:selectedWidgets(data)}:{}),
    ...(Object.hasOwn(data,'display')?{display:readDisplay(data.display)}:{})}
}
// Compare only fields replaced by this file. Bookmarks are merged from the latest list at commit.
export function restoreSnapshot(input,current){
  const p=current.prefs
  const keys=['lead','following',...['minimalWidgets','sidebar'].filter(k=>Object.hasOwn(input,k))]
  return {...pick(p,keys),...pick(displayOf(p,current),Object.keys(input.display||{}))}
}
export function restoredSettings(input,current){
  const prefs={...current.prefs,following:input.following,lead:input.lead,bookmarks:[...current.prefs.bookmarks]}
  if(input.minimalWidgets)prefs.minimalWidgets=selectedWidgets(input)
  if(input.sidebar)prefs.sidebar=readSidebar(input.sidebar)
  const display=readDisplay(input.display??{})
  Object.assign(prefs,pick(display,homeKeys))
  const existing=new Set(prefs.bookmarks.map(b=>url(b.url)))
  for(const b of input.bookmarks){
    if(existing.has(b.url))continue
    existing.add(b.url)
    prefs.bookmarks.push(b)
  }
  return {prefs,...pick(display,calendarKeys)}
}
export function restorePatch(input,current){
  return {...restoredSettings(input,current),...importRows(input.events,current)}
}
