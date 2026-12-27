import {followSources,revisedByPost,applyRevision,combineRevisions,watchLinks,isPlayer} from './track.js'
import {cast,profiles,official} from './cast.js'
import {entriesOf,authorOK,idOK,parseAccount} from './social.js'
import {plain} from './sources.js'
import {addDays,civil,dayStr,isDay,isAirTime,matching,normalize,pad,today,url} from './model.js'
import {fetchAnnouncements} from './announcements.js'
import {guestNames} from './lineup.js'

const minutes=60000
const handles=new Map(profiles.map(p=>[p.handle.toLowerCase(),p]))
const issuers=new Set(('imas_official imas_ch imas_musicradio shinyc_official imassc_prism imassc_official lantis_imassc priconne_redive voicegarage_ch majan_vg sihow_time ryoko_home taigame_vg seasonconceptmh game_de_kanpai '+
  'gunvoltofficial waku2_factory piyo_kikaku rootforr topiastage aoni_official onsenradio tsuchiyarioyt ankmt2026 yusan_obandesu harehiyo_ch rakugodepon fmt_qr pokaradi_qr pachi2kusoubu futsu_vg narinotonaride ovl_bunko princess_azusa yayakitan').split(' '))
const sources=new Map([
  ['tsuchiyarioyt',['ちゃんりおスペース','HiguchiMadoka']],
  ['ankmt2026',['アンこもち','ShiraseSakuya']],
  ['harehiyo_ch',['はれひよ','KomiyaKaho']],
  ['fmt_qr',['ふぁんも','SonodaChiyoko']],
  ['yusan_obandesu',['和久井優の今夜もおばんです','AsakuraTooru']],
  ['princess_azusa',['あず姫だもん','NanakusaNichika']],
  ['yayakitan',['やや綺譚','AketaMikoto']],
  ['narinotonaride',['川口莉奈のあなたのとなりで','LucaIkaruga']]
])
const base='https://x.com/'
const norm=s=>normalize(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const canceled=/出演(?:を|は|が)?(?:見合わ|取りやめ|ございません|キャンセル|辞退)|欠席|休演|延期|中止|放送休止|お休み/
const commerce=/チケット|抽選|応募|申込|締切|販売|受付|当落|グッズ|購入|発売|予約|アーカイブ|視聴期限|再放送|プレゼント|ガシャ|ガチャ|物販/
const stream=/生配信|生放送|同時視聴|放送スタート|ニコ生|第\d+回を配信|配信(?:特番|日時|開始|します|予定|決定|をします|やります|を行います)|スペース配信|音声配信|オンライン(?:サイン会|イベント)|YouTube Live|特別番組|ラジオ出演|出演(?:します|いたします)|放送時間|番組配信/i
const dates=/(?<![\d/])(?:(20\d{2})[年./-])?(\d{1,2})[月./](\d{1,2})日?(?!\d)/g
const times=/(?<!\d)(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分|半)?)(?!\d)/g
function dateOf(m,posted){
  const month=+m[2],day=+m[3]
  let y=+m[1]||+posted.slice(0,4)
  if(!m[1]&&+posted.slice(5,7)>=10&&month<=3)y++
  const d=y+'-'+pad(month)+'-'+pad(day)
  if(!isDay(d)||d<addDays(posted,-1)||d>addDays(posted,366))return
  return d
}
function when(text,posted){
  const ds=[...text.matchAll(dates)],ts=[...text.matchAll(times)]
  if(ds.length>1||!ts.length||ts.length>2)return
  const date=ds.length?dateOf(ds[0],posted):/明日/.test(text)?addDays(posted,1):/本日|今夜|今日|このあと|この後|まもなく/.test(text)?posted:null
  if(!date||ds.length&&ts[0].index<ds[0].index)return
  const clock=match=>{
    const before=text.slice(Math.max(0,match.index-4),match.index)
    const h=+match[1]+(/夜|午後/.test(before)&&+match[1]<12?12:0)
    return pad(h)+':'+pad(match[2]||match[3]||(match[0].endsWith('半')?30:0))
  }
  const time=clock(ts[0]),after=text.slice(ts[0].index+ts[0][0].length).trimStart()
  if(!isAirTime(time)||/開場\s*$/.test(text.slice(0,ts[0].index))||/^(?:(?:生放送|生配信|放送|配信)\s*)?(?:まで|終了|開場|締切)/.test(after))return
  let end=''
  if(ts.length===2){
    // An explicit continuous interval is a single slot. Two separate
    // listings, opening times or ticket deadlines must not be joined.
    const separator=text.slice(ts[0].index+ts[0][0].length,ts[1].index).trim()
    if(!/^(?:~|〜|–|-|から)$/.test(separator))return
    end=clock(ts[1])
    if(!isAirTime(end)||end<=time||+end.slice(0,2)-Number(time.slice(0,2))>10)return
  }
  return civil({date,time,end})
}
const statusLink=t=>base+t.author+'/status/'+t.id
const links=t=>[...new Set([...t.text.matchAll(/https:\/\/[^\s"'<>）】、。]+/g)].map(m=>url(m[0])).filter(Boolean))]
const video=t=>links(t).find(u=>/^https:\/\/(?:(?:www\.)?youtube\.com\/(?:live\/|watch\?v=)|youtu\.be\/|live\.nicovideo\.jp\/watch\/lv|nicochannel\.jp\/[\w-]+\/live\/|x\.com\/i\/spaces\/)/.test(u))
const textOf=t=>t.text.replace(/https?:\/\/\S+/g,' ').normalize('NFKC').replace(/\s+/g,' ').trim()
function safePost(t){
  return idOK(t?.id)&&authorOK(t?.author)&&typeof t.text==='string'&&t.text.length<=12000&&Number.isFinite(t.time)&&t.time>0
}
export function streamFromPost(t){
  if(!safePost(t))return
  const handle=t.author.toLowerCase(),p=handles.get(handle),program=sources.get(handle)
  const text=textOf(t),posted=dayStr(new Date(t.time+32400000))
  const own=p&&p!==official&&p.id===t.member&&!t.repostBy&&!t.quoted
  const shared=t.repostBy&&handles.has(t.repostBy.toLowerCase())||t.quoted
  if(!own&&!issuers.has(handle)&&!shared)return
  // Keep the date and performers in the same announcement. Never assign a
  // program to the person sharing it, or borrow a date from a reply.
  if(canceled.test(text)||/再配信|放送終了|お疲れ様でした|明後日|切り抜き|情報解禁|直前の受付/.test(text))return
  // An explicit appearance without a clock is a date-only listing.
  // Posting time and ticket cutoff times are never used as start times.
  if(own&&!commerce.test(text)&&!text.match(times)){
    const heading=text.match(/[『「]([^」』]{3,90})[」』]/)?.[1]
    const ds=[...text.matchAll(dates)]
    const ticket=links(t).find(u=>/^https:\/\/(?:peatix\.com\/event\/\d+|eplus\.jp\/sf\/detail\/\d+|t\.pia\.jp\/pia\/event\/)/.test(u))
    const memberLive=links(t).find(u=>/^https:\/\/fanicon\.net\/fancommunities\/\d+\/cards\/\d+/.test(u))
    const current=memberLive&&!ds.length&&/会員限定生配信/.test(text)&&/開催中|実施中|ただいま/.test(text)
    const upcoming=ticket&&ds.length===1&&/出演(?:します|いたします|させていただきます)/.test(text)&&dateOf(ds[0],posted)
    const date=current?posted:upcoming
    if(heading&&date)return {id:'air:'+t.id,source:'official',date,time:'',end:'',cast:[p.id],title:heading+(current?' 会員限定生配信':''),link:current?memberLive:ticket,info:statusLink(t),place:current?'Fanicon':'',guests:[],issued:t.time,issuer:handle}
  }
  if(/生配信中|見逃し|実況(?:します|開始|する|予定)|ダイジェスト|放送中.{0,30}この後|放送中.{0,30}このあと/.test(text))return
  const block=text.split(/(?:▼おまけ|ぜひご覧ください!\s*\d+[月/]|次回のチケット|先行受付|チケット販売|配信チケット|アーカイブは|(?:翌|来)週は)/)[0]
  const next=program&&block.includes('次回')?block.slice(block.lastIndexOf('次回')):block
  const online=issuers.has(handle)&&/発売記念オンライン(?:イベント|サイン会)/.test(next)&&/開催いたします|開催します/.test(next)
  if(commerce.test(online?next.replaceAll('発売記念',''):next)||/ありがとう/.test(next)||!stream.test(next)&&!(program&&/次回|放送|生通信/.test(next)))return
  const immediate=/^.{0,4}\d{1,2}:\d\d配信開始/.test(next)
  const slot=when(immediate?'本日 '+next:next,posted)
  if(!slot){
    const ds=[...next.matchAll(dates)]
    const title=next.match(/[『「]([^」』]{4,85})[」』]/)?.[1]
    const date=ds.length===1&&dateOf(ds[0],posted)
    const actor=own&&/出演します|出演いたします|配信します|配信を行います/.test(next)
    const ids=actor?[p.id]:issuers.has(handle)&&/出演者|出演:|ゲスト|キャスト/.test(next)?matching(next):[]
    if(!date||!ids.length||!title||next.match(times)||!/生配信|生放送|同時視聴|特番/.test(next)||!/決定|時間未定|日時未定|時刻未定|後日|開催|出演します|配信します/.test(next)||/まで|昼の部|夜の部|公演中止|予定変更/.test(next))return
    const link=video(t)||statusLink(t)
    return {id:'air:'+t.id,source:'official',date,time:'',end:'',cast:ids,title,link,info:link===statusLink(t)?'':statusLink(t),place:'',guests:[],issued:t.time,issuer:handle}
  }
  const explicit=matching(next)
  const castIds=own?[p.id]:explicit
  if(program&&norm(text).includes(norm(program[0])))castIds.push(program[1])
  if(!own&&!issuers.has(handle)&&(!/出演(?:者)?\s*[:：]|【出演者】|【ゲスト】|ゲスト\s*[:：]/.test(next)||!video(t)||!explicit.length))return
  if(!castIds.length||/昼のみ|夜のみ|[12]部ゲスト|昼の部|夜の部|第[一二12]部/.test(next))return
  if(own&&!/出演(?:します|いたします|させて)|配信(?:します|をします|を行います|やります|です|予定)|生配信|同時視聴会|スペース配信/.test(next))return
  if(!own&&!program&&!online&&!/出演|ゲスト|パーソナリティ|MC|登壇|生放送|放送スタート|お迎え|と.*生配信/i.test(next))return
  const name=next.match(/[『「]([^」』]{4,95})[」』]/)?.[1]||next.match(/[#＃]([\p{L}\p{N}_ー]{3,36})/u)?.[1]
  const selfTitle=own&&/(?:生配信|配信|同時視聴会)(?:します|やります|をします|を行います)/.test(next)?p.name+' '+(/同時視聴/.test(next)?'同時視聴会':'配信'):''
  const title=(program?.[0]||name||selfTitle).replaceAll('#','').trim()
  if(!title||/^[0-9/]+$/.test(title)||cast.some(p=>norm(title)===norm(p.name)))return
  const link=video(t)||statusLink(t)
  return {id:'air:'+t.id,source:!own&&!issuers.has(handle)?'clue':'official',...slot,cast:[...new Set(castIds)],title,link,info:link===statusLink(t)?'':statusLink(t),place:'',guests:[],issued:t.time,issuer:handle}
}
export function indexPosts(html){
  return entriesOf(html).flatMap(r=>{
    const author=r.screenName
    if(!authorOK(author)||!issuers.has(author.toLowerCase()))return []
    let text=String(r.displayText||r.displayTextBody||'').replace(/\t(?:START|END)\t/g,'')
    for(const u of r.urls||[])if(u.url&&u.expandedUrl)text=text.replaceAll(u.url,u.expandedUrl)
    return [{author,id:r.id,text,time:+r.createdAt*1000}]
  })
}

export const festivalURL='https://fes.priconne-redive.jp/'
export const festivalData='https://fes2027.g.kuroco.app/rcms-api/1/site_data?_lang=ja'
export function festivalShows(html,data){
  const header=html.match(/<meta\s+name="description"\s+content="([^"]+)"/i)?.[1]||''
  const m=header.normalize('NFKC').match(/プリコネフェス(2027)[』」]?\s*(\d{1,2})\/(\d{1,2})/)
  if(!m||!Array.isArray(data?.cast)||!data.schedule?.length||!data.news?.some(n=>n.subject?.includes('プリコネフェス'+m[1])))return []
  const date=m[1]+'-'+pad(m[2])+'-'+pad(m[3])
  const names=data.cast.map(c=>String(c.subject||'').split('/')[0].trim())
  const ids=cast.filter(p=>names.some(n=>normalize(n)===normalize(p.name))).map(p=>p.id)
  if(!isDay(date)||!ids.length)return []
  const start=data.schedule.find(e=>e.subject?.includes('オープニング'))?.start_time
  const players=watchLinks(JSON.stringify(data.btn||[]))
  return [{id:'prifes:'+m[1],title:'プリコネフェス'+m[1]+' Starring!',short:'プリコネフェス'+m[1],date,time:/^([01]\d|2[0-3]):[0-5]\d$/.test(start)?start:'',end:'',
    source:'official',featured:true,cast:ids,guests:guestNames(names),place:'YouTube Live / X Live',link:players.length===1?players[0]:festivalURL,home:festivalURL,info:'https://x.com/priconne_redive/status/2136785667543933348'}]
}
const channel=/^https:\/\/ch\.nicovideo\.jp\/(voicegarage|onetone)\/blomaga\/(ar\d{6,9})(?:[?#].*)?$/
export function channelShows(html,link){
  const origin=channel.exec(link)
  if(!origin)return []
  const text=plain(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')).normalize('NFKC')
  const headline=plain(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]).normalize('NFKC')
  const single=headline.match(/『([^』]{2,98})』\s*【出演(?:者)?\s*:\s*([^】]{2,135})】/)
  if(single&&!canceled.test(headline)){
    const intro=text.split('『'+single[1]+'』').map(s=>s.match(/^\s*を\s*(20\d{2}年\d+月\d+日.{0,9}?\d{1,2}(?::\d\d|時(?:\d+分)?))\s*より(?:生)?配信/)).find(Boolean)
    const slot=intro&&when(intro[1],intro[1].slice(0,4)+'-01-01')
    const ids=matching(single[2])
    const players=watchLinks(html)
    if(slot&&ids.length)return [{id:'nico:'+origin[2]+':0',source:'official',title:single[1],cast:ids,guests:guestNames(single[2].split(/[・、]/)),link:players.length===1?players[0]:link,info:link,...slot,place:'ニコニコ生放送'}]
  }
  const part=text.match(/(?:公演情報|イベント情報)[>〉》】]?\s*日程\s*:\s*((?:20\d{2})年\d{1,2}月\d{1,2}日)[^:]{0,42}公演時間\s*:\s*([^<>]{1,150}?)\s*出演(?:者)?\s*:\s*([^<>]{1,200})/)
  if(!part||canceled.test(part[0]))return []
  const date=part[1].replace(/(20\d\d)年(\d+)月(\d+)日/,(_,y,m,d)=>y+'-'+pad(m)+'-'+pad(d))
  const title=plain(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]).match(/[『「]([^」』]+)[」』]/)?.[1]
  const stages=[...part[2].matchAll(/(?:^|[／/])\s*([^=:/]{0,22})[=:]?\s*(\d{1,2}:\d\d)\s*開演/g)]
  const ids=matching(part[3].split(/公式X|視聴|チケット/)[0])
  if(!title||!ids.length||!isDay(date)||!stages.length||stages.length>1&&!/共通|両公演/.test(part[3]))return []
  return stages.flatMap(([,label,at],i)=>{
    const time=at.padStart(5,'0')
    if(!isAirTime(time))return []
    return [{id:'nico:'+origin[2]+':'+i,source:'official',title:title+' '+label.trim(),cast:ids,link,...civil({date,time,end:''}),place:text.includes('ZAIKO')?'ZAIKO':''}]
  })
}

export const searchURL=p=>'https://search.yahoo.co.jp/realtime/search?p='+encodeURIComponent(p.name+' (生配信 OR 生放送 OR 同時視聴 OR ゲスト OR 出演 OR 延期 OR 中止)')+'&ei=UTF-8'
const videoKey=e=>e.link?.match(/(?:youtu\.be\/|youtube\.com\/(?:live\/|watch\?v=)|nicovideo\.jp\/watch\/)([\w-]+)/)?.[1]
const common=(a,b)=>a.cast.some(id=>b.cast.includes(id))
const sameProgram=(a,b)=>a.id===b.id||a.date===b.date&&(
  !!a.link&&a.link===b.link&&common(a,b)&&(!a.time||!b.time)&&/^https:\/\/(?:peatix\.com\/event|fanicon\.net\/fancommunities)\//.test(a.link)||
  videoKey(a)&&videoKey(a)===videoKey(b)||common(a,b)&&(
    !!a.time&&a.time===b.time&&(!a.id.startsWith('air:')||!b.id.startsWith('air:')||a.issuer===b.issuer)||
    (!a.time||!b.time)&&[a.short,a.title].filter(Boolean).some(v=>norm(v).length>=4&&norm(v)===norm(b.title))))
// Persist confirmed programs beyond the post retention window. A failed source
// cannot erase an event. A known time is not lost to a later date-only notice.
export function mergeStreams(saved,items,calendar,day=today()){
  const rows=saved.filter(e=>!calendar.some(v=>!v.forecast&&v.id!==e.id&&sameProgram(v,e)))
  for(const e of items){
    if(!e||e.date<addDays(day,-14)||e.date>addDays(day,366))continue
    const known=calendar.find(v=>!v.forecast&&sameProgram(v,e))
    if(known&&(known.id!==e.id||known.time&&!e.time&&known.date===e.date&&!e.cancelled&&!e.postponed&&!isPlayer(e.link)&&!e.cast.some(k=>!known.cast.includes(k))))continue
    if(known&&known.id===e.id&&known.date===e.date&&known.time===e.time&&!e.cast.some(k=>!known.cast.includes(k))&&known.cast.length===e.cast.length&&
      !!known.cancelled===!!e.cancelled&&!!known.postponed===!!e.postponed&&(!isPlayer(e.link)||known.link===e.link)&&
      (!e.guests||guestNames(e.guests).slice().sort().join()===guestNames(known.guests).slice().sort().join())&&
      (e.source!=='community'||e.title===known.title&&e.place===known.place&&e.end===known.end)){
      const old=rows.findIndex(v=>v.id===e.id)
      if(old>=0)rows.splice(old,1)
      continue
    }
    const i=rows.findIndex(v=>sameProgram(v,e))
    if(i<0){rows.push(e);continue}
    const old=rows[i]
    if(old.source!=='clue'&&e.source==='clue'||old.source===e.source&&old.issued>e.issued)continue
    rows[i]={...old,...e,id:old.id,time:e.time||(old.date===e.date?old.time:''),link:isPlayer(old.link)&&!isPlayer(e.link)?old.link:e.link}
  }
  return rows.filter(e=>e.date>=addDays(day,-30)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,320)
}
export function withStreams(rows,index,includeClues=false){
  if(!index?.events?.length)return rows
  const extra=new Map(index.events.filter(e=>includeClues||e.source!=='clue').map(e=>[e.id,e]))
  return rows.map(row=>{
    const newer=extra.get(row.id)
    if(!newer)return row
    extra.delete(row.id)
    return {...row,...newer,time:newer.time||(newer.date===row.date?row.time:''),info:newer.info||row.info,short:row.short||newer.short,
      guests:newer.guests?.length?newer.guests:row.guests,link:isPlayer(newer.link)?newer.link:row.info&&row.link?row.link:newer.link||row.link}
  }).concat([...extra.values()])
}
// Match a correction to a specific date and program. Never treat a cast
// change as a cancellation of the entire performance.
export function lineupUpdates(t,rows){
  if(!safePost(t)||!issuers.has(t.author.toLowerCase()))return []
  const text=textOf(t),postDay=dayStr(new Date(t.time+32400000))
  const ds=[...text.matchAll(dates)]
  const date=ds.length===1?dateOf(ds[0],postDay):!ds.length&&/本日|今日/.test(text)?postDay:null
  if(!date)return []
  const forDay=rows.filter(e=>e.date===date&&e.cast.length&&!e.cancelled&&!e.forecast)
  const byLink=video(t)
  const updates=[]
  if(/出演を見合わせ|出演(?:は|が)ございません|出演辞退|出演を取りやめ|欠席いたします/.test(text)){
    const part=text.split(/出演を見合わせ|出演(?:は|が)ございません|出演辞退|出演を取りやめ|欠席いたします/)[0].split(/[』」]/).at(-1)
    const names=matching(part)
    if(names.length!==1)return []
    const id=names[0]
    const matches=forDay.filter(e=>e.cast.includes(id)&&
      (!/夜の部|昼の部/.test(text)||text.includes('夜の部')===e.title.includes('夜の部')&&text.includes('昼の部')===e.title.includes('昼の部'))&&
      (byLink&&videoKey(e)&&videoKey(e)===videoKey({link:byLink})||
      [e.title,e.short].some(v=>v&&norm(v).length>=5&&norm(text).includes(norm(v.replace(/^【出演者変更】/,'').replace(/(?:夜|昼)の部$/,''))))))
    if(matches.length===1)updates.push({id:matches[0].id,remove:[id]})
  }else if(/お互いの番組にゲスト出演|相互ゲスト/.test(text)&&!canceled.test(text)){
    const guests=matching(text)
    const videos=new Set(links(t).map(v=>v.split('?')[0]))
    const slots=[...text.matchAll(times)].map(m=>pad(m[1])+':'+pad(m[2]||m[3]||0))
    const pair=forDay.filter(e=>slots.includes(e.time)&&videos.has(e.link?.split('?')[0])&&e.cast.some(id=>guests.includes(id)))
    if(guests.length===2&&pair.length===2&&guests.every(id=>pair.some(e=>e.cast.includes(id)))){
      for(const e of pair)updates.push({id:e.id,add:guests})
    }
  }
  return updates.map(change=>({...change,date,link:statusLink(t),issued:t.time}))
}
export function adjustLineup(rows,index){
  if(!index?.updates?.length)return rows
  const edits=new Map(index.updates.map(change=>[change.id,change]))
  return rows.map(e=>applyRevision(e,edits.get(e.id)||e.aliases?.map(id=>edits.get(id)).find(Boolean)))
}

export const accountSearch=handle=>'https://search.yahoo.co.jp/realtime/search?p='+encodeURIComponent('id:'+handle)+'&ei=UTF-8'
const detailCadence=60000
export function enDetail(html,e){
  if(!html.includes('/events/'+e.id.slice(3))||!html.includes('イベント詳細'))throw Error('Unconfirmed event')
  // The heading can also be quoted inside ticket instructions.
  const body=html.match(/<h2[^>]*>\s*イベント詳細\s*<\/h2>[\s\S]*?<table\b[^>]*>([\s\S]*?)<\/table>/i)?.[1]
  if(!body)throw Error('Missing details table')
  const title=plain(html.match(/<h2>([\s\S]*?)<\/h2>/)?.[1])
  const date=body.match(/>(20\d\d-\d\d-\d\d)(?:&nbsp;|\s|<)/)?.[1]
  const part=body.match(/<ul class="actors[^"]*">([\s\S]*?)<\/ul>/)?.[1]||''
  const ids=cast.filter(p=>part.includes('/'+p.actor+'"')).map(p=>p.id)
  if(!title||!isDay(date)||!ids.length||!common(e,{cast:ids}))throw Error('Incomplete program')
  const text=plain(body.split('開催場所')[0])
  const at=text.match(/開演\s*(\d{1,2}:\d\d)/)?.[1]?.padStart(5,'0')
  const end=text.match(/終演\s*(\d{1,2}:\d\d)/)?.[1]?.padStart(5,'0')
  const labeled=title.match(/(\d{1,2})月(\d{1,2})日\s+\d{1,2}:\d\d/)
  if(labeled&&date.slice(5)!==pad(labeled[1])+'-'+pad(labeled[2]))return e
  const slot=civil({date,time:isAirTime(at)?at:'',end:isAirTime(end)?end:''})
  const place=plain(body.match(/<a href="\/places\/\d+">([^<]+)/)?.[1]).replace(/^(!_)+/,'')
  const players=watchLinks(body)
  return {...e,...slot,cast:ids,place:place||e.place,title,
    cancelled:/^【(?:開催|公演)?中止】/.test(title),postponed:/^【(?:開催|公演)?延期】/.test(title),
    ...(players.length===1&&/配信URL|視聴ページ|配信ページ/.test(body)?{link:players[0],info:'https://www.eventernote.com/events/'+e.id.slice(3)}:{})}
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function batches(tasks,wait,limit=3){
  let cursor=0
  await Promise.all(Array.from({length:Math.min(limit,tasks.length)},async()=>{
    while(cursor<tasks.length){
      await tasks[cursor++]()
      if(wait&&cursor<tasks.length)await pause(wait)
    }
  }))
}
export async function scanStreams(get,{feeds={},previous={},calendar=[],now=Date.now(),force=false,lookup=true,defer=false,delay=0,profilePage,progress=()=>{}}){
  const day=dayStr(new Date(now+32400000)),events=[],posts=new Map()
  const accept=t=>{
    if(!safePost(t)||t.time<now-15*86400000||t.time>now+5*minutes)return
    const old=posts.get(t.id)
    if(!old||(!t.quoted&&!t.repostBy&&t.member&&(old.quoted||old.repostBy))||
      (t.text.length>old.text.length&&!!t.quoted===!!old.quoted&&!!t.repostBy===!!old.repostBy))posts.set(t.id,t)
  }
  const ingest=t=>{accept(t);if(t.quote)accept({...t.quote,quoted:true})}
  for(const profile of profiles)for(const t of feeds[profile.id]||[])ingest(t)
  let cursor=Number(previous.cursor)||0
  const stats={accounts:0,names:0,profiles:0,indexes:0,links:0,failed:[],at:now,...(force?{coverage:{}}:{})}
  const failed=k=>{if(!stats.failed.includes(k))stats.failed.push(k)}
  const visited=Object.fromEntries(Object.entries(previous.visited||{}).filter(([,at])=>at>now-86400000))
  const listings=withStreams(calendar,previous)
  const active=adjustLineup(listings,previous)
  const plan=lookup?followSources(active,visited,now,force):[]
  const due=k=>force||!(visited[k]>now-30*minutes)
  const news=new Set(),blogs=new Set()
  async function retryRead(url){
    try{return await get(url)}catch(err){
      if(!delay||!force||/HTTP 4(?!04)/.test(err.message))throw err
      await pause(950)
      return get(url)
    }
  }
  if(lookup){
    const jobs=[],lateProfiles=[]
    const actorBatch=force?cast:Array.from({length:3},()=>cast[cursor++%cast.length])
    const check=(p,own)=>async()=>{
      if(own){
        // Both public sources are head-only. Manual calendar checks never
        // touch post read state, profile cursors or the auto-feed setting.
        const results=await Promise.allSettled([
          retryRead(accountSearch(p.handle)).then(page=>parseAccount(page,p)),
          ...(profilePage?[profilePage(p,get)]:[])
        ])
        for(const r of results)if(r.status==='fulfilled')r.value.forEach(ingest)
        if(force)stats.coverage[p.id]={...stats.coverage[p.id],index:results[0].value?.length??null,profile:results[1]?.value?.length??null}
        if(results[0].status==='fulfilled')stats.indexes++
        if(results[1]?.status==='fulfilled')stats.profiles++
        else if(force&&profilePage&&results[1]?.status==='rejected'&&
            /timeout|timed out|aborted|failed to fetch|networkerror|HTTP 5\d\d/i.test(results[1].reason?.message||results[1].reason?.name||'')){
          // Retry only the unavailable head after the rest of the roster. Never
          // retry a 429 or a private profile. Keep the independent public index.
          lateProfiles.push(async()=>{
            try{
              const rows=await profilePage(p,get)
              rows.forEach(ingest)
              stats.profiles++
              stats.coverage[p.id].profile=rows.length
              if(stats.coverage[p.id].index===null){
                stats.accounts++
                stats.failed=stats.failed.filter(v=>v!=='@'+p.name)
              }
            }catch{}
          })
        }
        if(results.some(r=>r.status==='fulfilled'))stats.accounts++
        else failed('@'+p.name)
      }else{
        try{
          const hits=indexPosts(await retryRead(searchURL(p)))
          if(force)stats.coverage[p.id]={...stats.coverage[p.id],mentions:hits.length}
          hits.forEach(accept)
          stats.names++
        }catch{failed(p.name)}
      }
      if(force)await progress({...stats,failed:stats.failed.slice()})
    }
    if(force)for(const profile of profiles)jobs.push(check(profile,true))
    for(const p of actorBatch)jobs.push(check(p,false))
    for(const q of plan.filter(q=>q.kind==='issuer'&&!handles.has(q.link)&&issuers.has(q.link)).slice(0,force?Infinity:2)){
      jobs.push(async()=>{
        try{
          indexPosts(await get(accountSearch(q.link))).forEach(accept)
          visited[q.key]=now;stats.links++
        }catch{failed(q.key)}
      })
    }
    await batches(jobs,delay)
    if(lateProfiles.length){
      stats.retried=lateProfiles.length
      await batches(lateProfiles,delay,2)
      await progress({...stats,failed:stats.failed.slice()})
    }
    for(const q of plan){
      if(q.kind==='news')news.add(q.key)
      if(q.kind==='blog')blogs.add(q.link)
    }
  }
  const sorted=[...posts.values()].sort((a,b)=>a.time-b.time)
  for(const t of sorted){
    const author=t.author.toLowerCase(),trusted=issuers.has(author)||handles.has(author)
    if(!trusted&&!t.repostBy&&!t.quoted)continue
    for(const link of links(t)){
      const path=link.match(/^https:\/\/idolmaster-official\.jp\/news\/(01_\d{3,8})(?:\.html)?\/?(?:[?#].*)?$/)?.[1]
      if(path&&due(path)&&/視聴会|配信|特番|生放送|出演|中止|延期/.test(t.text))news.add(path)
      const blog=channel.exec(link)
      if(blog&&due(blog[2])&&/出演|ゲスト|生放送|生配信|公演/.test(t.text))blogs.add(link.split(/[?#]/)[0])
    }
  }
  if(lookup){
    const articles=await fetchAnnouncements(get,listings,force?0:previous.newsAt,now,[...news].slice(0,force?Infinity:3))
    events.push(...articles.events.map(e=>({...e,checked:now})))
    if(articles.incomplete)failed('idolmaster-official.jp')
    for(const path of articles.checked){visited[path]=now;stats.links++}
    const jobs=[...blogs].slice(0,force?Infinity:2).map(link=>async()=>{
      const key=channel.exec(link)[2]
      try{
        const result=channelShows(await get(link),link)
        if(!result.length&&plan.some(q=>q.key===key))throw Error('Invalid channel')
        for(const row of result){
          const existing=listings.find(e=>e.info===link&&!e.id.startsWith('nico:')&&common(e,row))
          events.push(existing&&result.length===1?{...existing,date:row.date,time:row.time,cast:row.cast,guests:row.guests||existing.guests,...(isPlayer(row.link)?{link:row.link}:{})}:row)
        }
        visited[key]=now;stats.links++
      }catch{failed(key)}
    })
    if(day<='2027-02-13'&&(!visited.festival||now-visited.festival>=2*60*minutes||plan.some(q=>q.kind==='festival')||force))jobs.push(async()=>{
      try{
        const [html,data]=await Promise.all([get(festivalURL),get(festivalData)])
        const result=festivalShows(html,JSON.parse(data))
        if(!result.length)throw Error('Festival format')
        events.push(...result.map(e=>({...e,checked:now})))
        visited.festival=now;stats.links++
      }catch{failed('prifes')}
    })
    // The full 28-person listing scan covers every Eventernote index.
    // Recheck urgent or missing slots on their detail pages independently.
    const details=plan.filter(q=>q.kind==='en'&&(!force||q.cadence<=120*detailCadence))
    for(const q of details.slice(0,force?Infinity:3))jobs.push(async()=>{
      try{
        events.push({...enDetail(await retryRead(q.link),q.rows[0]),checked:now})
        visited[q.key]=now;stats.links++
      }catch{failed(q.rows[0]?.short||q.rows[0]?.title||q.key)}
    })
    await batches(jobs,delay,2)
    previous={...previous,newsAt:articles.at}
  }
  const changes=[],working=adjustLineup(withStreams(calendar,{events:mergeStreams(previous.events||[],events,calendar,day)}),previous).slice()
  for(const t of sorted){
    const by=t.author.toLowerCase()
    const patch=revisedByPost(t,working,cast,issuers.has(by))
    const mutual=/お互い|相互ゲスト/.test(t.text)?lineupUpdates(t,working):[]
    if(patch||mutual.length){
      for(const delta of (patch?[patch]:mutual)){
        const i=working.findIndex(e=>e.id===delta.id)
        if(i<0)continue
        working[i]=applyRevision(working[i],delta)
        changes.push(delta)
      }
      continue
    }
    const event=streamFromPost(t)
    if(!event)continue
    if(working.some(e=>sameProgram(e,event)||e.id==='air:'+t.id))continue
    if(/(?:変更前|変更後|振替日時|配信延期|時間変更|追加出演|出演者追加)/.test(textOf(t)))continue
    events.push(event)
    working.push(event)
  }
  function finish(current=previous,base=calendar){
    const latest=new Map((current.updates||[]).filter(e=>(e.newDate||e.date)>=addDays(day,-30)).map(e=>[e.id,e]))
    for(const edit of changes)latest.set(edit.id,combineRevisions(latest.get(edit.id),edit))
    const timing=lookup?{cursor:cursor%cast.length,visited,missed:stats.failed.length,at:now,newsAt:previous.newsAt,stats,...(force?{audit:stats}:{})}:{}
    return {...current,...timing,updates:[...latest.values()].sort((a,b)=>a.issued-b.issued).slice(-400),events:mergeStreams(current.events||[],events,base,day)}
  }
  return defer?finish:finish()
}
