// Pure functions shared by the extension and the public schedule service.
// A correction is evidence about one existing occurrence, not a new show.
const minute=60000
const compact=s=>(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const unique=a=>[...new Set(a)]
const stamp=ms=>new Date(ms+32400000).toISOString().slice(0,10)
const shifted=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
const pad2=n=>String(n).padStart(2,'0')
const usableDay=s=>Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const roleURL=/^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})\/status\/\d+/i
const role=e=>e.issuer||[e.info,e.link].map(u=>roleURL.exec(u)?.[1]?.toLowerCase()).find(Boolean)
const brand=new Set(['shinyc_official','imassc_prism','imassc_official','imas_official','imas_ch','lantis_imassc'])
const symbols=/【(?:出演者変更|重要|中止|開催中止|延期)】|(?:夜|昼)の部$| #\d+$/g
const livePattern=/https:\/\/(?:(?:www\.)?youtube\.com\/(?:live\/|watch\?v=)|youtu\.be\/|live\.nicovideo\.jp\/watch\/lv|nicochannel\.jp\/[\w-]+\/live\/|x\.com\/i\/spaces\/)[\w-]+/g
export function watchLinks(text){
  return unique((text||'').match(livePattern)||[])
}
export function isPlayer(u){
  return !!u&&watchLinks(u).some(link=>u.startsWith(link)&&/^(?:[?&#/]|$)/.test(u.slice(link.length)))
}
function calendarDates(text,posted){
  const out=[]
  for(const m of text.matchAll(/(?<![\d/])(?:(20\d\d)[年./-])?(\d{1,2})[月./-](\d{1,2})日?(?!\d)/g)){
    const y=+m[1]||+posted.slice(0,4)+(+posted.slice(5,7)>=10&&+m[2]<=3?1:0)
    const d=y+'-'+pad2(m[2])+'-'+pad2(m[3])
    if(!usableDay(d))return null
    out.push({d,i:m.index})
  }
  if(!out.length){
    if(/明後日/.test(text))return null
    if(/本日|今日|今夜|この後|明日/.test(text))out.push({d:/明日/.test(text)?shifted(posted,1):posted,i:0})
  }
  return out
}
function clocks(text){
  const out=[]
  for(const m of text.matchAll(/(?<!\d)(\d{1,2})(?::(\d\d)|時(?:(\d{1,2})分|半)?)(?!\d)/g)){
    const before=text.slice(Math.max(0,m.index-12),m.index),after=text.slice(m.index+m[0].length)
    if(/開場|入場|販売|予約|購入|受付|締切|終了/.test(before.slice(-6))||/^\s*(?:まで|開場|受付|発売|終了|締切)/.test(after))continue
    const h=+m[1]+(/(?:午後|夜)\s*$/.test(before)&&+m[1]<12?12:0)
    const min=+(m[2]||m[3]||(m[0].endsWith('半')?30:0))
    if(h>28||min>59)return null
    out.push({t:pad2(h%24)+':'+pad2(min),late:h>=24,i:m.index})
  }
  return out
}
export function intervalFor(e,now){
  if(!e.time||e.postponed)return 120*minute
  const remaining=Date.parse(e.date+'T'+e.time+':00+09:00')-now
  return minute*(remaining<=2*3600000?5:remaining<=86400000?15:remaining<=7*86400000?120:remaining<=30*86400000?360:720)
}
export function followSources(rows,visited,now,force=false){
  const grouped=new Map()
  for(const e of rows){
    if(e.forecast||e.cancelled&&!e.postponed||e.date<shifted(stamp(now),e.postponed?-30:0)||['personal','edit','clue','shared'].includes(e.source))continue
    const add=(key,kind,link)=>{
      const prev=grouped.get(key)
      const cadence=intervalFor(e,now)
      if(prev){if(!prev.rows.includes(e))prev.rows.push(e);prev.cadence=Math.min(prev.cadence,cadence)}
      else grouped.set(key,{key,kind,link,rows:[e],cadence,last:visited[key]||0})
    }
    const by=e.origin||role(e)
    if(by&&/^\w{1,15}$/.test(by))add('issuer:'+by,'issuer',by)
    for(const u of new Set([e.info,e.link,e.home].filter(Boolean))){
      const article=u.match(/^https:\/\/idolmaster-official\.jp\/news\/(01_\d{3,8})(?:\.html)?\/?(?:[?#].*)?$/)
      const blog=u.match(/^https:\/\/ch\.nicovideo\.jp\/(?:voicegarage|onetone)\/blomaga\/(ar\d{6,9})(?:[?#].*)?$/)
      const en=u.match(/^https:\/\/www\.eventernote\.com\/events\/(\d+)$/)
      if(article)add(article[1],'news','https://idolmaster-official.jp/news/'+article[1])
      if(blog)add(blog[1],'blog',u.split(/[?#]/)[0])
      if(en&&e.id==='en:'+en[1])add(e.id,'en',u)
    }
    if(e.id==='prifes:2027')add('festival','festival','')
  }
  // Entries with no previous check are spread over the first interval. Urgent
  // rows and overdue retries take priority. A manual request ignores the clock.
  return [...grouped.values()].filter(q=>force||!q.last||q.last>now||now-q.last>=q.cadence)
    .sort((a,b)=>{
      const rank=q=>!q.last?(q.cadence<=15*minute?10:2):(now-q.last)/q.cadence
      return rank(b)-rank(a)||a.cadence-b.cadence
    })
}
function sessionMatches(e,text){
  for(const m of text.matchAll(/(昼|夜)(?:の部|公演)|第([12一二])部|DAY\s*([1-9])/ig)){
    const pair=m[1]?new RegExp(m[1]+'(?:の部|公演|[)）])'):m[2]?new RegExp('第'+(/[1一]/.test(m[2])?'[1一]':'[2二]')+'部'):new RegExp('day\\s*'+m[3],'i')
    if(!pair.test(e.title))return false
  }
  return true
}
function matchesName(e,normalized){
  return [e.short,e.title].some(v=>{
    const k=compact(v?.replace(symbols,''))
    return k.length>=4&&normalized.includes(k)
  })
}
export function revisedByPost(t,rows,people,issuer=false){
  if(!t?.text||!/^\d{12,22}$/.test(t.id)||!Number.isFinite(t.time)||!/^\w{1,15}$/.test(t.author))return
  const by=t.author.toLowerCase()
  const person=people.find(p=>p.handle.toLowerCase()===by&&p.id===t.member&&!t.repostBy&&!t.quoted)
  const text=t.text.normalize('NFKC').replace(/https?:\/\/\S+/g,' ').replace(/\s+/g,' ').trim()
  if(!text||/切り抜き|ダイジェスト|実況(?:します|開始|する|予定)|振り返り動画|見逃し配信|前回の放送|告知動画|名場面集|もしも|中止では|中止の場合|中止となる場合|中止の可能性|延期の場合|予定通り|無事終了|再放送|中止しません/.test(text))return
  const ds=calendarDates(text,stamp(t.time)),ts=clocks(text)
  if(!ds||!ts||ds.length>2||ts.length>2)return
  // Recaps often advertise a later episode but link to tonight's replay.
  if(ds.length&&ds[0].d!==stamp(t.time)&&/今夜|今日|本日|ただいま|このあと|この後/.test(text)&&!/振替|延期|変更/.test(text))return
  if(/ありがとうございました|ご視聴感謝/.test(text)&&/次回|次の放送/.test(text))return
  const shift=/変更|延期|振替|移動|繰り下げ|繰り上げ|訂正|→|⇒/.test(text)
  const singleMove=ds.length===1&&/日程変更|変更後|振替先|(?:日程|開催日|配信日|放送日|公演日)(?:は|が|を)?.{0,26}に変更|(?:\d+日|\d+\/\d+)(?:\([月火水木金土日]\))?(?:\s+\d{1,2}:\d\d)?に変更/.test(text)
  const resuming=/振替(?:公演|配信|日|放送|先)|再開決定|再決定|開催再決定|延期先/.test(text)
  const postponed=/(?:開催|放送|配信|公演|イベント)(?:の|を|は)?延期|延期(?:となり|いたし|します|のお知らせ|決定)|【延期】/.test(text)
  const cancel=/(?:開催|放送|配信|公演|イベント)(?:の|を|は|が|をもって)?(?:中止|休止)|(?:中止|休止)(?:となり|いたし|します|のお知らせ|決定)|【中止】/.test(text)
  const videos=watchLinks(t.text)
  const guest=/追加出演|出演者追加|出演者第|出演者情報|第[一二三123]弾(?:出演|キャスト)|ゲスト|追加キャスト|出演決定|出演者[ :]|キャスト追加/.test(text)
  const departure=/出演辞退|出演を見合わせ|出演(?:は|が)ございません|欠席いたします|出演を取りやめ|休演/.test(text)
  if(!cancel&&!postponed&&!resuming&&!guest&&!departure&&!shift&&!videos.length&&!/開演|放送|開始|配信|開幕/.test(text))return
  if(!departure&&/物販|チケット|応募|申込|予約|購入|視聴期限|アーカイブ|締切|発売日|グッズ|配信終了/.test(text)&&!/(?:開催|放送|配信|公演)中止/.test(text))return
  if(ds.length===2&&!shift||ts.length===2&&!shift)return
  const normalized=compact(text)
  const tagged=unique(people.filter(p=>normalized.includes(compact(p.name))).map(p=>p.id))
  const originURL='https://x.com/'+t.author+'/status/'+t.id
  const candidates=rows.filter(e=>{
    if(e.forecast||!e.postponed&&e.date<shifted(stamp(t.time),-1)||e.source==='clue'||!e.cast?.length||!sessionMatches(e,text))return false
    const same=e.issuer===by||role(e)===by||e.origin===by
    const official=brand.has(by)&&(e.id.startsWith('news:')||/シャニマス|シャイニーカラーズ|SHINY COLORS/i.test(e.title))
    const quoted=[e.info,e.link,e.home].some(u=>u&&u!==originURL&&(t.text.includes(u)||t.quote?.id&&u.endsWith('/status/'+t.quote.id)))
    const titled=matchesName(e,normalized)
    if(!same&&!official&&!issuer&&!person)return false
    if(person&&!e.cast.includes(person.id))return false
    if(!same&&!official&&!quoted&&(!issuer||!titled||!ds.length||!tagged.some(k=>e.cast.includes(k))))return false
    if(!titled&&!quoted)return false
    if(!ds.length&&/まもなく|このあと|ただいま/.test(text)&&e.date!==stamp(t.time))return false
    if(!ds.length&&!quoted&&!(same&&titled))return false
    if(!ds.length&&!quoted&&e.program&&!text.includes('#'+(e.title.match(/ #(\d+)$/)?.[1]||'??')))return false
    if(ds.length&&!(resuming&&e.postponed)&&![e.date,e.originalDate].includes(ds[0].d)&&
       !(singleMove&&(quoted||same&&titled&&!e.program)))return false
    if(ts.length===2&&e.time&&e.time!==ts[0].t&&e.time!==ts[1].t)return false
    if(ts.length===1&&e.time&&!shift&&ts[0].t!==e.time)return false
    return true
  })
  if(candidates.length!==1)return
  const e=candidates[0]
  if(t.time<(e.issued||0)||e.id==='air:'+t.id)return
  const patch={id:e.id,date:e.originalDate||e.date,issued:t.time,link:originURL}
  if(departure){
    const block=text.split(/出演辞退|出演を見合わせ|出演(?:は|が)ございません|欠席いたします|出演を取りやめ|休演/)[0].split(/[』」]/).pop()
    const leaving=people.filter(p=>e.cast.includes(p.id)&&compact(block).includes(compact(p.name)))
    if(leaving.length===1)return {...patch,remove:[leaving[0].id]}
    return
  }
  if((cancel||postponed||shift)&&person&&!issuer&&e.cast.length>1)return
  if(cancel){
    if(/一部中止|一部を中止|のみ中止|出演中止|販売中止|中止を撤回/.test(text))return
    return {...patch,state:'cancelled'}
  }
  if(postponed&&ds.length<2&&!resuming&&!singleMove)return {...patch,state:'postponed'}
  if((e.postponed||e.cancelled)&&!resuming)return
  const nextDate=ds.length===2||resuming||singleMove&&ds[0].d!==e.date?ds.at(-1)?.d:null
  if(nextDate&&(!shift&&!resuming||nextDate<shifted(stamp(t.time),-1)||nextDate>shifted(stamp(t.time),366)))return
  const clock=ts.at(-1)
  if(resuming&&!nextDate)return
  if(nextDate){
    patch.newDate=nextDate
    patch.state='scheduled'
    if(!clock||clock.i<ds.at(-1).i)patch.time=''
  }
  if(clock&&(!nextDate||clock.i>ds.at(-1).i)&&(!e.time||shift||resuming)&&/開演|放送|開始|配信|開幕|時刻|変更|振替|→|⇒/.test(text)){
    patch.time=clock.t
    if(clock.late)patch.newDate=shifted(nextDate||e.date,1)
  }
  if(guest){
    const add=tagged.filter(id=>!e.cast.includes(id))
    if(add.length)patch.add=add
  }
  if(videos.length===1&&(!isPlayer(e.link)||/変更|差し替え|新しい|URL更新/.test(text))&&/視聴|生放送|配信|待機所|番組|放送|こちら/.test(text)&&videos[0]!==e.link)patch.player=videos[0]
  if(patch.add||patch.player||patch.newDate||patch.time!==undefined&&patch.time!==e.time)return patch
}
export function applyRevision(e,p){
  if(!p||![e.date,e.originalDate].includes(p.date)&&p.newDate!==e.date)return e
  const changed=p.newDate&&e.date!==p.newDate||p.time!==undefined&&p.time!==e.time
  const cast=unique([...(e.cast||[]),...p.add||[]]).filter(id=>!p.remove?.includes(id))
  const next={...e,cast,info:p.link||e.info,originalDate:p.date,origin:e.origin||role(e),home:e.home||e.info||e.link,
    date:p.newDate||e.date,time:p.time??e.time,end:changed?'':e.end,link:p.player||e.link}
  if(p.state){
    next.cancelled=p.state==='cancelled'
    next.postponed=p.state==='postponed'
    if(next.postponed){next.time='';next.end=''}
  }
  return next
}
export function combineRevisions(old,patch){
  if(old?.issued>patch.issued)return old
  if(!old||patch.date!==old.date&&patch.date!==old.newDate)return patch
  const add=unique([...(old.add||[]),...(patch.add||[])]).filter(x=>!patch.remove?.includes(x))
  const remove=unique([...(old.remove||[]),...(patch.remove||[])]).filter(x=>!patch.add?.includes(x))
  return {...old,...patch,date:old.date,add,remove}
}
