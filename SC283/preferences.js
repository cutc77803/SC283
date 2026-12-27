import {tr} from './i18n.js'
import {db,toast} from './ui.js'

// Calendar display preferences are separate storage keys but move in the
// same transaction as the home preferences when restoring a backup.
export const saveDisplay=patch=>navigator.locks.request('sc283-prefs',()=>db.set(patch))

// Three-way merge. Arrays (e.g. ordered bookmarks) are a single field.
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)
export function merge(base,edited,current){
  if(JSON.stringify(base)===JSON.stringify(edited))return current
  if(!object(edited)||base&&!object(base))return edited
  const result={...current}
  for(const key of new Set([...Object.keys(base||{}),...Object.keys(edited)])){
    if(!Object.hasOwn(edited,key))delete result[key]
    else result[key]=merge(base?.[key],edited[key],current?.[key])
  }
  return result
}
export function preferences(state){
  let base=structuredClone(state.prefs),pending=0
  function adopt(value){
    const next=merge(base,state.prefs,value)
    for(const key in state.prefs)if(!(key in next))delete state.prefs[key]
    Object.assign(state.prefs,structuredClone(next))
    base=structuredClone(value)
  }
  state.receive=value=>{
    if(!pending)adopt(value)
    return state.prefs
  }
  state.save=async()=>{
    const before=base,after=structuredClone(state.prefs)
    base=after
    pending++
    let ok=true
    try{
      await navigator.locks.request('sc283-prefs',async()=>{
        const {prefs}=await db.get('prefs')
        await db.set({prefs:merge(before,after,prefs||before)})
      })
    }catch{
      ok=false
      toast(tr('保存失败，请重试'))
    }finally{
      if(!--pending){
        const snapshot=base
        const saved=await db.get('prefs').catch(()=>null)
        if(saved?.prefs&&!pending&&base===snapshot){
          const changed=JSON.stringify(snapshot)!==JSON.stringify(saved.prefs)
          adopt(saved.prefs)
          if(changed)state.redraw?.()
        }
      }
    }
    return ok
  }
}
