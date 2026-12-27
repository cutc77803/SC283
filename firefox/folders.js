import {presets} from './presets.js'
import {activeCard,presetFile,metadata} from './cards.js'
import {details,number,article} from './catalog.js'
import {tr} from './i18n.js'
import {$,toast} from './ui.js'
import {downloadImage,revealDownload} from './downloads.js'

export function folders(p){
  if(p.custom)return ['Custom']
  const card=activeCard(p),idol=(presets[p.theme]||presets.MorinoRinze).file.split('/')[1]
  if(presetFile(card.path))return [idol]
  const {kind,fes,sf}=details(card.path)
  return [idol,...(sf?['Song for Prism']:[]),kind==='art'?'Artwork':fes?'FES':kind==='1'?'Produce':'Support']
}
export async function exportRoot(){return null}
export async function saveFile(root,p,blob){
  const card=activeCard(p)
  const title=card&&((await metadata(card.path))?.[1]||card.title||number(card.path))
  const base=card?(article(card.path)||card.path.split('CardImg-').pop().split('.')[0])+' - '+title:blob.name?.replace(/\.[^.]+$/,'')||'Custom'
  return downloadImage(browser.downloads,blob,folders(p),base)
}
export function bindExport(p,load){
  const save=$('saveOriginal'),show=$('showOriginal'),prefs=structuredClone(p)
  $('wallLocation').textContent=[tr('下载文件夹'),'SC283','Wallpapers',...folders(prefs)].join(' / ')
  let last
  show.onclick=()=>revealDownload(browser.downloads,last)
  save.onclick=async()=>{
    save.disabled=true
    try{
      last=await saveFile(null,prefs,await load(prefs))
      toast(tr('已保存原图'))
    }catch{toast(tr('未能保存原图'))}
    finally{save.disabled=false}
  }
}
