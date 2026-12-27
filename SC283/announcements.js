import {watchLinks,isPlayer} from './track.js'
import {cast,official} from './cast.js'
import {addDays,isDay,isTime,matching,pad,today,normalize} from './model.js'
import {entriesOf} from './social.js'
import {plain} from './sources.js'

const portal='https://idolmaster-official.jp/news/'
const queries=[
  [official.handle,official.uid,'同時視聴'],
  ['imas_official','2386153344','シャニマス 生配信']
]
const hour=3600000
const slot=/^\s*[:：]?\s*(20\d\d)年\s*(\d{1,2})月\s*(\d{1,2})日\s*(?:\([日月火水木金土](?:曜日)?\))?\s*(\d{1,2}):(\d{2})(?!\d)/
function start(part){
  const m=slot.exec(part)
  if(!m){
    const later=/^\s*:?\s*(20\d\d)年\s*(\d{1,2})月\s*(\d{1,2})日\s*(?:\([日月火水木金土](?:曜日)?\))?\s*[（(※・／/]?\s*(?:開始|配信|放送)?(?:時間|時刻)(?:は|:|が|\s)*(?:未定|後日発表|後日公開)/.exec(part)
    if(!later||/\d{1,2}:\d{2}|\d{1,2}時/.test(part.split('※').slice(0,2).join('')))return
    const date=later[1]+'-'+pad(later[2])+'-'+pad(later[3])
    if(isDay(date))return {date,time:'',end:''}
    return
  }
  const date=m[1]+'-'+pad(m[2])+'-'+pad(m[3]),time=pad(m[4])+':'+m[5]
  if(isDay(date)&&isTime(time))return {date,time,end:''}
}
function performers(text){
  const block=text.split(/※|配信ページ|配信URL|視聴ページ|チケット|販売期間|番組タイトル|注意事項|イベント情報/)[0].slice(0,700)
  const names=normalize(block)
  const ids=matching(block)
  const order=cast.filter(p=>ids.includes(p.id)).sort((a,b)=>names.indexOf(normalize(a.name))-names.indexOf(normalize(b.name)))
  return order.map(p=>p.id)
}
// Restrict discovery to links from the two public accounts. No post text is
// interpreted as an appearance or sent to the portal.
export function articlePaths(html,account,uid,now){
  const result=new Set()
  for(const post of entriesOf(html)){
    if(post.screenName!==account||String(post.userId)!==uid||!(Math.abs(now-post.createdAt*1000)<45*24*hour))continue
    for(const link of post.urls||[]){
      const m=/^https:\/\/idolmaster-official\.jp\/news\/(01_\d{3,8})(?:\.html)?\/?(?:[?#].*)?$/.exec(link.expandedUrl)
      if(m)result.add(m[1])
    }
  }
  return [...result]
}
export function parseAnnouncement(html,path){
  const json=html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]+?)<\/script>/i)?.[1]
  const data=JSON.parse(json).props?.pageProps?.data
  if(!/^01_\d{3,8}$/.test(path)||data?.path!==path||!Array.isArray(data.brand)||!data.brand.some(b=>b.code==='SHINYCOLORS'))return []
  const title=plain(data.title),body=plain(data.content).normalize('NFKC')
  if(/中止|延期|見合わせ|休止|出演辞退/.test(title)||/配信(?:の|を)?(?:中止|延期)|開催(?:の|を)?(?:中止|延期)/.test(body))return []
  const link=portal+path,base={source:'official',featured:true,link}
  const result=[]
  // A notice may have separate blocks for dates, player links and the cast.
  // Never zip those lists by position or use the nearest date in the article.
  const blocks=[...body.matchAll(/DAY\s*([1-9])\s*同時視聴会/ig)]
  if(blocks.length>1&&/同時視聴/.test(title)){
    const days=new Map()
    const castStart=body.search(/出演者|出演キャスト/)
    for(const [i,match] of blocks.entries()){
      const day=match[1],part=body.slice(match.index+match[0].length,blocks[i+1]?.index)
      const row=days.get(day)||{}
      const at=start(part)
      if(at){
        if(row.at&&(row.at.date!==at.date||row.at.time!==at.time))row.ambiguous=true
        row.at=at
      }else if(castStart>=0&&match.index>castStart&&!/^\s*https?:/.test(part)){
        const ids=performers(part)
        if(ids.length&&row.cast&&ids.join()!==row.cast.join())row.ambiguous=true
        if(ids.length)row.cast=ids
      }
      days.set(day,row)
    }
    const name=title.match(/【([^】]{1,60})】/)?.[1]||'シャニマス'
    for(const [day,row] of days){
      if(!row.at||!row.cast?.length||row.ambiguous)continue
      const short='同時視聴会 DAY'+day
      result.push({...base,id:'news:'+path+':day'+day,title:name+' '+short,short,cast:row.cast,...row.at})
    }
  }
  if(!blocks.length&&/同時視聴会/.test(title)&&!body.includes('番組タイトル')){
    const labels=body.split(/(?:配信|開催)日時/)
    if(labels.length===2){
      const parts=labels[1].split(/出演者|出演キャスト/)
      const at=start(parts[0])
      if(parts.length===2&&at&&!/締切|販売期間|開場|抽選/.test(parts[0])&&(parts[0].split('※')[0].match(/\d{1,2}:\d\d/g)||[]).length<=1){
        const ids=performers(parts[1])
        if(ids.length)result.push({...base,...at,id:'news:'+path+':single',title,short:'同時視聴会',cast:ids})
      }
    }
  }
  // An official announcement can include ticket windows, game campaigns
  // and several programs. Require adjacent labelled program fields.
  const sections=body.split(/番組タイトル\s*:?\s*/)
  for(let i=1;i<sections.length;i++){
    const m=sections[i].match(/^(.{1,150}?)\s*[▼■◆●]?\s*(?:配信|放送)?日時\s*:?([^▼■◆●]{1,72}?)\s*[▼■◆●]?\s*出演(?:者|キャスト)\s*:?\s*(.{1,750})/)
    if(!m||!/シャニマス|シャニソン|シャイニーカラーズ|SHINY COLORS/i.test(m[1])||!/生配信|生放送|同時視聴|特番/.test(m[1]))continue
    const at=start(m[2]),ids=performers(m[3])
    if(!at||!ids.length||/販売|開場|まで|締切|延期|中止/.test(m[2])||(m[2].match(/\d{1,2}:\d\d/g)||[]).length>1)continue
    result.push({...base,...at,id:'news:'+path+':show'+i,title:m[1].trim(),cast:ids})
  }
  // Only bind a player when its session is explicit or the article
  // describes exactly one broadcast. A recap link must never replace it.
  const content=data.content.replace(/<a\b[^>]*href=["']([^"'<>]+)["'][^>]*>/gi,' $1 ')
  const parts=[...plain(content).normalize('NFKC').matchAll(/DAY\s*([1-9])\s*同時視聴会/ig)]
  for(const e of result){
    const day=e.id.match(/:day(\d)$/)?.[1]
    const body=plain(content).normalize('NFKC')
    const scope=day?parts.flatMap((p,i)=>p[1]===day?[body.slice(p.index+p[0].length,parts[i+1]?.index)]:[]).join(' '):result.length===1?body:''
    const players=watchLinks(scope)
    if(players.length===1&&/視聴ページ|配信ページ|視聴URL|配信URL|YouTube|ニコニコ生放送/i.test(body)&&!/過去の配信|前回の放送|ダイジェスト/.test(scope)){
      e.link=players[0];e.info=link
    }
  }
  return result
}

export async function fetchAnnouncements(get,previous,last=0,now=Date.now(),direct=[]){
  const search=!last||now<last||now-last>=hour/2
  const paths=new Set(direct.filter(path=>/^01_\d{3,8}$/.test(path))),events=[]
  let incomplete=false
  for(const [name,id,terms] of search?queries:[]){
    const url='https://search.yahoo.co.jp/realtime/search?p='+encodeURIComponent('id:'+name+' '+terms)+'&ei=UTF-8'
    try{
      for(const path of articlePaths(await get(url),name,id,now))paths.add(path)
    }catch{incomplete=true}
  }
  const known=new Map(previous.map(e=>[e.id,e]))
  const candidates=[...paths]
  // Always check the leading results and rotate the remaining slots.
  const rest=candidates.slice(3)
  const offset=rest.length>3?Math.floor(now/(hour/2))*3%rest.length:0
  const batch=[...new Set([...direct.filter(p=>paths.has(p)),...candidates.slice(0,3).concat(rest.slice(offset),rest.slice(0,offset)).slice(0,6)])]
  const checked=[]
  for(const path of batch){
    try{
      const html=await get(portal+path)
      const parsed=parseAnnouncement(html,path)
      const tracked=previous.filter(e=>e.id.startsWith('news:'+path+':'))
      if(!parsed.length&&tracked.length){
        const data=JSON.parse(html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]+?)<\/script>/i)?.[1])?.props?.pageProps?.data
        const label=plain(data?.title)
        if(data?.path===path&&data.brand?.some(b=>b.code==='SHINYCOLORS')&&/^【(?:配信|開催|公演)?(?:中止|延期|休止)】/.test(label)&&
          (tracked.length===1||/全公演|両日/.test(label))){
          for(const row of tracked)parsed.push({...row,cancelled:!label.includes('延期'),postponed:label.includes('延期')})
        }else incomplete=true
      }
      if(parsed.length||!tracked.length)checked.push(path)
      for(const event of parsed){
        const stored=known.get(event.id)
        if(stored){
          // Preserve verified archive/player links, guest names and compact titles.
          const time=event.postponed?'':event.time||(stored.date===event.date?stored.time:'')
          events.push({...stored,date:event.date,time,end:stored.date===event.date&&stored.time===time?stored.end:'',cast:event.cast,cancelled:!!event.cancelled,postponed:!!event.postponed,
            ...(isPlayer(event.link)?{link:event.link,info:event.info||portal+path}:{})})
        }else events.push(event)
      }
    }catch{incomplete=true}
  }
  return {at:incomplete||!search?last:now,events,incomplete,checked}
}

// Only seed new entries once per snapshot, including when an old cache
// already exists. Do not resurrect a withdrawn listing on later refreshes.
export function calendarBase(schedule,snapshot,day=today()){
  if(!schedule?.events)return snapshot.events
  if(!snapshot.bundle)return schedule.events
  const additions=snapshot.events.filter(e=>e.bundle)
  const defaults=new Map(additions.map(e=>[e.id,e]))
  const rows=schedule.events.map(e=>{
    const original=defaults.get(e.id)
    return !e.info&&original?.info?{...e,info:original.info}:e
  })
  if(schedule.bundle===snapshot.bundle)return rows
  const ids=new Set(rows.flatMap(e=>[e.id,...e.aliases||[]]))
  const since=addDays(day,-90)
  const extra=additions.filter(e=>!ids.has(e.id)&&e.date>=since&&(!schedule.bundle||e.bundle>schedule.bundle))
  return rows.concat(extra)
}
