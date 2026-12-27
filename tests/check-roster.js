// Executed exclusively by the offline browser suites after seeding a temporary profile.
export function checkRoster(replay){
  const by=s=>document.querySelector(s)
  const errors=[]
  let count=0
  for(const {id,newest,keys,reply,quote,shares} of replay.synthetic||replay){
    by('[data-profile="'+id+'"]').click()
    const has=()=>[...document.querySelectorAll('#timeline .post')].map(n=>n.dataset.key)
    if(!has().includes('p:'+newest))errors.push([id,'latest'])
    for(const kind of ['reply','quote','repost']){
      by('[data-filter="'+kind+'"]').click()
      const list=has()
      if(JSON.stringify(list)!==JSON.stringify(keys[kind].slice(0,30)))errors.push([id,kind,list.length,keys[kind].length])
      if(kind==='repost'&&list.length&&!by('.post .repostLine'))errors.push([id,'repost line'])
      if(kind==='reply'&&list.length&&!by('.post .origin'))errors.push([id,'reply text'])
      if(kind==='quote'&&list.length&&!by('.post .origin'))errors.push([id,'quote text'])
      const related=kind==='reply'?reply:kind==='quote'?quote:null
      if(related){
        const node=by('.post[data-key="p:'+related.id+'"] section.origin a[href$="/status/'+related.parent+'"]')?.closest('section')
        if(!node?.querySelector('p,img,video'))errors.push([id,kind,'linked content',related.id])
      }
      if(kind==='repost'&&shares)for(const key of shares){
        const card=by('.post[data-key="r:'+key+'"]')
        if(!card?.querySelector('.repostLine')||!card.querySelector('p,img,video')||
           !card.querySelector('.postFoot a[href$="/status/'+key+'"]'))errors.push([id,'original',key])
      }
      count++
    }
    by('#timeline [data-cmd=hide]').click()
  }
  // Public captures include an album-specific check in addition to the roster.
  if(replay.synthetic)return {count,errors}
  by('[data-profile=KazanoHiori]').click()
  by('[data-filter=repost]').click()
  const box=by('#postSearch')
  box.value='OVERLAY OF HOPES'
  box.dispatchEvent(new Event('input',{bubbles:true}))
  const card=by('[data-post="2135540902147789029"]')
  if(!card||!card.textContent.includes('lantis_imasSC')||!card.textContent.includes('近藤玲奈')||
     !card.textContent.includes('OVERLAY OF HOPES')||!card.querySelector('[data-photo]')||
     !card.querySelector('a[href="https://x.com/lantis_imasSC/status/2135540902147789029"]'))errors.push(['album'])
  const more=card?.querySelector('.readMore')
  if(!more)errors.push(['album expand'])
  else{
    more.click()
    if(card.querySelector('.folded')||more.getAttribute('aria-expanded')!=='true')errors.push(['expand'])
    more.click()
    if(!card.querySelector('.folded'))errors.push(['collapse'])
  }
  return {count,errors}
}

// Construct a separate set of IDs for each profile. These are deterministic
// rendering fixtures and never stand in for a comparison with current X data.
export function syntheticRoster(profiles,seed){
  const feeds={},synthetic=[]
  for(const [n,p] of profiles.entries()){
    const key=i=>String(2135200000000000000n+BigInt(n*100+i))
    const rows=structuredClone(seed)
    rows.forEach((row,i)=>{
      row.id=key(10-i)
      row.member=p.id
      row.time=Date.now()-60000*(i+1)
      if(row.repostBy){row.repostBy=p.handle;row.observedAt=row.time}
      else row.author=p.handle
    })
    rows[1].parent.id=rows[1].parentId=key(1)
    rows[2].quote.id=key(2)
    feeds[p.id]=rows
    synthetic.push({id:p.id,newest:key(10),keys:{reply:['p:'+key(9)],quote:['p:'+key(8)],repost:['r:'+key(7)]},
      reply:{id:key(9),parent:key(1)},quote:{id:key(8),parent:key(2)},shares:[key(7)]})
  }
  return {feeds,synthetic}
}
