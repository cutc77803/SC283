import {cast} from './cast.js'

const compact=s=>s.normalize('NFKC').replace(/\s+/g,'')
const members=new Set(cast.map(c=>compact(c.name)))
export function guestNames(value){
  const names=Array.isArray(value)?value:typeof value==='string'?value.split(/[、,，;；\n]+/):[]
  const result=new Map()
  for(const v of names){
    if(typeof v!=='string')continue
    const name=v.trim().slice(0,100),key=compact(name)
    if(key&&!members.has(key)&&!result.has(key))result.set(key,name)
    if(result.size>=500)break
  }
  return [...result.values()]
}
export function ordered(ids,selected){
  return [...new Set(ids)].sort((a,b)=>Number(selected.includes(b))-Number(selected.includes(a)))
}
const norm=s=>compact(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const token=e=>{
  const m=(e.link||'').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|live\/)|nicovideo\.jp\/watch\/|eventernote\.com\/events\/)([\w-]+)/)
  return m?.[1]
}
function same(a,b){
  if(a.id===b.id||a.aliases?.includes(b.id)||b.aliases?.includes(a.id))return true
  if(a.time&&b.time&&a.time!==b.time)return false
  if(token(a)&&token(a)===token(b))return true
  const x=norm(a.title),y=norm(b.title)
  const shared=a.cast.some(id=>b.cast.includes(id))
  if(x&&x===y)return shared||!!a.time&&a.time===b.time&&norm(a.place)===norm(b.place)
  if(!shared||!a.time||!b.time)return false
  if(/シャニスマス/.test(x)&&/シャニスマス/.test(y))return true
  if(a.source===b.source||a.program&&b.program)return false
  const [short,long]=x.length<=y.length?[x,y]:[y,x]
  if(short.length<8||!long.includes(short))return false
  return !/アフター|前半|後半|昼公演|夜公演|第[12]部|day[12]/.test(long.replace(short,''))
}
const rank=e=>e.forecast?0:({official:6,program:5,radio:4,community:3,shared:2,clue:1}[e.source]||0)
function merge(a,b,manual){
  const [first,other]=rank(a)>=rank(b)?[a,b]:[b,a]
  const ids=[first.id,other.id,...first.aliases||[],...other.aliases||[]]
  const id=ids.find(k=>manual[k])||ids.find(k=>Object.hasOwn(manual,k))||first.id
  const row={...first,id,aliases:[...new Set(ids.filter(k=>k!==id))]}
  for(const key of ['time','end','place','link','short','tags','note','program'])if(!row[key]&&other[key])row[key]=other[key]
  if(first.source==='official'&&other.program&&other.link&&first.link!==other.link){
    row.info=first.link;row.link=other.link
    if(row.note===row.link)row.note=''
  }
  if(!other.forecast&&other.source!=='clue'){
    row.cast=[...new Set([...first.cast,...other.cast])]
    row.guests=guestNames([...first.guests||[],...other.guests||[]])
  }
  return row
}
export function dedupe(events,manual={}){
  const byDay=new Map(),result=[]
  for(const e of events){
    if(e.source==='personal'||e.celebrant){result.push(e);continue}
    if(!byDay.has(e.date))byDay.set(e.date,[])
    const indices=byDay.get(e.date)
    const i=indices.find(j=>same(e,result[j]))
    if(i===undefined)indices.push(result.push(e)-1)
    else result[i]=merge(result[i],e,manual)
  }
  return result
}
