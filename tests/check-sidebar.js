export async function checkSidebar(){
  const db=(globalThis.browser||globalThis.chrome).storage.local
  const $=s=>document.querySelector(s)
  const ok=(v,label)=>{if(!v)throw Error(label)}
  const wait=async(fn,msg)=>{
    for(let i=0;i<100;i++){
      if(await fn())return
      await new Promise(r=>setTimeout(r,35))
    }
    throw Error(msg)
  }
  const m='MorinoRinze',dot='#dock [data-profile='+m+'].unread'
  const select=(k,v)=>{
    const el=$('[data-preset='+k+']')
    el.value=v
    el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  const seen='seen:'+m
  const before=await db.get(['prefs',seen])
  await wait(()=>$(dot)&&$('#mix').dataset.unread==='1','initial unread marker')
  $('#prefsTool button').click()
  $('[data-tab=sidebar]').click()
  ok(document.querySelectorAll('#sideList input').length===58,'29 sidebar rows')
  const box=k=>$('[data-side='+k+'][value='+m+']')
  box('dots').click()
  ok(!$(dot)&&!$('#mix').dataset.unread&&$('#dock [data-profile='+m+']'),'mute one')
  box('dots').click()
  box('visible').click()
  ok(!$('#dock [data-profile='+m+']')&&!$('#mix').dataset.unread&&box('dots').checked,'hidden and remembered')
  box('visible').click()
  ok($(dot),'restored marker')
  select('visible','following')
  ok(document.querySelectorAll('#dock .avatar').length===before.prefs.following.length,'follow preset')
  select('dots','none')
  ok(!$(dot)&&!$('#mix').dataset.unread,'all muted')
  select('visible','none')
  ok(!$('#dock .avatar')&&$('#mix')&&$('#scrollMore').hidden,'empty sidebar')
  await wait(async()=>{const side=(await db.get('prefs')).prefs.sidebar;return side?.dots?.length===0&&side?.visible?.length===0},'empty preferences persisted')
  select('visible','all')
  select('dots','all')
  ok($(dot)&&$('#company [data-profile="283"]'),'official and cast restored')
  const after=await db.get(['prefs',seen])
  ok(JSON.stringify(after[seen])===JSON.stringify(before[seen])&&JSON.stringify(after.prefs.following)===JSON.stringify(before.prefs.following),'read and follows unchanged')
  await wait(async()=>{const side=(await db.get('prefs')).prefs.sidebar;return side?.dots?.length===29&&side?.visible?.length===29},'restored preferences')
  return '29 profiles, independent dots, mute, follow, clear, restore OK'
}
