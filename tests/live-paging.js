// Only run in clean test profiles. Real button clicks. No fixture data.
export async function checkPaging(profiles){
  const api=globalThis.browser||globalThis.chrome
  const db=api.storage.local,$=sel=>document.querySelector(sel)
  const current=()=>[...document.querySelectorAll('#timeline .post')].map(n=>n.dataset.key)
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const wait=async fn=>{
    for(let n=0;n<1500;n++){if(fn())return;await delay(100)}
    throw Error('timeout waiting for page')
  }
  await delay(400)
  const {feeds={},feedInfo={}}=await db.get(['feeds','feedInfo'])
  const recent=Object.values(feeds).flat()
  const now=Date.now(),week=7*86400000
  const expired=recent.filter(t=>now-(t.repostedAt||Math.max(t.since||0,t.time))>week+180000)
  const summary={accounts:profiles.filter(p=>feedInfo.sources?.[p.id]?.profile?.at).length,
    recent:recent.length,expired:expired.length,historyWrites:0,pages:[]}
  const id='KazanoHiori',avatar='[data-profile='+id+']'
  const fail=msg=>{throw Error(msg+' '+JSON.stringify(summary))}
  if(!feeds[id]?.length||expired.length||summary.accounts!==29)fail('unexpected recent coverage')
  $(avatar).click()
  const mark=$('#timeline [data-cmd=mark]')
  mark.click()
  await wait(()=>!$(avatar).classList.contains('unread'))
  const before=await db.get(['feeds','seen:'+id])
  if(!before['seen:'+id]?.through)fail('no read boundary')
  const list=$('#timeline .posts')
  summary.initial=current().length
  for(let i=0;i<2;i++){
    const old=current()
    list.scrollTop=list.scrollHeight
    await delay(300)
    if(current().length!==old.length)fail('automatic pagination')
    const button=$('#timeline [data-cmd=more]')
    if(!button)break
    button.click()
    await wait(()=>!$('#timeline [data-cmd=refresh]').disabled)
    const items=current()
    const added=items.length-old.length
    summary.pages.push(added)
    if(added<0||added>30||items.length!==new Set(items).size)fail('bad page')
    if($('#timeline .unseen')||$(avatar).classList.contains('unread'))fail('dot relit')
    const after=await db.get(['feeds','seen:'+id])
    if(JSON.stringify(before.feeds[id])!==JSON.stringify(after.feeds[id]))summary.historyWrites++
  }
  $('#timeline [data-filter=unread]').click()
  if(current().length||$('#timeline [data-cmd=more]'))fail('unread leak')
  $('#timeline [data-cmd=hide]').click()
  $(avatar).click()
  summary.reopen=current().length
  if(summary.reopen!==summary.initial||summary.historyWrites||!summary.pages.some(n=>n>0))fail('history isolation')
  return summary
}
