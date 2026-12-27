const types=new Map([
  ['image/png','png'],['image/jpeg','jpg'],['image/webp','webp'],
  ['image/gif','gif'],['image/avif','avif'],['image/bmp','bmp']
])

// Firefox rejects leading dots and relative segments. Also guard against
// Windows device names and a cut in the middle of a surrogate pair.
function safeStem(name){
  const stem=name.normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_')
    .slice(0,80).replace(/[\ud800-\udbff]$/,'').replace(/^[. ]+|[. ]+$/g,'')||'SC283'
  return /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(stem)?'_'+stem:stem
}

export async function downloadImage(api,blob,folders,base){
  const ext=types.get(blob.type.split(';')[0].trim())
  if(!ext)throw Error('Unsupported image type')
  const filename=['SC283','Wallpapers',...folders,safeStem(base)+'.'+ext].join('/')
  const url=URL.createObjectURL(blob)
  try{
    const id=await api.download({url,filename,saveAs:false,conflictAction:'uniquify'})
    await waitForDownload(api,id)
    return id
  }finally{URL.revokeObjectURL(url)}
}

// Register first in case the local blob finishes before the query resolves.
function waitForDownload(api,id){
  return new Promise((resolve,reject)=>{
    function finish(state){
      if(!state||state==='in_progress')return
      api.onChanged.removeListener(changed)
      api.onErased.removeListener(erased)
      if(state==='complete')resolve()
      else reject(Error('Download interrupted'))
    }
    function changed(delta){if(delta.id===id)finish(delta.state?.current)}
    function erased(key){if(key===id)finish('erased')}
    api.onChanged.addListener(changed)
    api.onErased.addListener(erased)
    api.search({id}).then(([item])=>finish(item?.state||'missing'),()=>finish('error'))
  })
}

export async function revealDownload(api,id){
  if(id!=null){
    try{if(await api.show(id))return}catch{}
  }
  return api.showDefaultFolder()
}
