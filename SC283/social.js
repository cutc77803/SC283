import {mergePost} from './feed.js'

export const idOK=id=>typeof id==='string'&&/^\d{12,22}$/.test(id)
export const authorOK=name=>typeof name==='string'&&/^\w{1,15}$/.test(name)
const same=(a,b)=>authorOK(a)&&authorOK(b)&&a.toLowerCase()===b.toLowerCase()
const array=v=>Array.isArray(v)?v:[]
export const image=s=>typeof s==='string'&&s.length<4096&&/^https:\/\/(?:pbs\.twimg\.com|rts-pctr\.c\.yimg\.jp)\//.test(s)
export const movie=s=>typeof s==='string'&&s.length<4096&&/^https:\/\/video\.twimg\.com\/[^?#]+\.mp4(?:\?|$)/i.test(s)
export function statusLink(value){
  try{
    const u=new URL(value)
    if(u.protocol!=='https:'||u.port||u.username||u.password||! /^(?:(?:www|mobile)\.)?(?:x|twitter)\.com$/.test(u.hostname))return
    const m=u.pathname.match(/^\/(\w{1,15}|i\/web)\/status(?:es)?\/(\d{12,22})(?:\/(?:video|photo)\/[1-4])?\/?$/i)
    if(m)return {author:['i','i/web'].includes(m[1])?'':m[1],id:m[2]}
  }catch{}
}
function content(r){
  const author=r?.screenName||r?.author?.screen_name
  if(!authorOK(author)||!idOK(r.id))return
  const time=Number(r.createdAt||r.created_timestamp)*1000||Date.parse(r.created_at)
  if(!Number.isFinite(time)||time<=0||time>Date.now()+3600000)return
  const list=array(r.media)
  const media=[...list.filter(m=>m?.type==='image').map(m=>m.item?.mediaUrl),...array(r.media?.photos).map(m=>m?.url)].filter(image).slice(0,4)
  const videos=array(r.media?.videos).map(m=>m?.url).filter(movie).slice(0,4)
  const needsVideo=!videos.length&&(list.some(m=>['video','animated_gif'].includes(m?.type))||!!r.media?.videos?.length)
  let text=String(r.text??r.displayTextBody??r.displayText??'').replace(/\t(?:START|END)\t/g,'')
  for(const m of list)if(m?.item?.url&&(media.length||needsVideo))text=text.replace(m.item.url,'')
  for(const u of array(r.urls))if(u?.url&&typeof u.expandedUrl==='string')text=text.replaceAll(u.url,u.expandedUrl)
  const shares=r.rtCount??r.retweets??r.reposts
  return {author,id:r.id,...(Number.isSafeInteger(shares)&&shares>=0?{shares}:{}),text:text.trim().slice(0,10000),time,media,videos,needsVideo}
}
function relations(r,post){
  const quote=content(r.quotedTweet||r.quote)
  if(quote&&quote.id!==post.id){
    post.quote=quote
    post.checkQuote=false
    for(const u of array(r.urls))if(statusLink(u?.expandedUrl)?.id===quote.id)post.text=post.text.replace(u.expandedUrl,'').trim()
  }else if(idOK(r.quoted_status_id_str||r.quotedTweet?.id)){
    post.quoteId=r.quoted_status_id_str||r.quotedTweet.id
    post.checkQuote=true
  }else if(array(r.urls).some(u=>statusLink(u?.expandedUrl)))post.checkQuote=true
  const parentId=r.inReplyTo||r.replying_to_status||r.replying_to?.status_id||r.replying_to?.status
  if(idOK(parentId)&&parentId!==post.id){
    post.parentId=parentId
    const target=r.replying_to?.screen_name||r.replying_to||r.replyMentions?.[0]
    if(authorOK(target))post.target=target
  }
  return post
}
export function entriesOf(html){
  const raw=html.match(/<script\b[^>]*\bid\s*=\s*["']__NEXT_DATA__["'][^>]*>([\s\S]+?)<\/script>/i)?.[1]
  if(!raw)throw Error('Yahoo layout')
  const page=JSON.parse(raw).props?.pageProps?.pageData
  if(!Array.isArray(page?.timeline?.entry)||page.searchError===true)throw Error('Yahoo timeline')
  // Yahoo extracts the featured item from the regular 39-item timeline.
  const rows=page.timeline.entry.filter(r=>r&&idOK(r.id))
  const best=page.bestTweet
  if(idOK(best?.id)&&!rows.some(r=>r.id===best.id))rows.push(best)
  return rows
}
export function parseAccount(html,p){
  const entries=entriesOf(html)
  const byId=new Map(entries.map(r=>[r.id,content(r)]))
  const rows=[]
  for(const r of entries){
    const wrapper=byId.get(r.id)
    if(!wrapper||!same(wrapper.author,p.handle))continue
    const nested=r.retweetedTweet||r.retweeted_status
    const t=nested?content(nested):wrapper
    if(!t)continue
    const post=relations(nested||r,{...t,member:p.id,version:4})
    if(nested)Object.assign(post,{repostBy:p.handle,repostedAt:wrapper.time})
    const parent=byId.get(post.parentId)
    if(parent&&(!post.target||same(parent.author,post.target)))post.parent=parent
    if(post.text||post.media.length||post.needsVideo||post.quote||post.quoteId)rows.push(post)
  }
  return rows.sort((a,b)=>(b.repostedAt||b.time)-(a.repostedAt||a.time)).slice(0,60)
}
export function verifiedPost(r,id,p){
  const t=content(r)
  if(!t||t.id!==id||!same(t.author,p.handle))return
  return relations(r,{...t,member:p.id,version:4,verified:true,checkQuote:false})
}
export function needsDetail(t){
  return !!(t.checkQuote||t.quoteId&&!t.quote||t.needsVideo||t.quote?.needsVideo||t.parent?.needsVideo||
    t.parentId&&!t.parent||!t.verified&&(t.truncated||t.replyTo&&!t.parentId||t.fromX))
}
export async function enrichPost(t,get){
  async function fetchOne(author,id){
    if(!authorOK(author)||!idOK(id))return
    try{
      const data=JSON.parse(await get('https://api.fxtwitter.com/'+author+'/status/'+id))
      if(data.tweet?.id===id)return data.tweet
    }catch(e){
      if(e.message?.includes('429'))throw e
    }
    // The detail page may contain unrelated responses. Only the linked ID
    // can supply the missing content, and callers also check known authors.
    const html=await get('https://search.yahoo.co.jp/realtime/search/tweet/'+id+'?detail=1&ifr=tl_twdtl&rkf=1')
    return entriesOf(html).find(r=>r.id===id&&!r.retweetedTweet&&!r.retweeted_status)
  }
  if(t.checkQuote||t.needsVideo||!t.verified&&(t.fromX||t.truncated||t.replyTo&&!t.parentId)){
    try{
      const full=verifiedPost(await fetchOne(t.author,t.id),t.id,{id:t.member,handle:t.author})
      if(full)Object.assign(t,mergePost(t,full))
    }catch{}
  }
  for(const key of ['quote','parent']){
    const old=t[key],id=old?.id||t[key+'Id']
    if(!id||old&&!old.needsVideo)continue
    try{
      const author=old?.author||(key==='parent'?t.target:t.quoteAuthor)
      const item=content(await fetchOne(author||t.author,id))
      if(!item||old&&!same(old.author,item.author)||key==='parent'&&authorOK(t.target)&&!same(t.target,item.author))continue
      t[key]=mergePost(old,{...item,verified:true})
      if(key==='parent')t.target=item.author
    }catch{}
  }
  return t
}

// Incoming responses are never inserted into the author's own timeline.
// A search hit or an @mention alone is not evidence of a reply or quote.
export function interactions(html,id,kind){
  const items=[]
  for(const raw of entriesOf(html)){
    if(kind==='reply'?raw.inReplyTo!==id:raw.quotedTweet?.id!==id)continue
    const row=content(raw)
    if(!row||row.id===id)continue
    const item=relations(raw,row)
    if(item.quote?.id===id)delete item.quote
    if(item.parentId===id)delete item.parentId
    if(item.text||item.media.length||item.needsVideo)items.push(item)
  }
  return items.sort((a,b)=>b.time-a.time).slice(0,40)
}
