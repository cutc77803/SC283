import {airDate,monthEnd} from './airing.js'
import {guestNames,dedupe,showTitle} from './lineup.js'
import {initial,series} from './series.js'
import {cast} from './cast.js'
import {addDays,today,url,isDay,isTime,pad,matching} from './model.js'

export const guideURL=date=>'https://bangumi.imas-db.jp/?date='+date
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#10;/g,' ').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim()
const key=a=>a.k+':'+a.date
const airKey=a=>a.k+':'+(a.time&&a.time<'05:00'?addDays(a.date,-1):a.date)
export function guideRecords(html,day){
  if(!html.includes('data-start-timestamp')&&!html.includes('imas-ipg-date-nav'))throw Error('Schedule')
  const index=new Map()
  for(const [row] of html.matchAll(/<tr id="onAir-[^]*?<\/tr>/g)){
    const timestamp=+row.match(/data-start-timestamp="(\d+)"/)?.[1]
    let k=row.match(/href="\/title\/(\d+)"/)?.[1]
    const label=clean(row),stamp=timestamp&&new Date(timestamp*1000+32400000)
    if(!stamp||!Number.isFinite(+stamp))continue
    const date=stamp.toISOString().slice(0,10),time=stamp.toISOString().slice(11,16)
    if(date<day||date>addDays(day,2))continue
    if(k==='746'&&/フェリーチェ|トゲぇ/.test(label))k='toge'
    if(k==='746'&&/エリカにトゲ|バラぁ/.test(label))k='bala'
    const s=series[k],listed=matching(label)
    if(k==='653'&&!label.includes('関根瞳'))continue
    if(k==='456'&&time==='23:00')continue
    const cancelled=/(?:放送|配信|公演|開催)(?:は|が)?(?:休止|中止)|【(?:中止|休止)】/.test(label)
    if(s?.status==='已结束'||/再放送/.test(label)&&!cancelled)continue
    if(!listed.length&&(!s||s.status==='轮换'))continue
    const who=s&&s.status!=='轮换'?[...new Set([...s.cast,...listed])]:listed
    const ids=who.filter(id=>!label.includes(cast.find(p=>p.id===id).name+'はお休み'))
    if(!ids.length)continue
    const link=url(row.match(/class="notes"><a href="(https:[^"]+)"/)?.[1]?.replace(/&amp;/g,'&'))||guideURL(day)
    const title=clean(row.match(/class="title">([^]*?)<\/a>/)?.[1]||'').slice(0,200)
    if(!title||/学マス|学園アイドルマスター/.test(title))continue
    const place=clean(row.split('</td>')[1]||'').slice(0,52)
    const duration=+row.match(/data-minutes="(\d+)"/)?.[1]||0
    const episode=label.match(/#(\d+)\b/)?.[1]||''
    const regular=clean(row.match(/<small class="additional">([^]*?)<\/small>/)?.[1]||'')
      .replace(/^\(|\)$/g,'').split('※')[0].split(/[、,，]/)
    const visitors=[...row.matchAll(/<span [^>]*data-person-id="\d+"[^>]*>([^<]+)<\/span>/g)]
      .map(m=>clean(m[1])).filter(name=>!label.includes(name+'はお休み'))
    const guests=guestNames([...regular,...visitors].filter(n=>n.length<40&&!/ほかアシスタント|週替|交代|未定|お休み/.test(n)))
    const unknownId=k?'guest'+k+'-'+time.replace(':',''):'undated'+[...title].reduce((n,c)=>(Math.imul(n,31)+c.codePointAt(0))>>>0,0)
    const a={guests,cancelled,k:s?k:unknownId,cast:ids,link,title,place,date,time,episode,duration}
    if(finalMarker(title)||finalMarker(label))a.finale=true
    if(!index.has(key(a)))index.set(key(a),a)
  }
  return [...index.values()]
}
export async function fetchGuide(get,prev=[]){
  const day=today(),kept=new Map(prev.filter(e=>e.date>=addDays(day,-90)).map(a=>[key(a),a]))
  const seen=new Set(),covered=new Set()
  let success=0
  for(const n of [-1,1,3,5,7]){
    const d=addDays(day,n)
    try{
      const rows=guideRecords(await get(guideURL(d)),d)
      success++
      // 05:00 through 04:59 of the third day. Only retire independently observed listings.
      if(rows.length){covered.add(d);covered.add(addDays(d,1))}
      for(const a of rows){kept.set(key(a),a);seen.add(key(a))}
    }catch{}
    if(n<7)await new Promise(r=>setTimeout(r,320))
  }
  for(const [id,a] of kept){
    const air=a.time<'05:00'?addDays(a.date,-1):a.date
    if(a.date<day||seen.has(id)||!covered.has(air)||a.cancelled)continue
    kept.set(id,a.missing?{...a,withdrawn:true}:{...a,missing:true})
  }
  return {episodes:[...kept.values()],incomplete:success<5}
}
const radioKeys=[[/コンパス.*ラジオ/,'compass'],[/まだ寝ちゃだめ/,'1130'],[/FUN\s*MORE\s*TUNE/i,'958'],[/ぽかぽかたいむ/,'711'],[/POP\s*CULTURE\s*RADIO/i,'1114']]
const stations={compass:'FMT',711:'QRR',958:'QRR',1130:'QRR',1114:'SBC'}
const matchesRadio=(title,k)=>radioKeys.find(([,id])=>id===k)?.[0].test(title.normalize('NFKC'))
// Only an explicit final-episode label on an identified listing is evidence.
// No inference from silence, an absent guest, or one cancelled broadcast.
export function finalMarker(text){
  const t=String(text||'').normalize('NFKC').trim()
  if(/再放送|傑作選|振り返|最終回直前|最終回スペシャルの|最終回では|最終回まで|最終回じゃ|(?:コーナー|ドラマ|企画|ゲスト).{0,7}(?:最終回|【終】)/.test(t))return false
  return /(?:【|\[|〔|〈|\()(?:最終回|終|番組終了)(?:】|\]|〕|〉|\))|(?:^|[\s　#・])(?:最終回|最終放送|番組終了)[!！。]*$/.test(t)
}
export function finaleDates(existing=[],updates=[],prior={}){
  const stops={...prior},aired={}
  for(const row of [...existing,...updates]){
    const k=row.k||row.program||row.source==='radio'&&radioKeys.find(([r])=>r.test(String(row.title).normalize('NFKC')))?.[1]
    if(!k||!series[k]?.freq||row.cancelled||row.withdrawn||row.forecast||row.postponed||!isDay(row.date)||/再放送/.test(row.title||''))continue
    const d=airDate(row)
    if((row.finale||finalMarker(row.title))&&(!stops[k]||stops[k]<d))stops[k]=d
    if(!aired[k]||aired[k]<d)aired[k]=d
  }
  for(const k of Object.keys(stops))if(aired[k]>stops[k])delete stops[k]
  return stops
}
export function programCode(k){
  // A guest listing carries the time in its record ID. A change of time must
  // not bypass a stop. Keep distinct named sub-programmes in the catalogue.
  return !series[k]&&/^guest\d+-\d{4}$/.test(k)?k.split('-')[0]:k
}
export function exclusions(updates,radio,prior={},day=today()){
  const blocked=Object.fromEntries(Object.entries(prior).filter(([id])=>id.slice(-10)>=addDays(day,-90)))
  for(const a of updates){
    const id='show:'+key(a)
    if(a.cancelled||a.withdrawn)blocked[id]=a.cancelled?'cancelled':'removed'
    else if(!stations[a.k])delete blocked[id]
  }
  // Override a regular slot only if the station itself publishes a conflicting program there.
  for(const e of programRows([],updates,day)){
    const slots=radio[stations[e.program]]?.slots
    if(!slots||!e.time||e.date<day)continue
    const at=(e.date+e.time).replace(/[-:]/g,'')+'00'
    const slot=slots.find(s=>s.start<=at&&at<s.end)
    if(!slot)continue
    if(slots.some(s=>s.start.slice(0,8)===at.slice(0,8)&&matchesRadio(s.title,e.program))){if(!updates.some(a=>a.cancelled&&'show:'+key(a)===e.id))delete blocked[e.id]}
    else if(blocked[e.id]!=='cancelled')blocked[e.id]='removed'
  }
  return blocked
}
export function programRows(existing,updates=[],day=today(),manual={},offAir={},finales,from){
  finales??=finaleDates(existing,updates)
  const rows=new Map(initial.map(a=>[key(a),a]))
  for(const a of updates){
    const sameShow={'guest737':'vg','guest225':'ctrl','guest474':'live'}[a.k.split('-')[0]]
    if(sameShow&&rows.has(sameShow+':'+a.date)){
      const original=rows.get(sameShow+':'+a.date)
      rows.set(key(original),{...original,...a,k:sameShow,episode:original.episode,link:original.link||a.link,
        place:original.place||a.place,guests:guestNames([...original.guests||[],...a.guests||[]])})
      continue
    }
    const original=rows.get(key(a))
    if(series[a.k]?.freq){
      for(const [id,other] of rows)if(other.k===a.k&&other.date!==a.date&&airKey(other)===airKey(a))rows.delete(id)
    }
    if(a.cancelled||a.withdrawn){rows.set(key(a),a);continue}
    if(a.episode&&series[a.k]){
      for(const [id,other] of rows)if(other.k===a.k&&other.date!==a.date&&other.episode===a.episode)rows.delete(id)
    }
    rows.set(key(a),{...original,...a,episode:a.k.startsWith('guest')&&original?'':a.episode||original?.episode,place:a.place||original?.place})
  }
  const base=[]
  for(const e of existing){
    // The Feb 28 readings share a Feb 27 date field in the listings.
    // Their explicit session labels and the organizer's timetable agree.
    if(['en:506085','en:506086'].includes(e.id)&&e.date==='2027-02-27'&&e.title.includes('ペンを止めるな』2月28日')){
      base.push({...e,date:'2027-02-28'})
      continue
    }
    // The Taipei venue lists 13:00 / 18:00 in UTC+8, while this calendar stores JST.
    // https://okasakimiho.com/news/20261019_02.html
    if(['en:497143','en:497144'].includes(e.id)&&e.date==='2026-12-05'&&e.source==='community'){
      const matinee=e.id==='en:497143'
      base.push({...e,time:matinee?'14:00':'19:00',end:matinee?'15:30':'20:30',short:matinee?'台北ファンミ昼':'台北ファンミ夜',
        note:'入场 '+(matinee?'13:30':'18:30')+'（日本时间）',link:'https://okasakimiho.com/news/20261019_02.html'})
      continue
    }
    const k=e.source==='radio'&&radioKeys.find(([r])=>r.test(e.title.normalize('NFKC')))?.[1]
    if(!k){const title=showTitle(e);base.push(title===e.title?e:{...e,title});continue}
    const a={...e,k,radio:true}
    rows.set(key(a),{...a,guests:a.guests??rows.get(key(a))?.guests})
  }
  // Keep dated guest announcements when a weekly listing only names the host.
  for(const [id,cast,guests,info] of [
    ['917:2026-12-23',['OosakiTenka'],[],'https://x.com/sihow_time/status/2128806545706127628'],
    ['849:2026-12-23',['MitsumineYuika'],[],'https://x.com/sihow_time/status/2128806545706127628'],
    ['731:2026-12-28',[],['海野水玉'],'https://x.com/harehiyo_ch/status/2132430418037428595'],
    ['958:2027-01-02',[],['稲垣好','広瀬裕也'],'https://x.com/fmt_qr/status/2136839703475433672']
  ]){
    const item=rows.get(id)
    if(item&&!item.cancelled&&!item.withdrawn)rows.set(id,{...item,cast:[...new Set([...item.cast,...cast])],
      guests:guestNames([...(item.guests??series[item.k]?.guests??[]),...guests]),info:info===item.link?item.info:info})
  }
  const occupied=new Set([...rows.values()].map(airKey))
  const until=monthEnd(day,1)
  for(const s of Object.values(series)){
    if(!s.freq||s.status==='已结束'||s.status==='休更')continue
    const final=finales[s.k]
    const end=final&&final<=until&&!(manual['plan:'+s.k]?.resumeAfter>=final)?final:until
    const stop=s.time&&s.time<'05:00'?addDays(end,1):end
    const lower=from||addDays(day,-60)
    for(let d=lower>s.day?lower:addDays(s.day,1);d<=stop;d=addDays(d,1)){
      const w=new Date(d).getUTCDay(),days=(Date.parse(d)-Date.parse(s.day))/86400000
      if(s.freq==='weekdays'?w<2:s.freq==='mc'?w!==2||!d.startsWith('2027-01'):s.freq==='friday13'?w!==5||![1,3].includes(Math.ceil(+d.slice(-2)/7)):s.freq==='sunday'?w!==0||+d.slice(-2)>28:days%s.freq!==0)continue
      const a={k:s.k,date:d,time:s.time,duration:s.duration,cast:s.freq==='mc'?s.cast.slice(2):s.cast,forecast:true}
      if(!rows.has(key(a))&&!occupied.has(airKey(a)))rows.set(key(a),a)
    }
  }
  for(const a of rows.values()){
    const s=a.k.startsWith('guest')&&series[a.k]?.day!==a.date?null:series[a.k]
    const id='show:'+key(a)
    if(a.cancelled||a.withdrawn||offAir[id]==='cancelled'||offAir[id]&&!a.radio||!isDay(a.date)||a.time&&!isTime(a.time))continue
    const minutes=a.time&&a.duration?+a.time.slice(0,2)*60+Number(a.time.slice(3))+a.duration:0
    const end=a.end||(minutes?pad(Math.floor(minutes/60)%24)+':'+pad(minutes%60):'')
    const code=stations[a.k]
    const radioId=code?'radio:'+code+':'+(a.date+a.time).replace(/[-:]/g,'')+'00':null
    const title=(s?.title||a.title)+(a.episode&&s?' #'+a.episode:'')
    const tags=s?.tags||''
    const tag=a.time!==s?.time?'':a.k==='1095'?'月–金 24:00–24:07':a.k==='compass'?'月 27:00–27:30':a.k==='711'?'日 24:00–24:30':''
    const alias=a.k==='live'&&a.date==='2026-12-23'?'sc:20261223':radioId
    const rowId=alias&&Object.hasOwn(manual,alias)?alias:id
    base.push({id:rowId,featured:!!a.featured,aliases:alias?[rowId===id?alias:id]:[],source:'program',title,short:s?.short||a.title,tags,program:programCode(a.k),
      guests:guestNames(a.guests??s?.guests),cast:a.cast,date:a.date,time:a.time,end,place:a.place||s?.place,info:a.info,link:a.link||s?.link,note:tag?'JST · '+tag:'',forecast:!!a.forecast})
  }
  return dedupe(base,manual)
}
export function tagList(e){
  const terms=(e.tags??'').split(/[\s,，、]+/).map(t=>t.replace(/^[#＃]/,''))
  if(e.tags===undefined)for(const m of ((e.title||'')+' '+(e.note||'')).matchAll(/[#＃]([\p{L}\p{M}\p{N}_ー]+)/gu))terms.push(m[1])
  return [...new Set(terms.filter(t=>/^[\p{L}\p{M}\p{N}_ー]{1,70}$/u.test(t)&&! /^\d+$/.test(t)))].slice(0,10)
}
export function brief(e){
  if(e.short?.trim())return e.short.trim()
  const t=e.title.replace(/^THE IDOLM@STER SHINY COLORS /i,'').trim()
  if(/ももいろ歌合戦/.test(t))return 'ももいろ歌合戦'
  if(/UZU on STAGE/i.test(t))return 'UZU on STAGE'
  if(/REFRAC7IONS/.test(t))return ('REFRAC7IONS '+(t.match(/DAY\s*\d/i)?.[0]||'')).trim()
  if(/つまりは光/.test(t))return '10-1th LIVE '+(t.match(/DAY\s*\d/i)?.[0]||'')
  if(/SPARKLE SHOWDOWN/i.test(t))return 'SPARKLE SHOWDOWN '+(t.match(/DAY\s*\d/i)?.[0]||'')
  return t.replace(/^【[^】]+】第\d+回公演\s*/,'')
}

