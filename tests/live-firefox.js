// Run only inside the new temporary test profile. No access to personal tabs.
async function runLive(profiles,paging){
  const read=()=>browser.storage.local.get(['feedInfo','feeds'])
  const message=(type,id)=>browser.runtime.sendMessage({type,id})
  const snapshot=async()=>{
    const {feeds={},feedInfo={}}=await read()
    return profiles.map(p=>({handle:p.handle,profile:feedInfo.sources?.[p.id]?.profile?.status,
      posts:(feeds[p.id]||[]).map(t=>({id:t.id,rt:!!t.repostBy,context:t.parent?.id,parent:t.parentId,quote:t.quote?.id,author:t.author}))}))
  }
  let newTabs=0
  const opened=()=>newTabs++
  browser.tabs.onCreated.addListener(opened)
  for(let i=0;i<50;i++){
    const sources=(await read()).feedInfo?.sources||{}
    if(profiles.every(p=>sources[p.id]?.profile?.at))break
    await new Promise(resolve=>setTimeout(resolve,4000))
  }
  const first=await snapshot()
  const failed=profiles.filter((p,i)=>first[i].profile==='error')
  if(failed.length<=12)for(const p of failed)await message('autoMember',p.id)
  await message('home')
  const cold=await snapshot()
  await browser.storage.local.set({autoFeed:false})
  const stats=paging?await checkPaging(profiles):null
  browser.tabs.onCreated.removeListener(opened)
  return {cold,stats,final:await snapshot(),newTabs}
}
