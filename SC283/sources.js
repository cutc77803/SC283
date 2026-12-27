import {entriesOf} from './social.js'
import {guestNames,dedupe,nameKey} from './lineup.js'
import {cast,official} from './cast.js'
import {isDay,isTime,isAirTime,civil,matching,addDays,today,pad,dayStr,url} from './model.js'
export const livePages=[
  {key:'sc9',title:'SHINY COLORS 10-1th LIVE つまりは光、そして踊り場',url:'https://idolmaster-official.jp/live_event/shinycolors_9th/',venue:'東京体育館',en:['505006','505008']},
  {key:'ss',title:'SideM × SHINY COLORS SPARKLE SHOWDOWN',url:'https://idolmaster-official.jp/live_event/sidem_shinycolors_ss/information/',castUrl:'https://idolmaster-official.jp/live_event/sidem_shinycolors_ss/cast/',venue:'横浜アリーナ',en:['492564','492566']}
]
export const radioStations={QRR:'文化放送',CRK:'ラジオ関西',OBC:'ラジオ大阪',FMT:'TOKYO FM',SBC:'SBC信越放送'}
export const radioUrl=code=>'https://radiko.jp/v3/program/station/weekly/'+code+'.xml'
export function parseRadio(xml,code) {
  if(!xml.includes('<station id="'+code+'">')||!xml.includes('<prog '))throw Error('无法读取节目表')
  const entries=[]
  entries.slots=[]
  for(const [,start,end,body] of xml.matchAll(/<prog [^>]*?ft="(\d{14})" to="(\d{14})"[^>]*>([\s\S]*?)<\/prog>/g)){
    const performers=plain(body.match(/<pfm>([\s\S]*?)<\/pfm>/)?.[1])
    const ids=matching(performers)
    const title=plain(body.match(/<title>(.*?)<\/title>/)?.[1])
    if(title)entries.slots.push({start,end,title})
    if(!ids.length)continue
    const link=url(plain(body.match(/<url>(.*?)<\/url>/)?.[1]))||'https://radiko.jp/#!/ts/'+code+'/'+start
    const date=start.slice(0,4)+'-'+start.slice(4,6)+'-'+start.slice(6,8)
    const hm=val=>val.slice(8,10)+':'+val.slice(10,12)
    if(!title||!isDay(date)||!isTime(hm(start)))continue
    entries.push({id:'radio:'+code+':'+start,source:'radio',title,date,time:hm(start),end:hm(end),
      cast:ids,guests:guestNames(performers.split(/[、,，／/]/)),place:radioStations[code],note:'radiko 节目表 · '+performers,link})
  }
  return entries
}
export const lantis='https://shinycolors.lantis.jp/event/'
export const enBase='https://www.eventernote.com'
export const actorUrl=p=>enBase+'/actors/'+encodeURIComponent(p.name)+'/'+p.actor+'/events'
const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '}
export function plain(s='') {
  return s.replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi,(full,k)=>{
    if(k[0]!=='#')return entities[k]||full
    const c=Number(k.slice(1).replace(/^x/i,'0x'))
    return c>0&&c<=0x10ffff?String.fromCodePoint(c):''
  }).replace(/\s+/g,' ').trim()
}
const toDate=m=>m[1]+'-'+pad(m[2])+'-'+pad(m[3])
export function parseLive(plan,info,actors=info) {
  const dates=[...plain(info).normalize('NFKC').matchAll(/(20\d\d)年(\d{1,2})月(\d{1,2})日[^年月]{0,15}?(\d\d:\d\d)\s*開場.{0,10}?(\d\d:\d\d)\s*開演/g)]
  const groups=actors.split(/(?:alt="|<span>|<small>)DAY(?:<\/small>)?\d/).slice(1)
  if(groups.length!==2||dates.length<2)throw Error('公演网页格式改变')
  const venue=plain(info).match(/開催場所\s*[:：]?\s*(.{1,80}?)\s+(?:https?:|出演者|チケット|会場アクセス)/)?.[1]
  return groups.map((g,i)=>{
    const date=toDate(dates[i]),ids=matching(plain(g))
    const guests=guestNames([...g.matchAll(/(?:<p>|<span>|<br\s*\/?>|[/／])\s*([\p{L} 　]{2,24}?)\s*[(（][^<()（）]{1,32}役[)）]/gu)].map(m=>m[1].replace(/\s+/g,'')))
    if(!ids.length||!isDay(date))throw Error('缺少出演表')
    return {id:plan.key+':'+(i+1),source:'official',title:plan.title+' DAY'+(i+1),...civil({date,time:dates[i][5]}),place:venue||plan.venue,
      note:'入场 '+dates[i][4]+'（日本时间）',cast:ids,guests,link:plan.castUrl||plan.url}
  })
}
export function parseLantis(html) {
  const result=[]
  for(const [,link,body] of html.matchAll(/<a href="(https:\/\/shinycolors\.lantis\.jp\/event\/[\w-]+\/)" class="event_box">([\s\S]*?)<\/a>/g)) {
    const summary=plain(body).normalize('NFKC').split('イベント概要')[1]?.split('※出演者')[0]||''
    const day=summary.match(/日程\s*:\s*(20\d\d)年(\d{1,2})月(\d{1,2})日/)
    const ids=matching(summary.split('出演者:')[1]||'')
    if(!day||!ids.length||!isDay(toDate(day)))continue
    const title=plain(body.match(/<h2>([\s\S]*?)<\/h2>/)?.[1]).replace('THE IDOLM@STER SHINY COLORS Song for Prism ','').split('の開催')[0]
    const place=summary.match(/場所:\s*([^ ※]+)/)?.[1]||''
    const times=[...summary.matchAll(/(?:【(.*?)】)?\s*(\d{1,2}:\d\d)\s*\/\s*(\d{1,2}:\d\d)/g)]
    times.forEach((m,i)=>result.push({id:'lantis:'+link.split('/').at(-2)+':'+i,source:'official',link,...civil({date:toDate(day),time:m[3].padStart(5,'0')}),place,
      title:title+' '+(m[1]||''),cast:ids,note:'入场 '+m[2]+'（日本时间）'}))
  }
  if(!result.length)throw Error('未识别到 Lantis 公告')
  return result
}
export function parseActor(s,p) {
  if(!nameKey(plain(s.match(/<title>(.*?)<\/title>/)?.[1])).includes(nameKey(p.name)))throw Error('声优页无法核对')
  const items=[]
  for(const part of s.split('<div class="date">').slice(1)){
    const date=part.match(/class="day\d">(\d{4}-\d\d-\d\d)/)?.[1]
    const match=part.match(/<h4><a href="\/events\/(\d+)">([\s\S]*?)<\/a>/)
    if(!match||!isDay(date)){if(part.includes('/events/'))throw Error('活动列表不完整');continue}
    const [,number,title]=match
    const place=plain(part.match(/<div class="place">([\s\S]*?)<\/div>/)?.[1]).replace(/^会場:\s*(!_)*/,'')
    const text=plain(part.match(/<span class="s">([^<]*)/)?.[1])
    const hm=k=>{const t=text.match(new RegExp(k+'\\s*(\\d{1,2}:\\d\\d)'))?.[1]?.padStart(5,'0');return isAirTime(t)?t:''}
    const time=hm('開演'),end=hm('終演'),door=hm('開場')
    const actorList=part.match(/<div class="actor">([\s\S]*?)<\/div>/)?.[1]||''
    const actors=[...actorList.matchAll(/<a\b[^>]*href="\/actors\/[^"]+\/(\d+)"[^>]*>([\s\S]*?)<\/a>/g)].map(m=>({id:m[1],name:plain(m[2])}))
    if(!actors.length||!actors.some(a=>a.id===p.actor))throw Error('出演名单不完整')
    const ids=cast.filter(c=>actors.some(a=>a.id===c.actor)).map(c=>c.id)
    const ignore=['アイドルマスターシャイニーカラーズ','アイドルマスターSideM',...cast.map(p=>p.unit.replace('’',"'"))].map(nameKey)
    const others=actors.filter(a=>!cast.some(c=>c.actor===a.id)&&!ignore.includes(nameKey(a.name)))
    const guests=guestNames(others.map(a=>a.name))
    const guestIds=Object.fromEntries(others.map(a=>[nameKey(a.name),a.id]))
    items.push({guests,guestIds,id:'en:'+number,source:'community',title:plain(title),place,cast:ids,...civil({date,time,end:time?end:''}),link:enBase+'/events/'+number,
      note:door?'入场 '+door+'（日本时间）':''})
  }
  if(!items.length)throw Error('无法读取活动列表')
  return items
}
export function mergeEvents(sets,prev=[],since=addDays(today(),-90)) {
  const items=new Map()
  for(const e of prev)if(e.date>=since)items.set(e.id,e)
  const merged=new Map()
  for(const e of sets.flat()){
    if(!e||e.date<since)continue
    if(e.source==='community'&&items.get(e.id)?.source==='official')continue
    const old=merged.get(e.id)
    merged.set(e.id,old?{...e,guestIds:{...old.guestIds,...e.guestIds},guests:guestNames([...old.guests||[],...e.guests||[]]),cast:[...new Set([...old.cast,...e.cast])]}:e)
  }
  for(const [id,e] of merged){
    const previous=items.get(id)
    items.set(id,!e.info&&previous?.info?{...e,info:previous.info}:e)
  }
  for(const plan of livePages)plan.en.forEach((en,i)=>{const main=items.get(plan.key+':'+(i+1)),extra=items.get('en:'+en)
    if(main&&extra){items.set(main.id,{...main,guests:main.guests??extra.guests,aliases:[...new Set([...(main.aliases||[]),extra.id])]});items.delete(extra.id)}})
  const primaries=[...items.values()].filter(e=>e.source==='official')
  return dedupe([...items.values()].filter(e=>e.source!=='community'||!primaries.some(a=>a.date===e.date&&a.time===e.time&&a.cast.some(id=>e.cast.includes(id))&&
    (e.title.includes('SPARKLE SHOWDOWN')||e.title.includes('つまりは光')||(a.id.startsWith('lantis:')&&e.title.includes('発売記念'))))))
}
export function replyIds(html,profile=official) {
  const entries=entriesOf(html)
  return [...new Set(entries.filter(t=>Array.isArray(t.replyMentions)&&t.replyMentions.some(name=>String(name).toLowerCase()===profile.handle.toLowerCase())&&/^\d{15,21}$/.test(t.inReplyTo)).map(t=>t.inReplyTo))]
}
// These are opt-in leads. Never infer an appearance from ticket deadlines or quoted posts.
export function leads(feeds) {
  const out=[]
  for(const p of [...cast,official])for(const t of feeds[p.id]||[]){
    const s=t.text.split(/[\w ]*\(@[\w]+\)/)[0].normalize('NFKC')
    if(t.repostBy||t.author.toLowerCase()!==p.handle.toLowerCase()||!/出演|ゲスト|生配信|生放送|登壇|開演/.test(s)||/中止|延期|見送り|休演|欠席|締切|発売開始|抽選|受付期間|まで|視聴期限|販売開始|アーカイブ|開場/.test(s))continue
    const matches=[...s.matchAll(/(?:(20\d\d)年)?(\d{1,2})(?:月|\/)(\d{1,2})日?(?:\(.{1,3}?\)|[月火水木金土日]曜日)?\s*(?:開演|放送|配信|から)?\s*(\d{1,2})(?::(\d\d)|時(?:(\d\d)分)?)/g)]
    if(matches.length!==1)continue
    const [,y,m,d,h,mi,mm]=matches[0],post=dayStr(new Date(t.time+32400000))
    let year=Number(y||post.slice(0,4))
    if(!y&&post.slice(5,7)==='12'&&+m<4)year++
    const date=year+'-'+pad(m)+'-'+pad(d),time=pad(h)+':'+(mi||mm||'00')
    const ids=p.id==='283'?matching(s):[p.id]
    if(!ids.length||!isDay(date)||!isAirTime(time)||date<post||date>addDays(post,366))continue
    out.push({id:'post:'+t.id,title:s.slice(0,66),...civil({date,time}),cast:ids,place:'',source:'clue',link:'https://x.com/'+p.handle+'/status/'+t.id,note:'按推文自动提取，请对照原文确认。\n'+t.text.slice(0,1000)})
  }
  return out
}

