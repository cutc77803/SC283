import {profiles} from './cast.js'

const all=profiles.map(p=>p.id)
export const columns=['visible','dots']
export function sidebar(prefs){
  const selected=key=>Array.isArray(prefs.sidebar?.[key])?all.filter(id=>prefs.sidebar[key].includes(id)):all.slice()
  return {visible:selected('visible'),dots:selected('dots')}
}
export function readSidebar(value){
  if(!value||columns.some(key=>!Array.isArray(value[key])||value[key].length>all.length||value[key].some(id=>!all.includes(id))))throw Error('Invalid sidebar')
  return sidebar({sidebar:value})
}
export function reminders(prefs){
  const {visible,dots}=sidebar(prefs)
  return new Set(visible.filter(id=>dots.includes(id)))
}
