import {lookUp,newest,earlyImages} from './card-data.js'
export const indexKey='artIndex:v4'
const illustrations=new Set('1001002,2101003,2104002,2104003,2104005,2109002,2109003,2109004,2109005,2109006,2110002,2112002,2114003,2114004,2114005,2114006,2116002,2117002,2120002,2123002,2124002,2125002,2125003,2125004,2126002'.split(','))
const mirrors={
  'mirror/SfpCardImg-1213005.png':'prism/pcard/stand/1754883446004_mp5guh2b.webp',
  'mirror/SfpCardImg-1213015.png':'prism/pcard/stand/1754883447005_dnhojya9.webp',
  'mirror/SfpCardImg-2309008.png':'prism/scard/still/1773980388001_ly7wotkh.webp',
  'mirror/CardImg-2040180220.jpg':'card/still/1796877419001_dcx94u6o.jpg'
}
export function mirror(p){
  const host='https://imassc.gamedbs.jp/image/'
  if(Object.hasOwn(mirrors,p))return host+mirrors[p]
  const m=/^album\/(\d{10,16}_[a-z0-9]{5,18}\.(?:webp|jpg|png))\/(Sfp)?CardImg-([12]\d{6}|[12]\d{9})(?:_FES)?\.(?:png|jpg)$/.exec(p)
  if(!m)return ''
  return host+(m[2]?(m[3][0]==='1'?'prism/pcard/stand/':'prism/scard/still/'):'card/still/')+m[1]
}
import {cast} from './cast.js'

const pattern=/^[a-f0-9]\/[a-f0-9]{2}\/(?:CardImg-(\d{10})(?:_FES)?(?:_\d+)?\.jpg|SfpCardImg-(\d{7})\.png)$/
const news=/^gameo\/(0[1-9]|1\d|2[0-8])\/(enza|prism)-(1|2)-(UR|SSR|SR|R)-(\d{4,9})(_FES)?$/
const prism=path=>path.includes('SfpCardImg-')||path.includes('/prism-')
export const article=path=>news.exec(path)?.[5]
export function number(path){
  if(article(path))return article(path)
  const m=pattern.exec(mirror(path)?'a/aa/'+path.split('/').pop():path)
  return m?.[1]||m?.[2]
}
export function owner(path){
  if(article(path))return Number(news.exec(path)[1])
  const n=number(path)
  return n?Number(prism(path)?n.slice(2,4):n.slice(3,6)):0
}
export function details(path){
  const live=news.exec(path)
  if(live){
    const sf=prism(path),kind=live[3],fes=!!live[6]
    return {sf,kind,fes,portrait:false,label:(sf?'SFP · ':'')+(kind==='1'?'P':'S')+'-'+live[4]+(fes?' · FES':'')}
  }
  const n=number(path),sf=prism(path),kind=n[0],fes=path.includes('_FES')
  if(illustrations.has(n))return {sf:true,kind:'art',label:'SFP',portrait:n[0]==='1',fes:false}
  const rarity=sf?(kind==='1'?'★'+n[1]:['','R','SR','SSR'][+n[1]]):['','N','R','SR','SSR','UR'][+n[2]]
  const variant=path.match(/_(\d+)\.jpg$/)?.[1]
  const label=(sf?'SFP · ':'')+(kind==='1'?'P':'S')+'-'+(rarity||'EX')+(fes?' · FES':'')+(variant?' · '+variant:'')
  return {sf,kind,fes,label,portrait:sf&&kind==='1'}
}
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s【】「」]/g,'')
export function matches([path,title],game,kind,q){
  const {sf,kind:type,fes,label}=details(path)
  return (!game||game===(sf?'prism':'enza'))&&(!kind||(kind==='fes'?fes:kind===type))&&
    normalize(title+' '+cast[owner(path)-1].idol+' '+number(path)+' '+label).includes(normalize(q))
}
export function alternatives(path,title,date){
  const {sf,fes,portrait}=details(path)
  if(!title||details(path).kind==='art'||portrait||/_\d+\.jpg$/.test(path))return []
  const idol=cast[owner(path)-1].idol.replace(/\s/g,'')
  let t=title.replace(/[/:#]/g,'').replace(/[‘’]/g,"'").replace(/…/g,'...')
  if(t==='ALC.甜%')t='ALC.甜'
  const space=sf&&['手と声あわせて','今日のおやつ','1st heart','舞台袖','放課後チョーク','M♡GU M♡GU','ヘルプ・ユー','幸せな傘の中','さん・こ・いち'].includes(t)?' ':''
  // Older GameΩ files often retain the Japanese ellipsis. Newer uploads
  // sometimes use three periods, ASCII quotes, or no punctuation.
  const root='https://gameo.jp/img/'+(sf?'imassc_prism/illust/':'imassc/card/')
  const stems=new Set([title,t,title.replace(/[/:#]/g,'')])
  const exts=date>'2024/10/08'?['webp','jpg']:['jpg','webp']
  const names=[...stems].map(s=>encodeURIComponent('【'+s+'】'+space+idol+(fes?'2':'')))
  return exts.flatMap(ext=>names.map(name=>root+name+'.'+ext))
}
const wiki='https://shinycolors.wiki/'
const options=()=>({credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
async function files(prefix){
  const paths=[]
  let next=''
  for(let i=0;i<30;i++){
    const params=new URLSearchParams({action:'query',format:'json',list:'allimages',aiprefix:prefix,ailimit:500,aiprop:'url|size'})
    if(next)params.set('aicontinue',next)
    const response=await fetch(wiki+'w/api.php?'+params,options())
    if(!response.ok)throw Error()
    const data=await response.json()
    for(const image of data.query.allimages){
      if(!image.url.startsWith('https://image.shinycolors.wiki/')||image.width<900||image.height<500)continue
      const path=image.url.split('.wiki/')[1]
      if(owner(path)>=1&&owner(path)<=cast.length&&(prism(path)||image.width>image.height*1.45))paths.push(path)
    }
    next=data.continue?.aicontinue
    if(!next)return paths
  }
  throw Error()
}
export function names(html){
  const result=new Map()
  for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const id=row[1].match(/CardIcon-(\d{7}|\d{10})\.png/)?.[1]
    if(!id)continue
    const value=row[1].replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&#0*39;/g,"'").replace(/&quot;/g,'"')
    const title=value.match(/【([^】]{1,120})】/)?.[1]
    const date=value.match(/20\d\d\/\d\d\/\d\d/)?.[0]||''
    if(title)result.set(id,[title,date>new Date(Date.now()+32400000).toISOString().slice(0,10).replaceAll('-','/')?'':date])
  }
  return result
}
async function titles(page){
  const r=await fetch(wiki+'wiki/'+page,options())
  if(!r.ok)throw Error()
  return names(await r.text())
}
// Bridge the delay between a new GameΩ article and its numbered Wiki entry.
export function recent(html){
  const rows=[]
  for(const m of html.matchAll(/<a href="https:\/\/gameo\.jp\/imassc\/(\d{4,9})"[^>]*title="【(シャニマス|シャニソン)】[^"]*?(SSR|SR|UR|R)(サポートアイドル|プロデュースアイドル|サポートキャラ)【([^"】]{1,110})】([^"]{1,25})の性能[^"]*">([\s\S]*?)<\/article>/g)){
    const i=cast.findIndex(p=>normalize(p.idol)===normalize(m[6]))+1
    const date=m[7].match(/class="entry-date">(20\d\d\.\d\d\.\d\d)/)?.[1].replaceAll('.','/')
    if(!i||!date)continue
    const title=m[5].replace(/&#8217;/g,'’').replace(/&amp;/g,'&')
    const kind=m[4].startsWith('プロ')?'1':'2',sf=m[2]==='シャニソン'
    rows.push(['gameo/'+String(i).padStart(2,'0')+'/'+(sf?'prism':'enza')+'-'+kind+'-'+m[3]+'-'+m[1],title,date])
  }
  return rows
}
export function identity(row){
  const {sf,kind,fes}=details(row[0])
  return [owner(row[0]),sf,kind,fes,normalize(row[1])].join(':')
}
export async function updateIndex(base,extra){
  // Never downgrade checked package data with an older online list.
  const known=new Map(base.map(row=>[row[0],row]))
  const fixed=new Set(base.map(([path])=>path.split('/').pop()))
  const pending=new Map(),newsRows=[]
  for(const row of extra){
    const [path]=row
    if(article(path))newsRows.push(row)
    else if(owner(path)>0&&owner(path)<=cast.length&&!fixed.has(path.split('/').pop()))pending.set(path,row)
  }
  const tasks=await Promise.allSettled([files('CardImg-'),files('SfpCardImg-'),newest()])
  const {recent:latest,page}=tasks.pop().value||{recent:new Map()}
  let available=tasks.some(t=>t.value?.length)
  for(const task of tasks)for(const path of task.value||[]){
    if(!fixed.has(path.split('/').pop())&&!pending.has(path))pending.set(path,[path,'',''])
  }
  const wikiFiles=new Set([...pending.keys()].filter(p=>!mirror(p)).map(p=>p.split('/').pop()))
  for(const p of pending.keys())if(mirror(p)&&wikiFiles.has(p.split('/').pop()))pending.delete(p)
  const existing=new Set([...known.keys(),...pending.keys()].map(number))
  for(const row of await earlyImages(latest,existing)){
    pending.set(row[0],row)
    available=true
  }
  if(pending.size){
    const ids=new Set([...pending.values()].filter(r=>!r[3]).map(r=>number(r[0])))
    const records=await lookUp(ids,page)
    const fallback=new Map(),pages=new Set()
    for(const id of ids)if(!records.get(id)?.[1])pages.add((id.length===7?'Song_for_Prism_Card_List/':'Card_List/')+(id[0]==='1'?'Produce':'Support'))
    for(const r of await Promise.allSettled([...pages].map(titles))){
      if(r.value)for(const [k,v] of r.value)fallback.set(k,v)
    }
    for(const [path,old] of pending){
      if(old[3]){known.set(path,old);continue}
      const k=number(path),record=records.get(k),wikiRow=fallback.get(k)
      const title=record?.[0]||old[1]||wikiRow?.[0]
      if(!title)continue
      const match=wikiRow&&normalize(wikiRow[0])===normalize(title)
      const date=record?.[1]||(old[1]===title&&old[2])||(match&&wikiRow[1])||''
      known.set(path,record?.[1]?[path,title,date,true]:[path,title,date])
    }
  }
  const changes=[...known.values()].filter(([p])=>pending.has(p))
  const ids=new Set([...known.values()].map(identity))
  for(const suffix of ['','page/2']){
    try{
      const r=await fetch('https://gameo.jp/imassc/'+suffix,options())
      if(!r.ok)continue
      for(const row of recent(await r.text())){
        available=true
        // A news publication date need not be the card release date.
        newsRows.push([row[0],row[1],''])
      }
    }catch{}
  }
  if(!available)throw Error('No card sources available')
  for(const row of newsRows){
    const key=identity(row)
    if(!ids.has(key)){changes.push(row);ids.add(key)}
  }
  return changes
}
