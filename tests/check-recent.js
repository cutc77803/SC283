// Executed in the extension in the test profile only. Both browsers run the
// identical sequence with relative dates so test fixtures cannot expire.
export async function checkRecent(){
  const api=globalThis.browser||globalThis.chrome
  const db=api.storage.local,member='MorinoRinze',key='seen:'+member
  const $=s=>document.querySelector(s)
  const count=s=>document.querySelectorAll(s).length
  const wait=async(fn,msg)=>{
    for(let i=0;i<90;i++){
      if(await fn())return
      await new Promise(resolve=>setTimeout(resolve,40))
    }
    throw Error(msg)
  }
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
  const avatar='[data-profile='+member+']'
  const dot=()=>$(avatar).classList.contains('unread')||!!$('#mix').dataset.unread
  const post=(num,time,other={})=>({id:String(2135900000000000000n+BigInt(num)),member,author:'WakanaMaruoka',text:'row '+num,time,...other})
  const now=Date.now(),day=86400000
  if($('#modal').open)$('#modal').close()
  if(!$('#timeline').hidden)$('#timeline [data-cmd=hide]').click()
  await db.remove(key)
  const rows=Array.from({length:60},(_,i)=>post(i,now-60000*(i+1)))
  const feed=()=>db.set({feeds:{[member]:rows}})
  await db.set({autoFeed:false,feeds:{[member]:rows},['timeline:'+member]:{latest:now,head:[],cursor:''}})
  await wait(dot,'first red dot')
  $(avatar).click()
  await wait(()=>count('.post')===30&&!!$('.post[data-post="'+rows[0].id+'"]'),'initial list')
  $('#timeline [data-cmd=mark]').click()
  await wait(async()=>!dot()&&(await db.get(key))[key]?.through,'mark all')
  const boundary=(await db.get(key))[key].through
  rows.push(post(61,boundary-2000,{parentId:rows[0].id}),post(62,boundary-3000,{quote:rows[1]}),
    post(63,boundary-day,{repostBy:'WakanaMaruoka',observedAt:boundary+10000}),
    post(64,boundary-35*day,{text:'November photo book'}),
    post(65,boundary-31*day,{repostBy:'WakanaMaruoka',observedAt:boundary+10000,text:'Girls Band Cry'}))
  await feed()
  await wait(()=>!!$('.post[data-post="'+rows[60].id+'"]'),'late items in list')
  assert(!dot()&&!$('.unseen'),'late item relit dot')
  $('[data-filter=unread]').click()
  assert(!$('.post')&&!$('[data-cmd=more]'),'history in unread')
  $('[data-filter=all]').click()
  const list=$('.posts')
  list.scrollTop=list.scrollHeight
  await new Promise(resolve=>setTimeout(resolve,130))
  assert(count('.post')===30,'scroll should not load')
  $('[data-cmd=more]').click()
  assert(count('.post')===60,'second batch')
  $('[data-cmd=more]').click()
  assert(count('.post')===63&&!$('[data-cmd=more]'),'bounded final batch')
  assert(!list.textContent.includes('November')&&!list.textContent.includes('Girls Band Cry'),'stale posts')
  $('#timeline [data-cmd=hide]').click()
  rows.unshift(post(66,boundary+1000),post(67,boundary-36*day,{repostBy:'WakanaMaruoka',repostedAt:boundary+2000}))
  await feed()
  await wait(dot,'new posts should relight dot')
  $('#mix').click()
  $('[data-filter=unread]').click()
  assert(count('.post')===2&&count('.repostLine')===1,'new post and genuine repost')
  $('#timeline [data-cmd=mark]').click()
  await wait(()=>!dot()&&count('.post')===0,'combined mark all')
  $('#timeline [data-cmd=hide]').click()
  return 'read boundary, late arrivals, 30+30+3, real repost, combined mark OK'
}
