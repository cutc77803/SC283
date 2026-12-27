export const api=globalThis.browser??globalThis.chrome

// MV3 background pages and service workers can both stop between alarms.
// Keep only the host and its retry time in this browser session.
export function hostCooldowns(session,now=Date.now){
  const deadlines=new Map()
  const ready=(async()=>{
    try{
      const saved=await session?.get('httpCooldowns')
      for(const [host,until] of Object.entries(saved?.httpCooldowns||{})){
        if(Number.isFinite(until)&&until>now())deadlines.set(host,until)
      }
    }catch{} // In-memory throttling still works if session storage is unavailable.
  })()
  let pending=ready
  return {
    async blocked(host){
      await ready
      return (deadlines.get(host)||0)>now()
    },
    async defer(host,retryAfter){
      await ready
      const at=now(),header=retryAfter?.trim()||''
      const delay=/^\d+$/.test(header)?Number(header)*1000:Date.parse(header)-at
      const until=at+Math.min(3600000,Math.max(60000,Number.isNaN(delay)?300000:delay))
      if((deadlines.get(host)||0)>=until)return pending
      deadlines.set(host,until)
      if(session){
        // Concurrent 429 responses must not overwrite a longer or newer cooldown.
        pending=pending.then(()=>session.set({httpCooldowns:Object.fromEntries(deadlines)})).catch(()=>{})
      }
      return pending
    }
  }
}
