import {cast} from './cast.js'

const pattern=/^[a-f0-9]\/[a-f0-9]{2}\/(?:CardImg-(\d{10})(?:_FES)?(?:_\d+)?\.jpg|SfpCardImg-(\d{7})\.png)$/
const news=/^gameo\/(0[1-9]|1\d|2[0-8])\/(enza|prism)-(1|2)-(UR|SSR|SR|R)-(\d{4,9})(_FES)?$/
const prism=path=>path.includes('SfpCardImg-')||path.includes('/prism-')
export const article=path=>news.exec(path)?.[5]
export function number(path){
  if(article(path))return article(path)
  const m=pattern.exec(path)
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
  if(!title||portrait||/_\d+\.jpg$/.test(path))return []
  const idol=cast[owner(path)-1].idol.replace(/\s/g,'')
  let t=title.replace(/[/:#]/g,'').replace(/[‘’]/g,"'").replace(/…/g,'...')
  if(t==='ALC.甜%')t='ALC.甜'
  const space=sf&&['手と声あわせて','今日のおやつ','1st heart','舞台袖','放課後チョーク','M♡GU M♡GU','ヘルプ・ユー','幸せな傘の中','さん・こ・いち'].includes(t)?' ':''
  const base='https://gameo.jp/img/'+(sf?'imassc_prism/illust/':'imassc/card/')+encodeURIComponent('【'+t+'】'+space+idol+(fes?'2':''))+'.'
  return (date>'2024/10/08'?['webp','jpg']:['jpg','webp']).map(ext=>base+ext)
}
const wiki='https://shinycolors.wiki/'
const options=()=>({credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
async function files(prefix){
  const paths=[]
  let next=''
  for(let i=0;i<30;i++){
    const params=new URLSearchParams({action:'query',format:'json',list:'allimages',aiprefix:prefix,ailimit:500,aiprop:'url|size|timestamp'})
    if(next)params.set('aicontinue',next)
    const response=await fetch(wiki+'w/api.php?'+params,options())
    if(!response.ok)throw Error()
    const data=await response.json()
    for(const image of data.query.allimages){
      if(!image.url.startsWith('https://image.shinycolors.wiki/')||image.width<900||image.height<500)continue
      const path=image.url.split('.wiki/')[1]
      if(owner(path)>=1&&owner(path)<=cast.length&&(prism(path)||image.width>image.height*1.45))paths.push([path,image.timestamp?.slice(0,10).replaceAll('-','/')])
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
  const entries=new Map([...base,...extra].filter(([p])=>owner(p)>0&&owner(p)<=cast.length).map(row=>[row[0],row]))
  const tasks=await Promise.allSettled([files('CardImg-'),files('SfpCardImg-')])
  const labels=new Map()
  for(const group of ['Card_List/','Song_for_Prism_Card_List/']){
    const pages=await Promise.allSettled(['Produce','Support'].map(k=>titles(group+k)))
    for(const page of pages)if(page.value)for(const [id,meta] of page.value)labels.set(id,meta)
  }
  let available=labels.size>0||tasks.some(t=>t.value?.length)
  for(const task of tasks)for(const [p,stamp] of task.value||[])if(!entries.has(p))entries.set(p,[p,'',stamp?stamp+' ↑':'new'])
  const original=new Map(base.map(r=>[r[0],r]))
  const changes=[],ids=new Set()
  for(const [path,title,date] of entries.values()){
    if(article(path))continue
    const meta=labels.get(number(path)),t=meta?.[0]||title,d=meta?.[1]||date,b=original.get(path)
    ids.add(identity([path,t,d]))
    if(!b||b[1]!==t||b[2]!==d)changes.push([path,t,d])
  }
  function addNews(row){
    const key=identity(row)
    if(!ids.has(key)){changes.push(row);ids.add(key)}
  }
  for(const row of entries.values())if(article(row[0]))addNews(row)
  for(const suffix of ['','page/2']){
    try{
      const r=await fetch('https://gameo.jp/imassc/'+suffix,options())
      if(!r.ok)continue
      for(const row of recent(await r.text())){
        available=true
        addNews(row)
      }
    }catch{}
  }
  if(!available)throw Error()
  return changes
}
