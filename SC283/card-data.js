import {cast} from './cast.js'

const normalize=value=>value.normalize('NFKC').replace(/[\s⠀]/gu,'')
const member=name=>cast.findIndex(p=>normalize(p.idol)===normalize(name))+1
const plain=s=>s.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&')
  .replace(/&#0*39;|&apos;|&#x27;/gi,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim()
const validTitle=t=>t&&t.length<=120&&!/[\x00-\x1f<>]/.test(t)
const release=s=>{
  const v=s?.replaceAll('/','-')
  if(!/^20\d\d-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v)))return ''
  if(v!==new Date(v).toISOString().slice(0,10)||v>new Date(Date.now()+32400000).toISOString().slice(0,10))return ''
  return v.replaceAll('-','/')
}
function cardName(text,id){
  const m=text.match(/^【([^】]+)】(.+)$/)
  return m&&validTitle(m[1])&&member(m[2])===id?m[1]:''
}
export function enzaCards(profile,id){
  const result=new Map()
  if(profile.idolId!==id||member(profile.idolName)!==id)return result
  for(const r of profile.cardLists||[]){
    const k=String(r.enzaId)
    if(!/^[12][09][1-5]\d{7}$/.test(k)||Number(k.slice(3,6))!==id||r.idolId!==id)continue
    if(r.cardType!==(k[0]==='1'?'P_':'S_')+['','N','R','SR','SSR','UR'][k[2]])continue
    const title=cardName(r.cardName,id)
    if(title)result.set(k,[title,release(r.releaseDate)])
  }
  return result
}
export function prismNames(html){
  const result=new Map()
  for(const [,tr] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const m=tr.match(/<a\b[^>]*href="\/ja\/g\/imassc_prism\/c\/([12])\/([1-3]\d{5})"[^>]*>(【[^<]+)<\/a>/)
    if(!m)continue
    const k=m[1]+m[2],id=Number(k.slice(2,4))
    const rank=k[0]==='1'?'★'+k[1]:['','R','SR','SSR'][k[1]]
    if(!id||!tr.includes('>'+rank+'<'))continue
    const title=cardName(plain(m[3]),id)
    if(title)result.set(k,title)
  }
  return result
}
// Use Japanese availability dates. Some card feeds record a UTC day or a
// placeholder date that even predates the game's launch.
export function releaseTable(html){
  const result=new Map()
  for(const [,row] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=[...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
    if(cells.length<2)continue
    const name=plain(cells[0][1].replace(/<(rt|rp)>.*?<\/\1>/g,'')).replace(/(?:\?|\*\d+)$/,'').trim()
    const date=plain(cells.at(-1)[1])
    const d=release(date.length===8?'20'+date:date)
    if(!name.startsWith('【')||!d)continue
    const key=normalize(name)
    result.set(key,result.has(key)&&result.get(key)!==d?'':d)
  }
  return result
}
async function read(url){
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!r.ok)throw Error('Card feed unavailable')
  return r
}
async function pool(items,task){
  const queue=[...items]
  await Promise.all(Array.from({length:3},async()=>{
    while(queue.length){
      const item=queue.shift()
      try{await task(item)}catch{/* Other sources and the last successful records remain usable. */}
    }
  }))
}
export async function lookUp(ids,firstPage){
  const enza=new Set(),prism=new Set(),tables=new Map(),found=new Map()
  for(const k of ids){
    if(k.length===7)prism.add(k)
    else enza.add(+k.slice(3,6))
  }
  const pages=new Set([...prism].map(k=>k[0]==='1'?'Pアイドル一覧【★'+k[1]+'】':'サポートキャラ一覧'))
  await Promise.all([
    pool(enza,async id=>{
      const r=await read('https://api.shinycolors.moe/info/idolInfo?idolId='+id)
      for(const [k,v] of enzaCards(await r.json(),id))if(ids.has(k))found.set(k,v)
    }),
    pool(pages,async page=>{
      const r=await read('https://wikiwiki.jp/songforprism/'+encodeURIComponent(page))
      tables.set(page,releaseTable(await r.text()))
    }),
    (async()=>{
      const limit=prism.size>60?30:3
      for(let page=1;page<=limit&&prism.size;page++){
        const url='https://wiki.xygg.de/ja/g/imassc_prism'+(page===1?'':'?page='+page)
        const html=page===1&&firstPage?firstPage:await (await read(url)).text()
        for(const [k,title] of prismNames(html)){
          if(prism.delete(k))found.set(k,[title,''])
        }
        if(!html.includes('?page='+(page+1)+'"'))break
      }
      await pool([...prism].slice(0,12),async k=>{
        const html=await (await read(prismFeed+'/c/'+k[0]+'/'+k.slice(1))).text()
        const name=plain(html.match(/<title>([^<]+)<\/title>/)?.[1]||'').split(' 効果・図鑑')[0]
        const title=cardName(name,+k.slice(2,4))
        if(title&&html.includes('/media/imassc_prism/'+k[0]+'/'+k.slice(1)+'.webp'))found.set(k,[title,''])
      })
    })().catch(()=>{})
  ])
  for(const [k,v] of found){
    if(k.length!==7)continue
    const page=k[0]==='1'?'Pアイドル一覧【★'+k[1]+'】':'サポートキャラ一覧'
    const name=normalize('【'+v[0]+'】'+cast[+k.slice(2,4)-1].idol)
    v[1]=tables.get(page)?.get(name)||''
  }
  // Birthday releases begin at midnight JST. Check the dated banner on
  // the exact same card instead of copying its earlier UTC registration date.
  await pool([...found].filter(([k,v])=>k.length===7&&!v[1]).slice(0,10),async([k,v])=>{
    const html=await (await read(prismFeed+'/c/'+k[0]+'/'+k.slice(1))).text()
    const name=plain(html.match(/<title>([^<]+)<\/title>/)?.[1]||'').split(' 効果・図鑑')[0]
    if(cardName(name,+k.slice(2,4))!==v[0])return
    const raw=html.match(/実装日<\/th><td>(20\d\d-\d\d-\d\d)/)?.[1]
    for(const [,day] of html.matchAll(/href="\/ja\/g\/imassc_prism\/b\/(20\d\d-\d\d-\d\d)-[^"]+"/g)){
      const delta=Date.parse(day)-Date.parse(raw)
      if((delta===0||delta===86400000)&&release(day)){v[1]=release(day);break}
    }
  })
  return found
}

// Check the newest numbered records even if the Wiki image list is behind.
const prismFeed='https://wiki.xygg.de/ja/g/imassc_prism'
export async function newest(){
  const recent=new Map()
  const results=await Promise.allSettled([
    read(prismFeed).then(r=>r.text()),
    read('https://api.shinycolors.moe/info/recentUpdate').then(r=>r.json())
  ])
  const page=results[0].value||''
  for(const [k,t] of prismNames(page))recent.set(k,[t,''])
  const list=results[1].value
  if(Array.isArray(list))for(const card of list){
    const id=card.idolId
    if(!Number.isInteger(id)||!cast[id-1])continue
    for(const [k,v] of enzaCards({idolId:id,idolName:cast[id-1].idol,cardLists:[card]},id))recent.set(k,v)
  }
  return {recent,page}
}
export async function earlyImages(recent,known){
  const result=[]
  const candidates=[...recent].filter(([k])=>!known.has(k)).slice(0,12)
  const profiles=new Map()
  await pool(candidates,async([k,[title,date]])=>{
    const sf=k.length===7,id=sf?+k.slice(2,4):+k.slice(3,6)
    const url='https://imassc.gamedbs.jp/chara/show/'+id
    if(!profiles.has(id))profiles.set(id,read(url).then(r=>r.text()))
    const html=await profiles.get(id)
    const kind=sf?(k[0]==='1'?'prp':'prs'):''
    const matches=[]
    for(const m of html.matchAll(/href="https:\/\/imassc\.gamedbs\.jp\/chara\/show\/(\d+)\/(prp|prs)?(\d+)"[^>]*><img[^>]+><br>(【[^<]+)<\/a>/g)){
      if(+m[1]===id&&(m[2]||'')===kind&&normalize(cardName(plain(m[4]),id))===normalize(title))matches.push(m[3])
    }
    if(matches.length!==1)return
    const detail=await (await read(url+'/'+kind+matches[0])).text()
    const header=plain(detail.match(/<title>([^<]+)<\/title>/)?.[1]||'').split(' 情報')[0]
    if(normalize(cardName(header,id))!==normalize(title))return
    for(const m of detail.matchAll(/href="https:\/\/imassc\.gamedbs\.jp\/image\/(prism\/pcard\/stand|prism\/scard\/still|card\/still)\/(\d{10,16}_[a-z0-9]{5,18}\.(?:webp|jpg|png))" data-caption="([^"]+)"/g)){
      if(m[1]!==({prp:'prism/pcard/stand',prs:'prism/scard/still','':'card/still'})[kind])continue
      const fes=!sf&&k[0]==='1'&&m[3]==='特訓後'
      if(!sf&&!fes&&m[3]!=='特訓前')continue
      const name=sf?'SfpCardImg-'+k+'.png':'CardImg-'+k+(fes?'_FES':'')+'.jpg'
      result.push(['album/'+m[2]+'/'+name,title,date])
    }
  })
  return result
}
