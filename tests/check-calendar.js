export async function checkCalendar(){
  const $=s=>document.querySelector(s)
  const ok=(v,msg)=>{if(!v)throw Error(msg)}
  if($('#modal').open)$('#modal').close()
  const api=globalThis.browser||globalThis.chrome
  const db=api.storage.local
  const now=Date.now()
  const old=(await db.get('schedule')).schedule
  const snapshot=await (await fetch(api.runtime.getURL('snapshot.json'))).json()
  // Emulate a recently refreshed pre-upgrade cache. Once these events age
  // out of the 90-day calendar retention window use the full fixture instead.
  const legacy=now<Date.parse('2027-03-18')
  const events=snapshot.events.filter(e=>!legacy||!e.bundle)
  await db.set({schedule:{events,failures:[],success:now,checked:now,episodes:[],offAir:{}}})
  await new Promise(resolve=>setTimeout(resolve,100))
  $('#tools [data-cmd=calendar]').click()
  for(let i=0;i<60&&$('#calendar').dataset.month!=='2026-12-01';i++){
    const cmd=$('#calendar').dataset.month>'2026-12-01'?'prev':'next'
    $('#calendar [data-cmd='+cmd+']').click()
  }
  if(!$('.monthBox'))$('#calendar [data-cmd=mode]').click()
  for(const day of [1,2]){
    const id='news:01_20432:day'+day
    const selector='.day[data-day="2026-12-'+(25+day)+'"]'
    const chip=$(selector+' .chip[data-event="'+id+'"]')
    ok(chip&&chip.textContent.includes(' D'+day)&&chip.title.includes('同時視聴会 DAY'+day),'visible viewing chip '+day)
    $(selector+' .daynum').click()
    $('#dayDetails [data-detail="'+id+'"]').click()
    ok($('.detail').textContent.includes('10:30')&&$('.detail').textContent.includes('23:59'),'time and archive')
    ok(document.querySelectorAll('.detail .casttags .following').length===4,'four hosts')
    ok($('.detail a[href$="01_20432"]')&&$('.detail a[href$="re_day'+day+'"]'),'notice and archive links')
    if(day===1)$('#modal').close()
  }
  if(old)await db.set({schedule:old})
  else await db.remove('schedule')
  return 'DAY1/DAY2 calendar grid, times, performers and links OK'
}
