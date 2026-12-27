import {RECENT_MS} from './feed.js'
import {profiles} from './cast.js'
import {idOK,authorOK,parseAccount,verifiedPost} from './social.js'

// An author's own search timeline can omit every repost. Check original posts
// once for the whole roster. Only a matching account in the repost list counts.
export const publications=['lantis_imasSC','imassc_official','imas_official','imassc_prism']
const handles=new Map(profiles.map(p=>[p.handle.toLowerCase(),p]))
const day=86400000
export const profileURL=handle=>'https://search.yahoo.co.jp/realtime/search?p='+encodeURIComponent('id:'+handle)+'&ei=UTF-8'
// The set of games, programmes and record labels changes with each performer.
// Reuse public handles from repeated quotes. Never derive a request from a link.
export function relatedPublications(feeds,member){
  const counts=new Map(),known=new Set([...handles.keys(),...publications.map(h=>h.toLowerCase())])
  for(const p of profiles){
    for(const t of (feeds[p.id]||[]).slice(0,30)){
      const author=t.quote?.author
      if(t.repostBy||!authorOK(author)||known.has(author.toLowerCase()))continue
      const key=author.toLowerCase()
      const r=counts.get(key)||{author,n:0,personal:0}
      r.n++
      if(p.id===member)r.personal++
      counts.set(key,r)
    }
  }
  return [...counts.values()].filter(v=>v.n>=2)
    .sort((a,b)=>b.personal-a.personal||b.n-a.n).slice(0,20).map(v=>v.author)
}
export function publicationRows(html,handle){
  return parseAccount(html,{handle,id:'publication'}).filter(t=>!t.repostBy&&t.shares!==0)
}
export function roster(data){
  if(data?.code!==200||!Array.isArray(data.results))throw Error('Invalid repost list')
  const members=new Set()
  for(const row of data.results){
    if(!authorOK(row?.screen_name))continue
    const person=handles.get(row.screen_name.toLowerCase())
    if(person)members.add(person)
  }
  const cursor=data.cursor?.bottom
  return {members,cursor:typeof cursor==='string'&&cursor.length<=2048?cursor:''}
}
export async function listReposts(id,cursor,get){
  if(!idOK(id))throw Error('Invalid ID')
  return roster(JSON.parse(await get('https://api.fxtwitter.com/2/status/'+id+'/reposts'+
    (cursor?'?cursor='+encodeURIComponent(cursor):''))))
}
export function asRepost(t,p,observedAt){
  const {member,repostBy,repostedAt,observedAt:previous,...original}=t
  return {...original,member:p.id,repostBy:p.handle,observedAt,orderAt:t.time}
}
export async function original(author,id,get){
  if(!authorOK(author)||!idOK(id))return
  const data=JSON.parse(await get('https://api.fxtwitter.com/'+author+'/status/'+id))
  return verifiedPost(data.tweet,id,{id:'publication',handle:author})
}
export function planReposts({sources,feeds,history},now,budget){
  const groups=new Map()
  function add(t,rank){
    if(!t||t.repostBy||!idOK(t.id)||!authorOK(t.author)||t.shares===0||now-t.time>RECENT_MS)return
    const prev=history[t.id]
    const age=now-(prev?.at||0)
    const wait=prev?.error?900000:prev?.cursor?180000:prev?.shares!==t.shares?600000:now-t.time<day?1800000:21600000
    if(prev&&age<wait)return
    // Prefer new candidates, without starving subsequent pages or repeat checks.
    const previous=groups.get(t.id)
    if(!previous||previous.rank>rank)groups.set(t.id,{t,rank,prev})
  }
  for(const [i,h] of publications.entries())(sources[h]?.rows||[]).forEach((t,j)=>add(t,j*4+i))
  const related=Object.keys(sources).filter(h=>!publications.includes(h)).sort((a,b)=>sources[b].at-sources[a].at)
  for(const [i,h] of related.entries())(sources[h]?.rows||[]).forEach((t,j)=>add(t,21+i*3+12*j))
  for(const [i,p] of profiles.entries()){
    let j=0
    for(const t of feeds[p.id]||[]){
      if(t.repostBy)continue
      const rank=p.id==='283'?1+4*j:24+i+profiles.length*j
      add(t,rank)
      if(t.quote)add(t.quote,rank+10)
      if(t.parent)add(t.parent,rank+16)
      j++
    }
  }
  const list=[...groups.values()].sort((a,b)=>a.rank-b.rank||b.t.time-a.t.time)
  const known=list.filter(r=>r.prev).sort((a,b)=>a.prev.at-b.prev.at)
  const fresh=list.filter(r=>!r.prev)
  // Reserve two places for deeper originals from busy publishers.
  const depth=fresh.filter(v=>v.rank>=40).sort((a,b)=>b.t.time-a.t.time)
  const regular=fresh.slice(0,Math.max(0,Math.ceil(budget*.75)-2))
  const first=[...regular,...depth.filter(v=>!regular.includes(v)).slice(0,2)]
  return [...first,...known,...fresh.filter(v=>!first.includes(v))].slice(0,budget)
}
export async function checkCandidate({t,prev},now,get){
  const cursor=prev?.cursor||''
  const page=await listReposts(t.id,cursor,get)
  const depth=(prev?.depth||0)+1
  const next=page.cursor&&page.cursor!==cursor&&depth<3?page.cursor:''
  const record={at:now,shares:t.shares,cursor:next,depth:next?depth:0}
  if(!page.members.size)return {record,rows:[]}
  // A failed detail endpoint must not discard the verified relationship.
  const full=t.verified?t:await original(t.author,t.id,get).catch(()=>null)
  const row=full?{...t,...full}:t
  if(full&&t.media?.length&&full.media?.length===t.media.length&&full.media.some((url,i)=>t.media[i]!==url))row.mediaFallback=t.media
  if(full&&!full.media.length&&t.media?.length)row.media=t.media
  return {record,rows:[...page.members].map(p=>asRepost(row,p,now))}
}
