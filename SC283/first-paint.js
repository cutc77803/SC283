// Run before styles and module imports. Only extension-local assets are allowed.
;(()=>{
  const css=document.documentElement.style
  let saved={}
  try{saved=JSON.parse(localStorage.getItem('firstWall')||'{}')||{}}catch{}
  const local=s=>typeof s==='string'&&/^Wallpapers\/\d{2}\.[^/]+\/[^/"\\]+\.(jpg|webp|png)$/.test(s)
  const src=local(saved.file)?saved.file:'Wallpapers/12.杜野凛世/1030120060 - 春告窓.jpg'
  const preview=/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(saved.preview)?saved.preview:src
  if(preview===src||local(saved.file)){
    const link=document.createElement('link')
    link.rel='preload';link.as='image';link.href=src;link.fetchPriority='high'
    document.head.append(link)
  }
  css.setProperty('--first-image','url("'+preview+'")')
  if(saved.shade>=0&&saved.shade<=1)css.setProperty('--first-shade',String(saved.shade))
  if(saved.w===innerWidth&&saved.h===innerHeight){
    if(/^[.0-9% ]+$/.test(saved.size))css.setProperty('--first-size',saved.size)
    if(/^[-.0-9px ]+$/.test(saved.pos))css.setProperty('--first-pos',saved.pos)
  }
})()
