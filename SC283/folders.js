import {presets} from './presets.js'
import {activeCard,presetFile,metadata} from './cards.js'
import {details,number,article} from './catalog.js'
import {tr} from './i18n.js'
import {$,toast} from './ui.js'

// Directory handles stay on this device. Keep them separate from imported images.
function rootHandle(handle){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('sc283-folders',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('locations')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('locations',handle?'readwrite':'readonly')
      const store=tx.objectStore('locations'),op=handle?store.put(handle,'root'):store.get('root')
      tx.oncomplete=()=>{resolve(op.result);db.close()}
      tx.onabort=()=>{reject(tx.error);db.close()}
    }
  })
}
export function folders(p){
  if(p.custom)return ['Custom']
  const card=activeCard(p),idol=(presets[p.theme]||presets.MorinoRinze).file.split('/')[1]
  if(presetFile(card.path))return [idol]
  const {kind,fes,sf}=details(card.path)
  return [idol,...(sf?['Song for Prism']:[]),kind==='art'?'Artwork':fes?'FES':kind==='1'?'Produce':'Support']
}
async function descend(root,parts,create){
  let folder=root
  for(const name of parts){
    try{folder=await folder.getDirectoryHandle(name,{create})}
    catch(e){if(!create&&e.name==='NotFoundError')break;throw e}
  }
  return folder
}
export async function saveFile(root,p,blob){
  const dir=await descend(root,folders(p),true),card=activeCard(p)
  const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/avif':'avif','image/bmp':'bmp'}[blob.type.split(';')[0]]
  if(!ext)throw Error()
  const title=card&&((await metadata(card.path))?.[1]||card.title||number(card.path))
  const base=card?(article(card.path)||card.path.split('CardImg-').pop().split('.')[0])+' - '+title:blob.name?.replace(/\.[^.]+$/,'')||'Custom'
  const clean=base.normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,80).replace(/^[. ]+|[. ]+$/g,'')||'SC283'
  for(let i=0;i<1000;i++){
    const name=clean+(i?' ('+i+')':'')+'.'+ext
    try{
      const before=await (await dir.getFileHandle(name)).getFile()
      if(before.size===blob.size){
        const a=new Uint8Array(await before.arrayBuffer()),b=new Uint8Array(await blob.arrayBuffer())
        if(a.every((v,j)=>v===b[j]))return name
      }
      continue
    }catch(e){if(e.name!=='NotFoundError')throw e}
    const file=await dir.getFileHandle(name,{create:true})
    const stream=await file.createWritable()
    try{await stream.write(blob);await stream.close()}
    catch(e){await stream.abort().catch(()=>{});throw e}
    return name
  }
  throw Error()
}
async function pickRoot(root){
  const selected=await showDirectoryPicker({id:'sc283-wallpapers',mode:'readwrite',...(root?{startIn:root}:{})})
  let target=selected
  if(selected.name==='SC283'){
    try{target=await selected.getDirectoryHandle('Wallpapers')}catch{}
  }
  await rootHandle(target)
  return target
}
export async function exportRoot(){
  const root=await rootHandle()
  if(root&&await root.requestPermission({mode:'readwrite'})==='granted')return root
  return pickRoot(root)
}
export function bindExport(p,load){
  const save=$('saveOriginal'),show=$('showOriginal'),choose=$('chooseRoot'),line=$('wallLocation')
  const prefs=structuredClone(p),parts=folders(prefs)
  let root
  function display(file){
    const base=root?(root.name==='Wallpapers'?'Wallpapers':root.name):'SC283/Wallpapers'
    line.textContent=[base,...parts,file].filter(Boolean).join(' / ')
    if(!root)line.textContent+=' · '+tr('首次请选中插件的 Wallpapers 文件夹')
  }
  display()
  const ready=rootHandle().then(r=>{root=r;display()}).catch(()=>{})
  async function pick(){
    root=await pickRoot(root);display()
  }
  function action(button,fn){
    button.onclick=async()=>{
      save.disabled=show.disabled=choose.disabled=true
      try{
        await ready
        if(!window.showDirectoryPicker)return toast(tr('此浏览器不支持文件夹授权'))
        await fn()
      }catch(e){
        if(e.name!=='AbortError')toast(tr('请检查文件夹权限或重新选择目录'))
      }finally{save.disabled=show.disabled=choose.disabled=false}
    }
  }
  action(choose,pick)
  action(show,async()=>{
    if(!root){await pick();return}
    if(await root.requestPermission({mode:'read'})!=='granted')return
    const folder=await descend(root,parts,false)
    const [file]=await showOpenFilePicker({startIn:folder,multiple:false,types:[{description:tr('壁纸'),accept:{'image/*':['.png','.jpg','.jpeg','.webp','.avif','.gif','.bmp']}}]})
    const image=await file.getFile()
    if(!/^image\/(png|jpeg|webp|avif|gif|bmp)$/.test(image.type))return
    const url=URL.createObjectURL(image),dialog=document.createElement('dialog')
    const img=document.createElement('img')
    img.src=url;img.style.cssText='max-width:85vw;max-height:80vh;cursor:zoom-out'
    dialog.append(img);document.body.append(dialog)
    dialog.onclick=()=>dialog.close()
    dialog.onclose=()=>{URL.revokeObjectURL(url);dialog.remove()}
    dialog.showModal()
  })
  action(save,async()=>{
    if(!root)await pick()
    if(await root.requestPermission({mode:'readwrite'})!=='granted')return toast(tr('请检查文件夹权限或重新选择目录'))
    const blob=await load(prefs)
    const file=await navigator.locks.request('sc283-save-wallpaper',()=>saveFile(root,prefs,blob))
    display(file);toast(tr('已保存原图'))
  })
}
