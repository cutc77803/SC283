import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {calendarBase,parseAnnouncement,fetchAnnouncements,articlePaths} from '../SC283/announcements.js'
import {sidebar,reminders,readSidebar} from '../SC283/sidebar.js'
import {readBackup,restorePatch,portable} from '../SC283/backup.js'
import {official,profiles} from '../SC283/cast.js'
import {programRows,brief} from '../SC283/programs.js'
import {visibleEvents,showEvent} from '../SC283/model.js'
import {mergeEvents} from '../SC283/sources.js'
const snap=JSON.parse(readFileSync(new URL('../SC283/snapshot.json',import.meta.url)))
const day='2026-12-27'
const path='01_12345'
const now=Date.parse(day+'T12:00:00+09:00')
const embed=data=>'<script type="application/json" id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:data}})+'</script>'
const article=(content,title='【テスト】同時視聴会',code='SHINYCOLORS')=>embed({data:{path,brand:[{code}],title,content}})
const timeline=entry=>embed({pageData:{timeline:{entry}}})
const portal='https://idolmaster-official.jp/news/'
const post={id:'2112222333344445555',screenName:official.handle,userId:official.uid,createdAt:now/1000,
 urls:[portal+path+'.html?source=test',portal+path,'https://fake.invalid/'+path,portal+'../secret',portal+path+'/bad'].map(expandedUrl=>({expandedUrl}))}

test('sidebar defaults, independent choices, empty state and malformed imports',()=>{
  const all=profiles.map(p=>p.id)
  assert.deepEqual(sidebar({}),{dots:all,visible:all})
  const prefs={sidebar:{visible:['283','MorinoRinze'],dots:['283','SakuragiMano']}}
  assert.deepEqual([...reminders(prefs)],['283'])
  assert.deepEqual([...reminders({sidebar:{visible:[]}})],[])
  assert.deepEqual([...reminders({sidebar:{dots:[]}})],[])
  assert.throws(()=>readSidebar({visible:['283'],dots:['missing']}))
  assert.throws(()=>readSidebar({dots:null,visible:[]}))
})
test('portable backup round trips empty and partial sidebar choices and supports old backups',()=>{
  const original={bookmarks:[],following:['MorinoRinze'],sidebar:{visible:[],dots:['283']}}
  const backup=portable(original,{})
  const prefs={...original,sidebar:{visible:['MorinoRinze'],dots:[]}}
  assert.deepEqual(restorePatch(readBackup(backup),{prefs}).prefs.sidebar,original.sidebar)
  delete backup.sidebar
  assert.deepEqual(restorePatch(readBackup(backup),{prefs}).prefs.sidebar,prefs.sidebar)
  assert.throws(()=>readBackup({...backup,sidebar:{visible:['283'],dots:['unknown']}}))
})
const watch='本公演 2026年12月19日(土)18:00 配信日時 <b>ＤＡＹ１ 同時視聴会</b>&nbsp;2026年12月26日(土)10:30～ DAY2同時視聴会 2026年12月27日(日) 9:30～ ※公開は2026年12月28日(月)23:59まで。 視聴ページ DAY2同時視聴会 https://example.org/ 出演者 DAY2同時視聴会 関根 瞳・涼本 あきほ DAY1同時視聴会 紫月 杏朱彩 田中 有紀 ※チケット 近藤玲奈'
test('separate blocks joined by day, reversed cast, archive deadline, no inherited performers',()=>{
  const rows=parseAnnouncement(article(watch),path)
  assert.deepEqual(rows.map(e=>[e.date,e.time,e.end,e.cast]),[
    ['2026-12-26','10:30','',['NanakusaNichika','SerizawaAsahi']],
    [day,'09:30','',['SakuragiMano','ArisugawaNatsuha']]
  ])
  assert.equal(parseAnnouncement(article(watch.split('出演者')[0]),path).length,0)
  assert.equal(parseAnnouncement(article(watch.replace('12月26日','13月26日')),path).length,1)
  assert.equal(parseAnnouncement(article('DAY1同時視聴会 2026年12月26日(土)08:30 '+watch),path).length,1)
  assert.deepEqual(parseAnnouncement(article(watch,'同時視聴会 配信中止'),path),[])
  assert.deepEqual(parseAnnouncement(article(watch,'同時視聴会','SIDEM'),path),[])
  assert.deepEqual(parseAnnouncement(article(watch),'01_56789'),[])
})
test('single stream, joint stream and sale-only notices',()=>{
  const single='配信日時 2026年12月22日(火)19:30～ 出演者 関根瞳 ※発売開始 2026年12月12日(土)12:00'
  assert.equal(parseAnnouncement(article(single),path)[0].time,'19:30')
  const live='番組タイトル シャニソン生配信 テスト ▼日時 2027年1月15日 (金) 19:00～(予定) ▼出演者 田中 有紀 ほか 配信ページ 峯田茉優'
  const rows=parseAnnouncement(article(live,'配信のお知らせ'),path)
  assert.deepEqual(rows[0].cast,['SerizawaAsahi'])
  assert.equal(rows[0].date,'2027-01-15')
  for(const body of [single.replace('配信日時','販売期間'),single.replace('配信日時','配信日時 抽選締切'),live.replace('▼日時','販売期間'),live.replace('19:00','25:02')])
    assert.deepEqual(parseAnnouncement(article(body),path),[])
})
test('only verified recent official posts can point to canonical news, discovery is cached and bounded',async()=>{
  const links=html=>articlePaths(html,official.handle,official.uid,now)
  assert.deepEqual(links(timeline([post])),[path])
  assert.deepEqual(links(timeline([{...post,userId:'123'},{...post,screenName:'impostor'},{...post,createdAt:1}])),[])
  const calls=[]
  const get=async address=>{
    calls.push(address)
    if(address.startsWith(portal))return article(watch)
    return timeline([post])
  }
  const first=await fetchAnnouncements(get,[],0,now)
  assert.equal(first.events.length,2)
  assert.equal(calls.length,3)
  assert.equal(calls[2],portal+path)
  await fetchAnnouncements(get,first.events,first.at,now+600000)
  assert.equal(calls.length,3)
  const offline=await fetchAnnouncements(async()=>{throw Error('offline')},first.events,0,now)
  assert.ok(offline.incomplete)
  assert.deepEqual(mergeEvents([offline.events],first.events,'2026-12-10'),first.events)
})
test('upgrade adds verified appearances to old cache once, keeps newer times and user exclusions',()=>{
  const extra=snap.events.filter(e=>e.bundle)
  assert.ok(extra.length>=17)
  const changed={...extra[0],time:'11:30'}
  const previous={events:[changed]}
  const rows=calendarBase(previous,snap,day)
  assert.equal(rows.length,extra.length)
  assert.equal(rows[0].time,'11:30')
  assert.equal(calendarBase({...previous,bundle:snap.bundle},snap,day).length,1)
  assert.equal(calendarBase({events:[]},snap,'2028-01-01').length,0)
  const materialized=programRows(rows,[],day)
  const visible=visibleEvents(materialized,{[changed.id]:null})
  assert.equal(visible.some(v=>v.id===changed.id),false)
  assert.equal(visible.filter(v=>v.title.includes('シャニスマス')&&v.date==='2026-12-23').length,1)
  assert.equal(visible.filter(v=>v.title.includes('年末感謝祭')&&v.date==='2026-12-24').length,1)
})
test('calendar distinguishes concert, commentary, cast, idol performances, dates and replay links',()=>{
  const rows=programRows(snap.events,[],day)
  const watches=rows.filter(e=>e.id.startsWith('news:01_20432:'))
  assert.equal(watches.length,2)
  assert.deepEqual(watches.map(e=>[e.date,e.time,e.end,brief(e),e.cast.length]),[
    ['2026-12-26','10:30','','同時視聴会 DAY1',4],[day,'10:30','','同時視聴会 DAY2',4]])
  for(const [i,e] of watches.entries()){
    assert.ok(e.link.endsWith('/re_day'+(i+1)))
    assert.equal(e.info,portal+'01_20432')
    assert.equal(e.replayUntil.time,'23:59')
    assert.equal(showEvent(e,'local').time,new Date(e.date+'T10:30:00+09:00').toTimeString().slice(0,5))
  }
  assert.equal(visibleEvents(watches,{},['MorinoRinze'],'jst',true)[0].date,'2026-12-26')
  assert.equal(visibleEvents(watches,{},['AsakuraTooru'],'jst',true)[0].date,day)
  assert.equal(visibleEvents(watches,{},['KazanoHiori']).length,0)
  assert.equal(rows.filter(e=>e.title.includes('Still blue')&&['2026-12-19','2026-12-20'].includes(e.date)&&e.cast.length).length,2)
  assert.equal(rows.filter(e=>e.id.startsWith('noctchill:')&&!e.cast.length).length,4)
  assert.equal(rows.find(e=>e.id==='news:01_20585:show1').cast.length,3)
})
test('subsequent community refresh keeps supplementary links and applies the verified reading schedule',()=>{
  const originals=snap.events.filter(e=>e.id==='en:506085'||e.id==='en:506086')
  const updated=originals.map(({info,...row})=>({...row,date:'2027-02-27'}))
  const rows=programRows(mergeEvents([updated],originals,day),[],day).filter(e=>originals.some(r=>r.id===e.id))
  assert.equal(rows.length,2)
  assert.ok(rows.every(r=>r.date==='2027-02-28'&&r.info.endsWith('2125529997301473765')))
})
