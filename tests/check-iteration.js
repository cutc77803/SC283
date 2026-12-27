export async function checkIteration(){
  const api=globalThis.browser||globalThis.chrome
  const db=api.storage.local
  const {feeds={}}=await db.get('feeds')
  const post={id:'2026122719080000001',text:'明日 20:30～21:30「動作確認専用」生配信します',author:'reina_kondo',member:'KazanoHiori',time:Date.now(),media:[],videos:[]}
  await db.set({feeds:{...feeds,KazanoHiori:[post]}})
  let found
  for(let i=0;i<100&&!found;i++){
    await new Promise(resolve=>setTimeout(resolve,100))
    found=(await db.get('liveSchedule')).liveSchedule?.events.find(e=>e.id==='air:'+post.id)
  }
  if(!found||found.cast.join()!=='KazanoHiori'||found.time!=='20:30'||found.end!=='21:30'){
    const {liveSchedule,autoFeed,feeds:cache}=await db.get(['liveSchedule','autoFeed','feeds'])
    throw Error('new post did not update calendar '+JSON.stringify({found,autoFeed,at:liveSchedule?.at,count:liveSchedule?.events?.length,saved:cache?.KazanoHiori?.[0]?.id===post.id}))
  }
  await db.set({feeds})
  if(!(await db.get('liveSchedule')).liveSchedule.events.some(e=>e.id===found.id))throw Error('forgot published schedule')
  const $=q=>document.querySelector(q)
  const ok=(v,m)=>{if(!v)throw Error(m)}
  const profile=id=>$('#dock [data-profile="'+id+'"]')
  const closed=()=>$('#timeline').hidden&&$('#veil').hidden&&!$('#timeline').childElementCount&&!$('#dock .current')
  if($('#modal').open)$('#modal').close()
  $('#veil').click()
  for(const id of ['283','KazanoHiori','MorinoRinze']){
    profile(id).click()
    ok(!$('#timeline').hidden&&!$('#veil').hidden&&profile(id).classList.contains('current'),'open '+id)
    profile(id).click()
    ok(closed(),'toggle '+id)
  }
  profile('KazanoHiori').click()
  profile('MorinoRinze').click()
  ok(!$('#timeline').hidden&&profile('MorinoRinze').classList.contains('current'),'switch profile')
  $('#veil').click()
  ok(closed(),'click backdrop')
  $('#mix').click()
  $('#mix').click()
  ok(closed(),'combined feed toggle')
  const pin=$('#links [data-pin]')
  pin.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))
  const same=()=>{
    const upload=$('#pinUpload'),auto=$('#pinAuto')
    ok(upload&&auto&&!auto.disabled,'auto icon available')
    const a=getComputedStyle(upload),b=getComputedStyle(auto)
    for(const k of ['color','backgroundColor','height','width','borderRadius','padding','opacity','fontWeight','cursor'])ok(a[k]===b[k],'inconsistent icon actions '+k)
  }
  same()
  $('#pinAuto').click()
  same()
  $('#modal').close()
  $('#tools [data-cmd=calendar]').click()
  if(!$('.monthBox'))$('#calendar [data-cmd=mode]').click()
  for(let i=0;i<60&&$('#calendar').dataset.month!=='2027-02-01';i++){
    const cmd=$('#calendar').dataset.month>'2027-02-01'?'prev':'next'
    $('#calendar [data-cmd='+cmd+']').click()
  }
  $('#calendar [data-id=KazanoHiori]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))
  const day=$('.day[data-day="2027-02-13"]')
  ok(day?.querySelector('[data-event="prifes:2027"]'),'festival on actor calendar')
  day.querySelector('.daynum').click()
  $('#dayDetails [data-detail="prifes:2027"]').click()
  ok($('.detail .casttags').textContent.includes('近藤玲奈')&&$('.detail .casttags').children.length===8,'verified cast')
  ok($('.detail a[href="https://fes.priconne-redive.jp/"]'),'festival link')
  return 'worker extracted a new timed stream, toggle/switch profiles, identical bookmark actions, filtered PriFes schedule and eight cast members OK'
}
