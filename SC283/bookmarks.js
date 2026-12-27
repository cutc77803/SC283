import {equals} from './local-calendar.js'

// The caller holds sc283-prefs, shared with preference saves and backup imports.
// Work on the latest stored list. The form may have outlived its original tab state.
export async function commitBookmark(db,before,{index,item,position=index??before.length}){
  const {prefs}=await db.get('prefs')
  const current=prefs?.bookmarks
  if(!Array.isArray(current))throw Error('stale')
  const append=index===undefined&&position===before.length
  if(!append&&!equals(before,current)){
    // Old bookmarks have no stable ID. Only rebase an in-place edit or deletion
    // if the exact entry is still unique and at its original position.
    const target=before[index]
    const unique=rows=>rows.filter(b=>equals(b,target)).length===1
    if(!target||position!==index||!equals(current[index],target)||!unique(before)||!unique(current))throw Error('stale')
  }
  const bookmarks=current.slice()
  if(index!==undefined)bookmarks.splice(index,1)
  if(item)bookmarks.splice(append?bookmarks.length:position,0,item)
  await db.set({prefs:{...prefs,bookmarks}})
}
