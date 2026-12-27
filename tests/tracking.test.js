import test from 'node:test'
import assert from 'node:assert/strict'
import {cast,profiles} from '../SC283/cast.js'
import {revisedByPost,combineRevisions,applyRevision,followSources,intervalFor} from '../SC283/track.js'
import {enDetail,scanStreams,streamFromPost,adjustLineup,withStreams} from '../SC283/streams.js'
import {compare,changedFields,cancelled} from '../SC283/changes.js'
import {parseAnnouncement,fetchAnnouncements} from '../SC283/announcements.js'
const day='2026-12-27',now=Date.parse(day+'T14:00+09:00')
const ids=cast.slice(0,4).map(a=>a.id)
const title='年明けゲーム特番'
const show={id:'air:2123456789123456789',source:'official',cast:[ids[1]],title,date:'2027-01-09',time:'',end:'',place:'',link:'https://x.com/onsenradio/status/2123456789123456789',issuer:'onsenradio',issued:now-100000}
const video='https://www.youtube.com/live/abc12345678'
const t=(text,n=1,author='onsenradio')=>({author,text,id:'21367812341234567'+n,time:now+n*1000})
const patch=(text,rows=[show],n=1)=>revisedByPost(t(text,n),rows,cast,true)
const lead='1/9「'+title+'」'
const timeline=entry=>'<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{pageData:{timeline:{entry}}}}})+'</script>'
const post=text=>t(lead+text)
test('an announced date can acquire time, player, guests and a replacement date without duplication',async()=>{
  const first=t('1月9日「'+title+'」生配信決定！出演者：近藤玲奈 時間は後日発表',0)
  assert.equal(streamFromPost(first).time,'')
  const feeds={283:[first,t(lead+' 配信開始 19:30に決定',1),t(lead+' 第2弾出演者 追加出演：関根瞳',2),t(lead+' 配信ページはこちら '+video,3)]}
  let index=await scanStreams(null,{now:now+5000,lookup:false,feeds})
  const effective=()=>adjustLineup(withStreams([],index),index)
  assert.equal(effective().length,1)
  const live=effective()[0]
  assert.deepEqual([live.date,live.time,live.cast,live.link],['2027-01-09','19:30',[ids[1],ids[0]],video])
  index=await scanStreams(null,{previous:index,now:now+6000,lookup:false,feeds:{283:[t(lead+' 19:30 → 1月11日 20:00に変更',4)]}})
  assert.equal(effective()[0].date,'2027-01-11')
  assert.equal(effective()[0].time,'20:00')
  assert.equal(effective()[0].link,video)
  assert.deepEqual(compare([live],effective(),undefined,day).map(v=>v.fields),[['time']])
  const prev=effective()
  index=await scanStreams(null,{previous:index,now:now+7000,lookup:false,feeds})
  assert.deepEqual(compare(prev,effective(),undefined,day),[])
})
test('postponements remain distinct from cancellation and can be rescheduled',()=>{
  const a={...show,time:'19:00',end:'21:00'}
  const del=patch(lead+' 生放送延期のお知らせ',[a])
  const b=applyRevision(a,del)
  assert.ok(b.postponed&&cancelled(b))
  assert.equal(compare([a],[b],undefined,day)[0].kind,'postponed')
  const c=combineRevisions(del,patch('「'+title+'」振替配信 2月5日 21:00',[b],2))
  const fixed=applyRevision(a,c)
  assert.deepEqual([fixed.date,fixed.time,fixed.end,cancelled(fixed)],['2027-02-05','21:00','',false])
  assert.equal(compare([b],[fixed],undefined,day)[0].kind,'resumed')
  assert.equal(compare([b],[{...b,postponed:false,cancelled:true}],undefined,day)[0].kind,'cancel')
  const change=patch('2/5「'+title+'」放送中止のお知らせ',[fixed],3)
  const gone=applyRevision(a,combineRevisions(c,change))
  assert.equal(compare([fixed],[gone],undefined,day)[0].kind,'cancel')
  assert.deepEqual(compare([gone],[gone],undefined,day),[])
  assert.equal(applyRevision(a,combineRevisions(combineRevisions(c,change),del)).cancelled,true)
})
test('matching requires an unambiguous occurrence; ticket notices and unrelated posts never cancel it',()=>{
  const rows=['昼','夜'].map((part,i)=>({...show,id:'air:'+i,title:title+' '+part+'の部',time:i?'20:00':'14:00'}))
  assert.equal(patch(lead+'公演中止',rows),undefined)
  assert.equal(patch(lead+'夜の部 公演中止',rows)?.id,'air:1')
  assert.equal(patch(lead+'20:00から20:30に変更',rows)?.id,'air:1')
  for(const text of ['チケット発売 18:00 に変更','物販中止','公演中止の場合','アーカイブは21:00まで','出演中止','生放送中止ではありません','生放送開始 30:00','生放送 19時まで'])assert.equal(patch(lead+text),undefined,text)
  assert.equal(revisedByPost(t(lead+'公演中止',1,'unknown'),[show],cast,false),undefined)
  assert.equal(patch('1/9「別のイベント」開催中止'),undefined)
})
test('guest withdrawal is not a cancellation, nor does it remove another cast member',()=>{
  const row={...show,cast:ids.slice(0,3)}
  const r=applyRevision(row,patch(lead+' 近藤玲奈さんは出演を見合わせます',[row]))
  assert.deepEqual(r.cast,[ids[0],ids[2]])
  assert.ok(!cancelled(r))
  assert.deepEqual(changedFields(row,r),['cast'])
})
test('new program link is tracked apart from the original announcement',()=>{
  const a=applyRevision(show,patch(lead+' 視聴ページ '+video))
  assert.deepEqual(changedFields(show,a),['link'])
  assert.equal(a.home,show.link)
  assert.equal(a.link,video)
  assert.equal(patch(lead+' 視聴ページ https://youtube.com.example.org/live/abcdef'),undefined)
  assert.equal(patch(lead+' 視聴ページ '+video+' https://youtu.be/another'),undefined)
})
test('tracking prioritizes imminent shows and groups a common verification URL',()=>{
  const startTime=Date.parse('2027-01-09T19:00+09:00'),e={...show,time:'19:00'}
  for(const [hours,minutes] of [[1,5],[12,15],[80,120],[600,360],[900,720]])
    assert.equal(intervalFor(e,startTime-hours*3600000),minutes*60000)
  assert.equal(intervalFor(show,now),7200000)
  const rows=[show,{...e,id:'another'}, {...show,id:'clue',source:'clue',link:'https://example.org'}]
  const q=followSources(rows,{},now)
  assert.equal(q.length,1)
  assert.equal(q[0].rows.length,2)
  assert.equal(followSources(rows,{[q[0].key]:now-3000},now).length,0)
  assert.equal(followSources(rows,{[q[0].key]:now-3000},now,true).length,1)
})
test('manual checks use all accounts, all names and both official searches even after a background pass',async()=>{
  const calls=[],seen=[],get=async path=>{
    const q=new URL(path).searchParams.get('p')
    if(!q)throw Error('skip festival')
    calls.push(q)
    if(q==='id:'+profiles[1].handle)throw Error('index outage')
    return timeline([])
  }
  const previous=await scanStreams(get,{now})
  calls.length=0
  const r=await scanStreams(get,{now:now+1,previous,force:true,profilePage:async p=>{seen.push(p.id);return []}})
  assert.equal(r.audit.accounts,29)
  assert.equal(r.audit.indexes,28)
  assert.equal(r.audit.names,28)
  assert.deepEqual(r.audit.coverage[profiles[1].id],{index:null,profile:0,mentions:0})
  assert.deepEqual(seen.sort(),profiles.map(p=>p.id).sort())
  for(const p of profiles)assert.ok(calls.includes('id:'+p.handle))
  for(const p of cast)assert.ok(calls.some(q=>q.startsWith(p.name+' ')))
  assert.ok(calls.includes('id:shinyc_official 同時視聴')&&calls.includes('id:imas_official シャニマス 生配信'))
  assert.equal(r.audit.failed.length,1)
})
test('verified official pages update a player or a cancellation and do not use sale links',async()=>{
  const path='01_1234'
  const html=(label,content)=>'<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{data:{title:label,content,path,brand:[{code:'SHINYCOLORS'}]}}}})+'</script>'
  const fixture=html('シャニマス 同時視聴会','配信日時 2027年1月9日(土)19:30 出演者 近藤玲奈 配信ページ <a href="'+video+'">見る</a>')
  const e=parseAnnouncement(fixture,path)[0]
  assert.equal(e.link,video)
  const {events}=await fetchAnnouncements(async()=>html('【配信中止】 同時視聴会',''),[e],now,now,[path])
  assert.equal(events[0].cancelled,true)
})


test('a description repeating the details heading never masks the actual Eventernote table',()=>{
  const a=cast[0],e={...show,source:'community',cast:[a.id],id:'en:123456'}
  const html='<a href="/events/123456"></a><h2>舞台</h2><h2>イベント詳細</h2><table>'+
    '<tr><td>2027-01-09&nbsp;</td><td>開演 17:30 終演 19:00</td></tr><tr><td>開催場所</td></tr>'+
    '<ul class="actors inline unstyled"><li><a href="/actors/a/'+a.actor+'">A</a></li></ul>イベント詳細のご案内</table>'
  const row=enDetail(html,e)
  assert.equal(row.time,'17:30')
  assert.equal(row.end,'19:00')
  assert.throws(()=>enDetail(html.replace('<h2>イベント詳細</h2>',''),e))
})
test('commentary, a clip and a link for tonight never fill in the next episode',()=>{
  const row={...show,program:'example',title:'ぷりみそ',date:'2027-01-25'}
  for(const s of ['まもなく。22時〜実況開始。 #ぷりみそ','#ぷりみそ 次回配信は1/25(月)です！ 今夜22時〜Xで実況します '+video,'1/25 22時配信開始 ぷりみそ 切り抜き動画','まもなく 22時 配信開始 ぷりみそ']){
    assert.equal(revisedByPost({...t(s),quote:{id:row.id.slice(4)}},[row],cast,true),undefined)
  }
  assert.equal(patch('1/25 #ぷりみそ 配信開始 22時',[row]).time,'22:00')
})

test('a unique corrected date can replace the old slot without inventing a new start time',()=>{
  const row={...show,time:'20:00',end:'21:00'}
  const text='「'+title+'」日程変更のお知らせ 配信日は1月11日に変更'
  const newDay=applyRevision(row,patch(text,[row]))
  assert.deepEqual([newDay.date,newDay.time,newDay.end],['2027-01-11','',''])
  assert.equal(patch(text,[row,{...row,id:'another',date:'2027-01-10'}]),undefined)
  assert.equal(patch('「'+title+'」1/11 生配信 20時',[row]),undefined)
  const older={id:show.id,date:row.date,issued:now-2000,time:'20:00'}
  const newer={id:show.id,date:newDay.date,issued:now,state:'cancelled'}
  assert.equal(combineRevisions(newer,older),newer)
})

test('an official notice can publish a day now and fill in the time later without duplicating the event',async()=>{
  const path='01_54321'
  const page=text=>'<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{data:{path,title:'シャニマス 同時視聴会',brand:[{code:'SHINYCOLORS'}],content:'配信日時 2027年1月9日(土) '+text+' 出演者 近藤玲奈'}}}})+'</script>'
  const pending=parseAnnouncement(page('時間は後日発表'),path)[0]
  assert.equal(pending.time,'')
  const source=async()=>page('19:30')
  const result=await fetchAnnouncements(source,[pending],now,now+4000,[path])
  assert.equal(result.events[0].id,pending.id)
  assert.equal(result.events[0].time,'19:30')
  const later=await fetchAnnouncements(async()=>page('時間は後日発表'),result.events,now,now+8000,[path])
  assert.equal(later.events[0].time,'19:30')
  assert.deepEqual(parseAnnouncement(page('開場時間未定'),path),[])
})


test('a full calendar refresh retries only transiently failed profiles and reports one-sided coverage',async()=>{
  const attempts=new Map()
  const profilePage=async p=>{
    const n=(attempts.get(p.id)||0)+1
    attempts.set(p.id,n)
    if(n===1&&p===profiles[1])throw Error('signal timed out')
    if(p===profiles[2])throw Error('HTTP 429')
    return []
  }
  const r=await scanStreams(async()=>timeline([]),{now,force:true,profilePage})
  assert.equal(attempts.get(profiles[1].id),2)
  assert.equal(attempts.get(profiles[2].id),1)
  assert.equal(r.audit.profiles,28)
  assert.equal(r.audit.accounts,29)
  assert.equal(r.audit.coverage[profiles[1].id].profile,0)
  assert.equal(r.audit.coverage[profiles[2].id].profile,null)
  assert.equal(r.audit.retried,1)
})
