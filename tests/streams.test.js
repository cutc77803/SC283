import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {streamFromPost,scanStreams,festivalShows,channelShows,withStreams,mergeStreams,adjustLineup,lineupUpdates,festivalURL,festivalData} from '../SC283/streams.js'
import {calendarBase} from '../SC283/announcements.js'
import {programRows} from '../SC283/programs.js'
const snap=JSON.parse(fs.readFileSync(new URL('../SC283/snapshot.json',import.meta.url)))
const day='2026-12-27',now=Date.parse(day+'T15:00:00+09:00')
const actor='KazanoHiori'
const make=(author,text,extra={})=>({id:'2136796237798203876',time:now,author,text,member:actor,repostBy:'reina_kondo',...extra})
const nico='https://ch.nicovideo.jp/voicegarage/blomaga/ar2241085'
const nicoFixture='<title>1月9日『テスト番組』</title> 先行発売12月22日18時 ＜公演情報＞ 日程：2027年1月9日（土） 公演時間：麻雀（昼）＝14:00開演／新年会（夜）＝18:00開演 出演：黒木ほの香 ゲスト：紫月杏朱彩・北原沙弥香・涼本あきほ（※昼・夜共通） ＜番組公式X＞'
const page='<meta name="description" content="『プリコネフェス2027』2/13(土)オンライン開催決定！">'
const festival={news:[{subject:'プリコネフェス2027が決定'}],schedule:[{subject:'オープニング'}],cast:[{subject:'近藤玲奈 / シェフィ'},{subject:'阿部敦 / 主人公'}]}
const timeline=entry=>'<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{pageData:{timeline:{entry}}}}})+'</script>'
const recent=make('ankmt2026','#アンこもち ありがとうございました！次回は1月19日(火)21時！ゲストは月城莉奈さん')
test('a show can name an actor other than the person who reposted it',()=>{
  const row=streamFromPost(recent)
  assert.deepEqual(row.cast,['ShiraseSakuya'])
  assert.deepEqual([row.date,row.time],['2027-01-19','21:00'])
  const e=streamFromPost(make('SeasonConceptMH','この後20時から放送スタート！『丸岡和佳奈と廣原ふうのSeasonConcept』'))
  assert.deepEqual(e.cast,['MorinoRinze'])
  assert.equal(e.date,day)
  assert.equal(streamFromPost(make('priconne_redive','「プリコネフェス2027」公式サイトOPEN！配信プログラムや第1弾出演者情報を公開！')),undefined)
})
test('an artist announcing their own slot is matched by handle, not by a quoted or shared author',()=>{
  const t=make('reina_kondo','このあと21:00くらいから、bubbleで音声配信やります！#れいれいのバブル',{repostBy:undefined})
  assert.deepEqual(streamFromPost(t).cast,[actor])
  assert.equal(streamFromPost({...t,quoted:true}),undefined)
  assert.equal(streamFromPost({...t,member:'SakuragiMano'}),undefined)
  assert.equal(streamFromPost({...t,text:'明日20時『録音』生配信を見てね',repostBy:'other'}),undefined)
})
test('unverified accounts, deadline, archive, unrelated date, cancellations and invalid time are excluded',()=>{
  const headline='『テスト特番』出演：近藤玲奈 1/10 20:00 生放送'
  for(const tail of [' 発売開始',' 締切',' 視聴期限',' 2/10 19:00',' 欠席',' 中止',' まで',' アーカイブ公開',' 夜のみ']){
    assert.equal(streamFromPost(make('onsenradio',headline+tail)),undefined,tail)
  }
  assert.equal(streamFromPost(make('onsenradio',headline.replace('20:00','30:40'))),undefined)
  assert.equal(streamFromPost(make('onsenradio',headline.replace('1/10','2/30'))),undefined)
  assert.equal(streamFromPost(make('fan',headline)),undefined)
  assert.equal(streamFromPost(make('onsenradio',headline.replace('20:00','夜9時'))).time,'21:00')
})
test('festival data requires independently confirmed cast and date and cannot convert merchandise times',()=>{
  const e=festivalShows(page+'販売14:00',festival)[0]
  assert.deepEqual([e.date,e.time,e.cast,e.guests],['2027-02-13','',[actor],['阿部敦']])
  assert.deepEqual(festivalShows(page,{...festival,cast:[{subject:'別人 / 近藤玲奈'}]}),[])
  assert.deepEqual(festivalShows(page.replace('2027','2028'),festival),[])
  assert.deepEqual(festivalShows(page.replace('2/13','2/30'),festival),[])
  assert.equal(festivalShows(page,{...festival,schedule:[{subject:'オープニング',start_time:'12:30'}]})[0].time,'12:30')
})
test('issuer pages split linked day and night shows only with common cast',()=>{
  const stages=channelShows(nicoFixture,nico)
  assert.deepEqual(stages.map(e=>[e.date,e.time,e.cast.length]),[['2027-01-09','14:00',4],['2027-01-09','18:00',4]])
  assert.deepEqual(channelShows(nicoFixture.replace('昼・夜共通','夜のみ'),nico),[])
  assert.deepEqual(channelShows(nicoFixture,nico.replace('.jp/','.jp.example/')),[])
  const single='<title>配信特番『希水しおのテスト』【出演：希水しお・七瀬つむぎ】</title> 『希水しおのテスト』を2027年1月20日（水）19時より配信決定'
  assert.deepEqual(channelShows(single,nico)[0].cast,['MitsumineYuika'])
})
test('guest corrections are date and session specific, with no invented attendance',()=>{
  const rows=['昼','夜'].map((label,i)=>({id:'test'+i,date:day,title:'河野ひよりのホラーミステリークラブ '+label+'の部',cast:['KomiyaKaho','SerizawaAsahi']}))
  const t=make('piyo_kikaku','本日開催の『河野ひよりのホラーミステリークラブ』夜の部に出演予定の田中有紀さんは出演を見合わせます。')
  const updates=lineupUpdates(t,rows)
  assert.equal(updates.length,1)
  const fixed=adjustLineup(rows,{updates})
  assert.deepEqual(fixed[0].cast,rows[0].cast)
  assert.deepEqual(fixed[1].cast,['KomiyaKaho'])
  assert.deepEqual(lineupUpdates({...t,author:'unknown'},rows),[])
  assert.deepEqual(lineupUpdates({...t,text:t.text.replace('夜の部','')},rows),[])
})
test('explicit mutual guest appearance needs two linked times and show identifiers',()=>{
  const rows=[['20:00','MitsumineYuika'],['21:00','OosakiTenka']].map(([time,id],i)=>({id:'p'+i,time,date:day,cast:[id],link:'https://live.nicovideo.jp/watch/lv'+(1234567+i)}))
  const t=make('sihow_time','12/27 希水しお、前川涼子がお互いの番組にゲスト出演！ 20時〜 '+rows[0].link+' 21時〜 '+rows[1].link)
  const updates=lineupUpdates(t,rows)
  assert.equal(updates.length,2)
  assert.ok(adjustLineup(rows,{updates}).every(e=>e.cast.length===2))
  assert.deepEqual(lineupUpdates({...t,text:t.text.replace(rows[1].link,'')},rows),[])
})
test('scheduled polling covers all 28 names, verifies linked issuer pages, ignores arbitrary hosts and preserves offline results',async()=>{
  const called=[],names=new Set()
  const feeds={[actor]:[make('majan_vg','ゲスト：涼本あきほ 生配信 '+nico+' https://arbitrary.invalid/event')]}
  const get=async link=>{
    called.push(link)
    if(link===festivalURL)return page
    if(link===festivalData)return JSON.stringify(festival)
    if(link===nico)return nicoFixture
    const q=new URL(link).searchParams.get('p')
    if(q&&!q.startsWith('id:'))names.add(q.split(' ')[0])
    return timeline([])
  }
  let previous={}
  for(let i=0;i<10;i++)previous=await scanStreams(get,{feeds,previous,now:now+180000*i})
  assert.equal(names.size,28)
  assert.equal(previous.events.length,3)
  assert.equal(called.filter(v=>v===nico).length,1)
  assert.ok(!called.some(v=>v.includes('arbitrary.invalid')))
  const down=await scanStreams(async()=>{throw Error('offline')},{previous,now:now+3600000,force:true})
  assert.deepEqual(down.events,previous.events)
  assert.ok(down.missed)
})
test('same official article updates a bundled time, later restoration clears stale override',()=>{
  const a=snap.events.find(e=>e.id==='news:01_20432:day2')
  const b={...a,time:'11:30'}
  const updates=mergeStreams([],[b],[a],day)
  assert.equal(withStreams([a],{events:updates})[0].time,'11:30')
  assert.deepEqual(mergeStreams(updates,[a],[a],day),[])
})
test('2.25 upgrade and subsequent guide refresh retain new dates and both guest credits',()=>{
  const prev=snap.events.filter(e=>e.bundle!==snap.bundle)
  const cache=calendarBase({events:prev,bundle:'2026-12-27'},snap,day)
  assert.equal(cache.length,snap.events.length)
  const rows=programRows(cache,[{k:'917',date:'2026-12-23',time:'20:00',cast:['MitsumineYuika']}],day)
  for(const k of ['917','849'])assert.equal(rows.find(e=>e.program===k&&e.date==='2026-12-23').cast.length,2)
  assert.equal(rows.filter(e=>e.id==='prifes:2027').length,1)
  assert.equal(rows.filter(e=>e.id.startsWith('nico:ar2241085')).length,2)
  assert.equal(rows.some(e=>e.date==='2027-01-05'&&e.program==='400'&&e.cast.includes('TsukiokaKogane')),false)
})

test('a timed personal stream can have no hashtag or title, while time ranges must be continuous',()=>{
  const entry=text=>streamFromPost(make('reina_kondo',text,{repostBy:undefined}))
  const show=entry('明日 20:00〜21:30 生配信します')
  assert.deepEqual([show.title,show.date,show.time,show.end],['近藤玲奈 配信','2026-12-28','20:00','21:30'])
  assert.equal(entry('1/2 20時から同時視聴会やります！').title,'近藤玲奈 同時視聴会')
  assert.equal(entry('明日 20:00 生配信楽しみ！'),undefined)
  assert.equal(entry('明日 20:00、21:30 から生配信します'),undefined)
  assert.equal(entry('明日 開場 20:00 生配信します'),undefined)
  assert.equal(entry('明日 20:00〜19:30 生配信します'),undefined)
})
test('unverified reports are opt-in and cannot replace a confirmed showing',()=>{
  const e=streamFromPost(make('other','『テスト特番』出演：近藤玲奈 1/10 20:00 生放送 https://youtu.be/123456789'))
  assert.equal(e.source,'clue')
  assert.deepEqual(withStreams([],{events:[e]}),[])
  assert.deepEqual(withStreams([],{events:[e]},true),[e])
  const official={...e,id:'news:01_123:single',source:'official'}
  assert.deepEqual(mergeStreams([e],[],[official],day),[])
  assert.deepEqual(mergeStreams([official],[e],[],day),[official])
  const a={...official,time:''},b={...a,id:'another',link:'https://youtu.be/987654321',title:'別の番組'}
  assert.equal(mergeStreams([],[a,b],[],day).length,2)
})
test('an earlier quote cannot mask an actor’s original announcement',async()=>{
  const post=make('reina_kondo','本日 20時から生配信します',{repostBy:undefined})
  const feeds={'283':[make('shinyc_official','',{id:'2136796237798203877',quote:post})],[actor]:[post]}
  const index=await scanStreams(null,{feeds,lookup:false,now})
  assert.equal(index.events.length,1)
  assert.equal(index.events[0].source,'official')
})

test('guests are available on first launch and survive ordinary host-only listings, but not withdrawals',()=>{
  const row={date:'2027-01-02',time:'23:00',k:'958',cast:['SonodaChiyoko'],guests:['安元洋貴']}
  const find=updates=>programRows([],updates,day).find(e=>e.id==='show:958:2027-01-02')
  for(const updates of [[],[row]]){
    assert.deepEqual(find(updates).guests,['安元洋貴','稲垣好','広瀬裕也'])
    assert.ok(!find(updates).forecast)
  }
  assert.equal(find([{...row,withdrawn:true}]),undefined)
  assert.deepEqual(programRows([],[],day).find(e=>e.id==='show:731:2026-12-28').guests,['海野水玉'])
})

test('completing a delayed network scan preserves posts saved while requests were outstanding',async()=>{
  const finish=await scanStreams(async()=>{throw Error('offline')},{now,defer:true})
  const post=make('reina_kondo','明日 21時 配信します',{repostBy:undefined})
  const interim=await scanStreams(null,{now,feeds:{[actor]:[post]},lookup:false,previous:{at:now-1000,missed:2}})
  assert.equal(interim.at,now-1000)
  assert.equal(interim.missed,2)
  const finished=finish(interim)
  assert.equal(finished.events[0].id,'air:'+post.id)
  assert.equal(finished.at,now)
  assert.ok(finished.missed>0)
})

test('date-only announcements never borrow the time of a post, sale, or more detailed listing',()=>{
  const own=(text)=>streamFromPost(make('reina_kondo',text,{repostBy:undefined}))
  const event=own('来年2月28日「番組テスト」に出演させていただきます https://peatix.com/event/123456')
  const member=own('「配信テスト」会員限定生配信を実施中！ https://fanicon.net/fancommunities/12/cards/123')
  assert.deepEqual([event.date,event.time,member.date,member.time],['2027-02-28','',day,''])
  assert.equal(own('「配信テスト」会員限定生配信を実施中！ https://fanicon.net.example/fancommunities/12/cards/123'),undefined)
  assert.deepEqual(mergeStreams([],[event],[{...event,time:'19:00'}],day),[])
  assert.equal(own('本日まもなくカレンダー発売記念オンラインイベントです！18時30分までご購入できます！'),undefined)
  const web=make('waku2_factory','本日18時から「田嶌紗蘭 カレンダー発売記念オンラインイベント」開催いたします！',{quoted:true})
  assert.deepEqual(streamFromPost(web).cast,['FukumaruKoito'])
  assert.equal(streamFromPost({...web,text:web.text+'18時30分まで購入可能'}),undefined)
})
