import {verifiedPost,authorOK} from './social.js'
import {entryKey,RECENT_MS} from './feed.js'

const matches=(user,p)=>authorOK(user?.screen_name)&&user.screen_name.toLowerCase()===p.handle.toLowerCase()&&
  (!user.id||String(user.id)===p.uid)
const cursorOf=value=>typeof value==='string'&&value.length<2048?value:''

// The post id and date on a repost belong to the original. The service names
// the sharing account separately, including when somebody reposts themselves.
export function profilePage(data,p,observedAt=Date.now(),before=observedAt){
  if(data?.code!==200||!Array.isArray(data.results))throw Error('Profile response')
  const rows=new Map()
  let position=before
  for(const item of data.results){
    const via=item?.reposted_by
    if(!matches(via??item?.author,p)||!authorOK(item?.author?.screen_name))continue
    const t=verifiedPost(item,item.id,{id:p.id,handle:item.author.screen_name})
    if(!t||!(t.text||t.media.length||t.videos.length||t.quote||t.quoteId||t.needsVideo))continue
    if(via){
      t.repostBy=p.handle
      t.observedAt=observedAt
      // A sort hint only. Do not display a synthetic repost time.
      t.orderAt=--position
    }else position=Math.min(position,t.time)
    rows.set(entryKey(t),t)
  }
  if(data.results.length&&!rows.size)throw Error('Profile mismatch')
  return {rows:[...rows.values()],cursor:cursorOf(data.cursor?.bottom),before:position}
}
export async function fetchPage(p,get,{cursor='',before,route=0,now=Date.now()}={}){
  if(!authorOK(p.handle)||!/^\d{1,22}$/.test(p.uid))throw Error('Unknown profile')
  const names=[p.handle,'id:'+p.uid,'id:'+p.uid,p.handle]
  const routes=[...new Set([route,0,1,2,3])]
  let error
  for(const variant of routes){
    const url='https://api.fxtwitter.com/2/profile/'+names[variant]+'/statuses?with_replies='+(variant>=2?'1':'true')+
      (cursor?'&cursor='+encodeURIComponent(cursor):'')
    try{
      const page=profilePage(JSON.parse(await get(url)),p,now,before)
      return {...page,route:variant}
    }catch(e){
      error=e
      if(!/HTTP (404|5\d\d)|Profile response/.test(e.message))break
    }
  }
  throw error
}

// Refreshing an account is always a single head page. Only an explicit
// Load more request may supply the next cursor, owned by the open reader.
export async function latestPage(p,get,previous={},now=Date.now()){
  const page=await fetchPage(p,get,{now,route:previous.route||0})
  const head=page.rows.map(entryKey)
  const prior=previous.head||[]
  const anchor=prior.length?head.indexOf(prior[0]):-1
  let lower=0
  for(let i=page.rows.length-1;i>=0;i--){
    const row=page.rows[i]
    if(!row.repostBy){lower=row.time;continue}
    // A newly inserted repost before the previous first result may share
    // an old original. A later page or a newly discovered name cannot.
    const advanced=i<anchor&&!prior.includes(head[i])&&previous.latest>=now-RECENT_MS
    row.since=advanced?now:lower
  }
  return {rows:page.rows,state:{latest:now,head,cursor:page.cursor,before:page.before,route:page.route}}
}
export async function historyPage(p,get,position={},now=Date.now()){
  const cursor=cursorOf(position?.cursor)
  const before=Number.isFinite(position?.before)?Math.min(now,position.before):now
  const route=[0,1,2,3].includes(position?.route)?position.route:0
  const result=await fetchPage(p,get,{cursor,before,route,now})
  const next=result.cursor&&result.cursor!==cursor&&result.rows.length?
    {cursor:result.cursor,before:result.before,route:result.route}:null
  return {rows:result.rows.map(t=>({...t,historyOnly:true})),next}
}

// A timeline may jump from the first to the third post in a self-reply chain.
// Recover only a referenced ID, and require both its ID and author to match.
export async function recoverChain(p,rows,stored,load,limit=4){
  const seen=new Set([...rows,...stored].filter(t=>!t.repostBy).map(t=>t.id))
  const queue=rows.filter(t=>!t.repostBy)
  const recovered=[]
  for(const t of queue){
    if(limit<=0)break
    if(!t.parentId||seen.has(t.parentId)||t.target?.toLowerCase()!==p.handle.toLowerCase())continue
    seen.add(t.parentId)
    limit--
    const row=await load(p,t.parentId).catch(()=>null)
    if(!row||row.id!==t.parentId||row.member!==p.id||row.repostBy||row.author.toLowerCase()!==p.handle.toLowerCase())continue
    recovered.push(row)
    queue.push(row)
  }
  return recovered
}
