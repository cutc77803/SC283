import {entryKey,isRecent,newest} from './feed.js'

// One panel, one cursor. Recent items always win on overlap, even when the
// same post was loaded manually just before a live refresh.
export class History {
  rows=new Map()
  used=new Set()
  next=undefined
  position(state,id,now=Date.now()){
    if(this.next!==undefined)return this.next
    const first=state['timeline:'+id]
    if(!first?.head||first.started||now-first.latest>=86400000)return {}
    const visible=new Set((state.feeds[id]||[]).filter(t=>isRecent(t,now)).map(entryKey))
    // The head can straddle the recent window. Include its hidden tail on
    // the first explicit request instead of skipping to the next page.
    if(!first.head.every(k=>visible.has(k)))return {route:first.route}
    return first.cursor?{cursor:first.cursor,route:first.route,before:first.before}:null
  }
  append(position,page){
    if(position.cursor)this.used.add(position.cursor)
    for(const row of page.rows)this.rows.set(entryKey(row),{...row,historyOnly:true})
    this.next=page.next&&!this.used.has(page.next.cursor)?page.next:null
  }
  list(state,ids,now=Date.now()){
    const recent=ids.flatMap(id=>state.feeds[id]||[]).filter(t=>isRecent(t,now)).sort(newest)
    if(!this.rows.size)return recent
    const seen=new Set(recent.map(entryKey))
    return recent.concat([...this.rows.values()].filter(t=>!seen.has(entryKey(t))))
  }
}
