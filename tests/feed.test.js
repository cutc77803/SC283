import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseAccount,verifiedPost,needsDetail,enrichPost,statusLink} from '../SC283/social.js'
import {entryKey,combine,unread,markRead,fitCache,kinds,matchesPost} from '../SC283/feed.js'
import {leads,replyIds} from '../SC283/sources.js'
import {person} from '../SC283/cast.js'
import {broadcast,parseShared} from '../SC283/model.js'
import {presets} from '../SC283/presets.js'
import fs from 'node:fs'
const p=person.MorinoRinze
const raw=(n,screenName=p.handle)=>({id:String(2000000000000000000n+BigInt(n)),screenName,displayTextBody:'sample '+n,createdAt:1700000000+n})
const html=entry=>'<script type="application/json" id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{pageData:{timeline:{entry}}}}})+'</script>'
const parse=entries=>parseAccount(html(entries),p)
const fx=(n,handle=p.handle)=>({id:raw(n).id,author:{screen_name:handle},text:'full '+n,created_timestamp:1700000000+n})
test('Yahoo validates author and IDs, strips tracking and photo t.co fragments',()=>{
 const t={...raw(3),displayTextBody:'\tSTART\tabc\tEND\t https://t.co/foo',media:[{type:'image',item:{mediaUrl:'https://pbs.twimg.com/media/test',url:'https://t.co/foo'}},{type:'image',item:{mediaUrl:'javascript:fake'}}]}
 const rows=parse([raw(1,'other'),null,{...raw(2),id:2000000000000000000},t])
 assert.equal(rows.length,1);assert.equal(rows[0].text,'abc');assert.equal(rows[0].media.length,1)
 assert.throws(()=>parseAccount('<body>login</body>',p),/layout/)
 assert.deepEqual(parse([]),[])
})
test('quoted link and explicit reply can coexist, no unrelated mention becomes a post',()=>{
 const parent=raw(1,'other'),quote=raw(8,'voice')
 const t={...raw(10),inReplyTo:parent.id,replyMentions:['other'],quotedTweet:quote,displayTextBody:'x https://t.co/q',urls:[{url:'https://t.co/q',expandedUrl:'https://x.com/voice/status/'+quote.id}]}
 const [r]=parse([t,parent,quote]);assert.equal(r.text,'x');assert.deepEqual(kinds(r),['reply','quote'])
 assert.equal(r.parent.id,parent.id);assert.equal(r.quote.id,quote.id)
 assert.ok(matchesPost(r,'quote','voice'))
 assert.deepEqual(replyIds(html([{...parent,inReplyTo:t.id,replyMentions:[p.handle]}]),p),[t.id])
 assert.equal(verifiedPost(fx(10,'other'),t.id,p),undefined)
 assert.equal(verifiedPost(fx(11),t.id,p),undefined)
})
test('reply and quote enrichment verifies IDs, keeps successful context on failed refresh',async()=>{
 const row={...parse([raw(5)])[0],fromX:true,replyTo:'@someone',checkQuote:true}
 const full={...fx(5),replying_to:'someone',replying_to_status:raw(4).id,quote:fx(2,'quoted'),media:{videos:[{url:'https://video.twimg.com/a.mp4?foo=1'}]}}
 await enrichPost(row,async url=>JSON.stringify({tweet:url.includes(row.id)?full:fx(4,'someone')}))
 assert.equal(row.parent.author,'someone');assert.equal(row.quote.author,'quoted')
 assert.ok(!needsDetail(row));assert.ok(matchesPost(row,'media'))
 const again=combine({[p.id]:[row]},[{...parse([raw(5)])[0],text:'short',needsVideo:true}])[p.id][0]
 assert.equal(again.text,full.text);assert.equal(again.parent.id,raw(4).id);assert.equal(again.videos.length,1)
})
test('unavailable parent can retry, wrong status never shown',async()=>{
 const r=verifiedPost({...fx(5),replying_to:'abc',replying_to_status:raw(3).id},raw(5).id,p)
 await enrichPost(r,async()=>JSON.stringify({tweet:fx(7,'abc')}));assert.equal(r.parent,undefined)
 await enrichPost(r,async()=>{throw Error('offline')});assert.ok(needsDetail(r))
 await enrichPost(r,async()=>JSON.stringify({tweet:fx(3,'abc')}));assert.ok(!needsDetail(r))
})
test('repost identity, repeat observations and calendar attribution',()=>{
 const [r,t]=parse([{...raw(11),retweetedTweet:raw(1,p.handle)},raw(1)])
 assert.equal(r.repostBy,p.handle);assert.notEqual(entryKey(r),entryKey(t))
 assert.ok(matchesPost(r,'repost'));assert.ok(!matchesPost(r,'original'))
 const first={...r,observedAt:t.time+80000,repostedAt:undefined}
 const merged=combine({[p.id]:[first,t]},[{...first,observedAt:Date.now()}])
 assert.equal(merged[p.id].length,2);assert.equal(merged[p.id][0].observedAt,first.observedAt)
 assert.equal(leads({[p.id]:[{...r,text:'出演 12/20 19:00'}]}).length,0)
})
test('reading one item leaves unseen items and independent reposts unread',()=>{
 const list=parse([raw(4),raw(2),raw(1)])
 const seen=markRead(list,raw(1).id,[entryKey(list[0])])
 assert.equal(unread(list[2],seen),false);assert.equal(unread(list[1],seen),true)
 assert.equal(unread({...list[2],repostBy:p.handle},seen),true)
 assert.equal(unread(parse([raw(3)])[0],seen),true)
})
test('permalink validation only accepts X status URLs',()=>{
 const id=raw(1).id
 for(const s of ['https://mobile.twitter.com/u/status/'+id+'/photo/1?s=5','https://x.com/i/web/status/'+id,'https://www.x.com/i/status/'+id])assert.equal(statusLink(s).id,id)
 for(const s of ['https://x.com.fake/user/status/','javascript:','http://x.com/u/status/','https://me@x.com/u/status/'])assert.equal(statusLink(s+id),undefined)
})
test('bounded cache preserves recent posts per profile under pressure',()=>{
 const rows=Array.from({length:80},(_,i)=>({...parse([raw(i)])[0],text:'字'.repeat(200)}))
 const data=combine({},rows);assert.equal(data[p.id].length,60)
 const next=fitCache({...data,other:[{...rows[0],member:'other'}]},6000)
 assert.equal(next.other.length,1);assert.equal(next[p.id][0].id,raw(79).id)
 assert.ok(Buffer.byteLength(JSON.stringify(next))<6000)
})
test('event import handles midnight rollover and rejects invalid shared links',()=>{
 const event={id:'t',date:'2026-12-31',time:'25:10',title:'radio',cast:[]}
 const [v]=parseShared({events:[event]});assert.equal(v.date,'2027-01-01');assert.equal(broadcast(v).time,event.time)
 assert.throws(()=>parseShared({events:[{...event,link:'javascript:test'}]}))
})
test('all shipped portraits and wallpapers are present',()=>{
 for(const c of Object.values(person))assert.ok(fs.existsSync('SC283/'+c.img))
 for(const c of Object.values(presets))assert.ok(fs.existsSync('SC283/'+c.file))
})

import {portable,readBackup,restorePatch} from '../SC283/backup.js'
test('portable backup only restores supported fields and merges without duplicate events',()=>{
 const prefs={lead:p.id,following:[p.id],bookmarks:[{url:'https://example.org',title:'My bookmark',customIcon:'data:image/...'}],xDirect:true}
 const manual={a:{id:'local:plan',title:'test',date:'2026-12-31',time:'12:10',cast:[],source:'personal'},b:{source:'community'}}
 const blob=JSON.parse(JSON.stringify(portable(prefs,manual)))
 assert.equal(blob.events.length,1)
 assert.ok(!('xDirect' in blob)&&!('customIcon' in blob.bookmarks[0]))
 const input=readBackup({...blob,xDirect:true})
 const patch=restorePatch(input,{prefs:{lead:null,following:[],bookmarks:[],alerts:'off'}})
 assert.equal(patch.prefs.alerts,'off');assert.equal(patch.prefs.lead,p.id)
 assert.equal(patch['event:local:plan'].title,'test')
 assert.equal(patch.prefs.xDirect,undefined)
 const next=restorePatch(input,patch)
 assert.equal(next.prefs.bookmarks.length,1)
 assert.equal(next['event:local:plan'],undefined)
 assert.throws(()=>readBackup({...blob,bookmarks:[{title:'bad',url:'javascript:alert(1)'}]}))
 assert.throws(()=>readBackup({...blob,following:['unknown']}))
})

import {interactions} from '../SC283/social.js'
test('featured post outside Yahoo timeline recovered exactly once',()=>{
 const input=html([raw(3)]).replace('"timeline":','"bestTweet":'+JSON.stringify(raw(6))+',"timeline":')
 assert.deepEqual(parseAccount(input,p).map(t=>t.id),[raw(6).id,raw(3).id])
 assert.equal(parseAccount(input.replaceAll(raw(6).id,raw(3).id),p).length,1)
})
test('thread accepts only direct replies or explicit quotes of the requested ID',()=>{
 const source=html([{...raw(2,'other'),inReplyTo:raw(1).id},{...raw(3,'other'),quotedTweet:raw(1)},raw(4,'other')])
 const replies=interactions(source,raw(1).id,'reply')
 const quotes=interactions(source,raw(1).id,'quote')
 assert.deepEqual(replies.map(t=>t.id),[raw(2).id])
 assert.deepEqual(quotes.map(t=>t.id),[raw(3).id])
 assert.equal(quotes[0].quote,undefined)
})
