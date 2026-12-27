import {blocked,groupKey,airDate} from './airing.js'
import {today,dayStr} from './model.js'
import {occurrence,slots,scheduledEnd,manualRows,weekday} from './recurrence.js'

const dayMs=86400000
const num=d=>Date.parse(d)/dayMs
const iso=n=>dayStr(new Date(n*dayMs))
const minute=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
const mod=(a,b)=>((a%b)+b)%b
const gcd=(a,b)=>b?gcd(b,a%b):a
const family=e=>e.family||e.seriesId||e.program||e.id
const latest='9999-12-30'

// Keep recurring templates as rules and overlay changes as individual dates.
// In particular, editing one occurrence only removes that slot from comparison.
export function conflictSources(manual,base,omitted=new Set()){
  const flat={},rules=[]
  for(const [id,e] of Object.entries(manual)){
    if(e?.repeat)rules.push(e)
    else flat[id]=e
  }
  const edits=manualRows(flat,base,'1000-01-01',latest,omitted)
  const all={...Object.fromEntries(base.map(e=>[e.id,e])),...edits}
  return [...rules,...Object.values(all).filter(e=>e?.time&&!e.allDay&&!omitted.has(e.id))]
}
function span(e){
  const begin=minute(e.time)
  let end=e.end?minute(e.end):begin+1
  if(end<begin)end+=1440
  return {begin,end}
}
function single(e){
  const start=num(e.date)
  return {e,start,stop:start,...span(e)}
}
function descriptors(list,manual,now){
  const parts=[]
  for(const e of list){
    if(!e||e.cancelled)continue
    const r=e.repeat
    if(!r){
      if(e.time&&!e.allDay&&!blocked(manual,e))parts.push(single(e))
      continue
    }
    const end=scheduledEnd(r,now)
    if(!end)continue
    const skips=new Set(),offset=Number(e.date!==r.start)
    for(const [key,v] of Object.entries(e.exceptions||{})){
      skips.add(num(key)+offset)
      if(!v||key>end&&v.date>end)continue
      const item=occurrence(e,key)
      if(item.time&&!item.allDay&&!blocked(manual,item))parts.push(single(item))
    }
    if(!e.time||e.allDay)continue
    const start=num(e.date),stop=num(end)+offset
    const p={e,r,offset,start,stop,skips,pauses:[],...span(e)}
    const key=groupKey(e),cut=manual['cut:'+key],policy=manual['plan:'+key]
    const night=Number(e.time<'05:00')
    for(const [a,b] of policy?.pauses||[])p.pauses.push([num(a)+night,num(b)+night])
    if(cut?.source==='mute'&&!e.originalGroup)p.stop=Math.min(p.stop,num(cut.date)+(cut.air?night:0)-1)
    if(r.freq==='daily'||r.freq==='weekly'){
      p.period=r.every*(r.freq==='weekly'?7:1)
      const base=mod(weekday(r.start)+6,7)
      p.starts=r.freq==='daily'?[start]:r.days.map(d=>start+mod(mod(d+6,7)-base,p.period))
    }else{
      p.month=Number(r.start.slice(0,4))*12+Number(r.start.slice(5,7))-1
      p.step=r.every*(r.freq==='yearly'?12:1)
      p.dom=Number(r.start.slice(-2))
      p.fixed=r.freq==='monthly'||r.freq==='yearly'
      p.wd=weekday(r.start)
    }
    if(p.period&&p.period%7===0)p.weekdays=p.starts.map(n=>mod(n,7))
    else if(!p.period&&!p.fixed)p.weekdays=[mod(start,7)]
    if(start<=p.stop)parts.push(p)
  }
  return parts
}
const advance=(first,period,n)=>first>=n?first:first+Math.ceil((n-first)/period)*period
function available(p,n){
  if(!p.r)return n
  if(p.skips.has(n))return n+1
  for(const [a,b] of p.pauses)if(n>=a&&n<=b)return b+1
  return n
}
// A reflected single date only requires a membership check, even when the
// series was created many years before the event.
function contains(p,n){
  if(n<p.start||n>p.stop||available(p,n)!==n)return false
  if(!p.r)return true
  if(p.period)return p.starts.some(first=>n>=first&&(n-first)%p.period===0)
  const day=iso(n-p.offset)
  return slots({...p.r,count:0},day,day,1).length!==0
}
function nextMonthSlot(p,n,last){
  const d=new Date((n-p.offset)*dayMs)
  const start=d.getUTCFullYear()*12+d.getUTCMonth()
  for(let i=advance(p.month,p.step,start);i<120000;i+=p.step){
    const year=Math.floor(i/12),month=i%12
    const first=Date.UTC(year,month,1)/dayMs+p.offset
    if(first>last)return Infinity
    const days=Date.UTC(year,month+1,0)/dayMs+p.offset-first+1
    let dom=p.dom
    if(!p.fixed){
      const wd=mod(first-p.offset+4,7)
      if(p.r.freq==='last')dom=days-mod(wd+days-1-p.wd,7)
      else dom=1+mod(p.wd-wd,7)+7*Math.floor((p.dom-1)/7)
    }
    if(dom<=days&&first+dom-1>=n)return first+dom-1
  }
  return Infinity
}
function next(p,n,last){
  if(!p.period)return nextMonthSlot(p,n,last)
  let value=Infinity
  for(const first of p.starts)value=Math.min(value,advance(first,p.period,n))
  return value
}
// Match weekday phases once, then jump straight across pauses or skips.
function regularPair(a,b,shift,lo,hi){
  let best=Infinity
  const g=gcd(a.period,b.period),cycle=a.period/g*b.period
  for(const x of a.starts)for(const y of b.starts){
    if((x-y+shift)%g)continue
    let n=advance(x,a.period,Math.max(lo,y-shift))
    while(n<=hi&&n<best&&(n+shift-y)%b.period)n+=a.period
    while(n<=hi&&n<best){
      const free=Math.max(available(a,n),available(b,n+shift)-shift)
      if(free===n){best=n;break}
      n=advance(n,cycle,free)
    }
  }
  return best
}
function common(a,b,shift,from){
  const lo=Math.max(a.start,b.start-shift,from),hi=Math.min(a.stop,b.stop-shift)
  if(lo>hi)return Infinity
  if(!a.r||!b.r)return contains(a,lo)&&contains(b,lo+shift)?lo:Infinity
  if(a.period&&b.period)return regularPair(a,b,shift,lo,hi)
  if(a.weekdays&&b.weekdays&&!a.weekdays.some(w=>b.weekdays.includes(mod(w+shift,7))))return Infinity
  if(a.step&&b.step){
    const delta=a.offset+shift-b.offset
    let travel=0
    if(a.fixed&&b.fixed){
      const diff=a.dom+delta-b.dom
      // A shifted date can cross at most one month boundary. Its difference
      // must then be the length of the month that actually contains the day.
      if(diff){
        if(!delta||Math.sign(diff)!==Math.sign(delta)||Math.abs(diff)<28||Math.abs(diff)>31||
          (diff>0?a.dom:b.dom)>Math.abs(diff))return Infinity
        travel=Math.sign(diff)
      }
    }else if(!delta&&a.r.freq==='ordinal'&&b.r.freq==='ordinal'&&Math.floor((a.dom-1)/7)!==Math.floor((b.dom-1)/7))return Infinity
    if((!delta||a.fixed&&b.fixed)&&(a.month+travel-b.month)%gcd(a.step,b.step))return Infinity
  }
  // Legacy nth/last weekday schedules and leap dates use real calendar
  // months. Advance to a possible date on both sides instead of sampling.
  let n=lo
  while(n<=hi){
    const left=next(a,n,hi)
    if(left>hi)break
    const right=next(b,left+shift,hi+shift)-shift
    if(right>left){n=right;continue}
    n=Math.max(available(a,left),available(b,left+shift)-shift)
    if(n===left)return n
  }
  return Infinity
}
function asEvent(p,n){
  return p.r?occurrence(p.e,iso(n-p.offset)):p.e
}
export function timeConflicts(drafts,others,manual={},now=today(),from){
  const targets=descriptors(drafts,manual,now)
  if(!targets.length)return []
  const entries=descriptors(others,manual,now)
  const matches=new Map(),todayNum=num(now)
  const first=from?num(from):targets.some(p=>p.stop>=todayNum)?todayNum:-Infinity
  function check(a,b){
    const key=family(b.e)
    if(b.stop<first-1||b.start>a.stop+1||a.start>b.stop+1)return
    for(const shift of [-1,0,1]){
      const begin=b.begin+shift*1440,end=b.end+shift*1440
      if(a.begin>=end||a.end<=begin)continue
      const n=common(a,b,shift,first)
      const at=n*1440+Math.max(a.begin,begin)
      if(at>=(matches.get(key)?.at??Infinity))continue
      const row=asEvent(a,n),other=asEvent(b,n+shift)
      matches.set(key,{at,row,other,day:airDate(row)})
    }
  }
  for(let i=0;i<targets.length;i++){
    const target=targets[i]
    for(const other of entries)check(target,other)
    // A rescheduled exception can collide with another date in its own series.
    for(let j=0;j<i;j++)check(target,targets[j])
  }
  return [...matches.values()].sort((a,b)=>a.at-b.at)
}
