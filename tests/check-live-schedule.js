export async function checkLiveSchedule(){
  const api=globalThis.browser||globalThis.chrome
  const get=async url=>{
    const r=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
    if(!r.ok)throw Error(new URL(url).host+' '+r.status)
    return r.text()
  }
  const [page,cast,program]=await Promise.all([
    get('https://fes.priconne-redive.jp/'),get('https://fes2027.g.kuroco.app/rcms-api/1/site_data?_lang=ja'),
    get('https://ch.nicovideo.jp/voicegarage/blomaga/ar2241085')
  ])
  if(!page.includes('プリコネフェス2027')||!JSON.parse(cast).cast.some(p=>p.subject.includes('近藤玲奈'))||!program.includes('麻雀14'))throw Error('unexpected public data')
  for(let i=0;i<150;i++){
    const {liveSchedule}=await api.storage.local.get('liveSchedule')
    if(liveSchedule?.visited?.festival)return 'Background festival verification, official site, cast and channel data OK'
    if(liveSchedule?.at)throw Error('Background festival verification failed')
    await new Promise(resolve=>setTimeout(resolve,250))
  }
  throw Error('Schedule inspection timed out')
}
