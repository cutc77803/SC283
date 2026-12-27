import {addDays,broadcast,isDay,today} from './model.js'

// All local controls use the date on a Japanese broadcast schedule. Monday
// 27:00 is a Tuesday civil timestamp, but belongs to Monday in this module.
export const airDate=e=>e.airDate||broadcast(e).date
export function monthEnd(d,offset=0){
  const date=new Date(d.slice(0,7)+'-01')
  date.setUTCMonth(date.getUTCMonth()+1+offset,0)
  return date.getUTCFullYear()>=10000?'9999-12-30':date.toISOString().slice(0,10)
}
export function horizon(rule,now=today()){
  if(!rule.rolling)return rule.until||'9999-12-30'
  return [monthEnd(now,1),monthEnd(rule.start),rule.through||''].sort().pop()
}
export function rollingRule(rule,through){
  const r={...rule,rolling:true,count:0,until:''}
  if(through)r.through=through
  return r
}
export function finiteRule(rule,until){
  const {rolling,through,...rest}=rule
  return {...rest,until,count:0}
}

const safeDay=value=>typeof value==='string'&&isDay(value)&&value>='1000-01-01'&&value<='9999-12-30'
export function cleanPolicy(id,policy){
  if(!/^plan:[a-zA-Z0-9._-]{1,100}$/.test(id)||!policy||typeof policy.title!=='string'||!policy.title.trim()||
     !Array.isArray(policy.pauses)||policy.pauses.length>1000||
     policy.listed!=null&&typeof policy.listed!=='boolean'||policy.resumeAfter&&!safeDay(policy.resumeAfter))throw Error('policy')
  const pauses=policy.pauses.map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2||!pair.every(safeDay)||pair[1]<pair[0])throw Error('pause')
    return [...pair]
  }).sort(([a],[b])=>a.localeCompare(b))
  return {id,source:'airing',cast:[],title:policy.title.slice(0,250),listed:!!policy.listed,resumeAfter:policy.resumeAfter||'',pauses}
}
export function policyChange(manual,key,title,patch){
  const id='plan:'+key
  const next=cleanPolicy(id,{pauses:[],...manual[id],title,...patch})
  return {[id]:next.listed||next.resumeAfter||next.pauses.length?next:undefined}
}
export function stopChange(key,title,day,after=false){
  if(!safeDay(day))throw Error('date')
  const id='cut:'+key
  return {[id]:{id,title,date:after?addDays(day,1):day,air:true,after,source:'mute',cast:[]}}
}
export const groupKey=e=>e?.program||e?.originalGroup||((e?.seriesId||e?.repeat||e?.family)&&'user_'+(e.family||e.seriesId||e.id).slice(6))||''
export function blocked(manual,e){
  const k=groupKey(e)
  if(!k||!manual)return false
  const cut=manual['cut:'+k],policy=manual['plan:'+k]
  if(!cut&&!policy)return false
  if(!e.originalGroup&&cut?.source==='mute'&&(cut.air?airDate(e):e.date)>=cut.date)return true
  if(policy?.source!=='airing')return false
  if(policy.listed&&e.forecast)return true
  const d=airDate(e)
  return policy.pauses.some(([from,to])=>d>=from&&d<=to)
}
