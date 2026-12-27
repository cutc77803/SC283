// A post may also be shared by one or several members. The status ID always
// belongs to the original author. Never use it as the time of a repost.
export const entryKey=t=>(t.repostBy?'r:':'p:')+t.id
export const activity=t=>t.repostedAt||t.orderAt||t.observedAt||t.time
export const newest=(a,b)=>activity(b)-activity(a)||b.id.length-a.id.length||b.id.localeCompare(a.id)
export const kinds=t=>t.repostBy?['repost']:[
  ...(t.parentId||t.replyTo||t.parent?['reply']:[]),
  ...(t.quote||t.quoteId||t.isQuote?['quote']:[]),
  ...(!t.parentId&&!t.replyTo&&!t.parent&&!t.quote&&!t.quoteId&&!t.isQuote?['original']:[])
]
export const hasMedia=t=>[t,t.parent,t.quote].some(x=>x&&(x.media?.length||x.videos?.length||x.needsVideo))
export function matchesPost(t,kind,q='',profile){
  if(kind!=='all'&&!(kind==='media'?hasMedia(t):kinds(t).includes(kind)))return false
  if(!q)return true
  const text=[profile?.name,profile?.idol,profile?.unit,t.repostBy,t.target,t.replyTo,...[t,t.parent,t.quote].flatMap(x=>[x?.author?'@'+x.author:'',x?.text])].join(' ')
  return text.normalize('NFKC').toLowerCase().includes(q.normalize('NFKC').toLowerCase())
}
export const PAGE_SIZE=30
export const RECENT_MS=7*86400000
// A lookup timestamp is not proof of recent activity. An actual repost time
// or a confirmed position in the account's timeline may advance this bound.
export const noticeTime=t=>t.repostBy?(t.repostedAt||Math.max(t.since||0,t.time||0)):t.time
export const isRecent=(t,now=Date.now())=>!t.historyOnly&&noticeTime(t)>=now-RECENT_MS

export function unread(t,read){
  if(!t||t.historyOnly)return false
  if(read?.through){
    return noticeTime(t)>read.through&&!read.keys.includes(entryKey(t))
  }
  if(Array.isArray(read))return !read.includes(entryKey(t))
  if(!read||t.repostBy)return true
  const id=String(read)
  return t.id.length>id.length||t.id.length===id.length&&t.id>id
}
export function markRead(list,previous,keys,through=0){
  const seen=new Set(keys)
  const entries=list.filter(t=>seen.has(entryKey(t))||!unread(t,previous)).map(entryKey)
  const cutoff=Math.max(through,previous?.through||0)
  return cutoff?{through:cutoff,keys:entries}:entries
}
// Pre-2.24 saved no click time. Only infer a boundary when the whole account
// was read and never use today's time to silently discard later activity.
export function upgradeRead(rows,read){
  if(!Array.isArray(read)||!rows.length||rows.some(t=>unread(t,read)))return read
  return markRead(rows,read,[],Math.max(...rows.map(noticeTime)))
}
export function mergePost(old,t){
  if(!old||old.author?.toLowerCase()!==t.author?.toLowerCase())return t
  const row={...old,...t}
  const preferOld=(old.verified&&!t.verified)||(old.fromX&&!t.fromX&&!t.verified)
  if(!t.text||preferOld&&old.text||t.truncated&&old.text&&!old.truncated)row.text=old.text||t.text
  if(old.observedAt)row.observedAt=old.observedAt
  if(old.orderAt)row.orderAt=old.orderAt
  if(old.since)row.since=old.since
  if(old.verified||t.verified){row.verified=true;row.truncated=false}
  for(const key of ['media','videos']){
    if(old[key]?.length&&(preferOld||!t[key]?.length))row[key]=old[key]
  }
  if(row.videos?.length)row.needsVideo=false
  for(const key of ['quote','parent']){
    const id=t[key]?.id||t[key+'Id']
    if(!t[key]&&old[key]&&(!id||id===old[key].id))row[key]=old[key]
    else if(t[key]?.id&&old[key]?.id===t[key].id)row[key]=mergePost(old[key],t[key])
    else if(id&&old[key]&&id!==old[key].id&&!t[key])delete row[key]
  }
  if(row.quote||old.checkQuote===false&&old.verified)row.checkQuote=false
  return row
}
// Keep infrequent activity discoverable even on prolific accounts.
function retain(sorted,cap){
  if(sorted.length<=cap||cap<12)return sorted.slice(0,cap)
  const keep=new Set(),n=Math.min(10,Math.floor(cap/5))
  for(const kind of ['repost','reply','quote','original']){
    for(const t of sorted.filter(x=>kinds(x).includes(kind)).slice(0,n))keep.add(t)
  }
  for(const t of sorted){if(keep.size>=cap)break;keep.add(t)}
  return sorted.filter(t=>keep.has(t))
}
export function combine(old,list,cap=60){
  const next={...old},groups=new Map()
  for(const t of list){
    if(!t?.member)continue
    if(!groups.has(t.member))groups.set(t.member,new Map((old[t.member]||[]).map(r=>[entryKey(r),r])))
    const group=groups.get(t.member),k=entryKey(t)
    group.set(k,mergePost(group.get(k),t))
  }
  for(const [member,group] of groups)next[member]=retain([...group.values()].sort(newest),cap)
  return attachParents(next)
}
// A parent may already be present in another member's timeline or in an
// earlier page. Copy just the visible content to bound depth and prevent cycles.
export function attachParents(feeds){
  const available=new Map()
  for(const rows of Object.values(feeds)){
    for(const t of rows)if(t.verified&&t.author&&t.id&&(t.text||t.media?.length||t.videos?.length))available.set(t.id,t)
  }
  const next={...feeds}
  for(const [member,rows] of Object.entries(feeds)){
    for(let i=0;i<rows.length;i++){
      const t=rows[i]
      if(t.parent||!t.parentId||t.id===t.parentId)continue
      const source=available.get(t.parentId)
      if(!source||t.target&&source.author.toLowerCase()!==t.target.toLowerCase())continue
      const {id,author,time,text,media,videos,needsVideo}=source
      if(next[member]===rows)next[member]=rows.slice()
      next[member][i]={...t,target:author,parent:{id,author,time,text,media,videos,needsVideo,verified:true}}
    }
  }
  return next
}
// Bound untrusted media URLs and long texts globally, retaining the newest
// entry of every account before filling remaining space by recency.
export function fitCache(feeds,bytes){
  const encode=new TextEncoder()
  if(encode.encode(JSON.stringify(feeds)).length<=bytes)return feeds
  const result={},rest=[]
  let left=bytes-2048
  for(const [id,rows] of Object.entries(feeds)){
    result[id]=rows.slice(0,1)
    left-=encode.encode(JSON.stringify(result[id])).length
    rest.push(...rows.slice(1))
  }
  for(const t of rest.sort(newest)){
    const cost=encode.encode(JSON.stringify(t)).length+1
    if(left>=cost){result[t.member].push(t);left-=cost}
  }
  return result
}
