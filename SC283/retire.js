// An unpacked copy can restart with new code without dispatching onInstalled.
// Run from the worker and first page, only doing work when legacy keys exist.
const obsolete=['xDirect','xHome','xAuto','xSweep','profileCursor','publicCalendar','curated','curatedAt','curatedError','publicChecked','publicPartial','remote','subscription','sharedError']
export async function retireSubscriptions(api){
  const db=api.storage.local
  const remaining=db.getKeys?await db.getKeys():Object.entries(await db.get(obsolete)).filter(([,v])=>v!==undefined).map(([k])=>k)
  if(!obsolete.some(k=>remaining.includes(k)))return
  await navigator.locks.request('sc283-local-calendar',async()=>{
    const {remote,xDirect,subscription,importedCalendar}=await db.get(['remote','xDirect','subscription','importedCalendar'])
    if(!importedCalendar&&remote&&remote===subscription?.remote&&Array.isArray(subscription.events)){
      await db.set({importedCalendar:subscription.events})
    }
    for(const address of [remote,xDirect&&'https://x.com']){
      if(!address)continue
      try{
        const origin=new URL(address).origin+'/*'
        if(!api.runtime.getManifest().host_permissions.includes(origin))await api.permissions.remove({origins:[origin]})
      }catch{}
    }
    await db.remove(obsolete)
  })
}
