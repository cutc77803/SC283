import {imageKey} from './cards.js'
import {feather} from './feathers.js'
import {sky} from './sky.js'
import {tr} from './i18n.js'
import {$,icon} from './ui.js'

// Counts at 50% preserve the density of the original five effects.
const effects={
  petals:[tr('樱花'),25], snow:[tr('飘雪'),44], glitter:[tr('亮片'),25],
  bubbles:[tr('升泡泡'),15], fireflies:[tr('萤火虫'),25],
  confetti:[tr('纸吹雪'),38], meteor:[tr('流星雨'),0],
  bokeh:[tr('柔光光斑'),14], feather:[tr('白羽'),11], hearts:[tr('心形光点'),16],
  fireworks:[tr('花火'),0], diamondDust:[tr('钻石星尘'),82]
}
const colors=['#ffb2cb','#ffe295','#9ce6ff','#cdb6ff','#fffbef','#a1f1de']
const strength=(p,id)=>Math.max(0,Math.min(100,p.effectLevels?.[id]??50))
const enabled=(p,id)=>!!p.effects?.includes(id)
// A missing profile inherits the global settings. A disabled profile stays
// available when the user switches this image back to its individual settings.
function profile(p){
  const local=p.cardEffects?.[imageKey(p)]
  return local?.active?local:p
}
export function effectPanel(){
  return `<section class="wallEffects">
    <div class="scopeBar"><h3>${tr('壁纸特效')}</h3>
      <div class="fxScope" role="group" aria-label="${tr('应用范围')}">
        <button type="button" data-scope="global">${tr('全局')}</button>
        <button type="button" data-scope="card">${tr('仅此卡面')}</button>
      </div>
      <small id="scopeHint"></small>
    </div>
    <div class="fxLevels">${Object.entries(effects).map(([id,[name]])=>
      `<div class="fxLine" id="level-${id}">
        <button type="button" data-effect="${id}"><i aria-hidden="true">${icon('check',12)}</i>${name}</button>
        <input type="range" step="0.1" data-level="${id}" min="0" max="100" aria-label="${name} · ${tr('强度')}">
        <span class="editPercent"><input type="number" min="0" max="100" step="0.1" inputmode="decimal" data-fx-number="${id}" aria-label="${name} · ${tr('强度')} (%)">%</span>
      </div>`).join('')}</div>
  </section>`
}
function syncPanel(p){
  const config=profile(p),local=config!==p
  for(const b of document.querySelectorAll('[data-scope]'))b.setAttribute('aria-pressed',(b.dataset.scope==='card')===local)
  $('scopeHint').textContent=local?tr('更改只应用于当前壁纸'):tr('未单独设置的壁纸共用此配置')
  for(const id in effects){
    const row=$('level-'+id),on=enabled(config,id)
    row.querySelector('button').setAttribute('aria-pressed',on)
    for(const input of row.querySelectorAll('input')){
      input.disabled=!on
      if(input!==document.activeElement)input.value=strength(config,id)
    }
  }
}

function particle(id,index){
  const el=document.createElement('i'),r=Math.random
  if(id==='feather')return feather(el,index)
  if(id==='diamondDust'){
    // Parallax: distant grains are slower, smaller and less reflective.
    const depth=r(),far=depth<.47,near=depth>.86
    const duration=22-11*depth+4*r()
    const ice=['#d1f4ffbb','#b7dfffaa','#f4faffaa','#fff0cbad','#eee0ff99'][Math.floor(r()*5)]
    el.className='diamondDust'+(far?' far':near?' near':'')
    el.style.cssText=`left:${r()*100}%;--y:${r()*110-5}vh;--wind:${r()*22-13}px;
      --dx:${r()*110-55}px;--dy:${r()*90-45}px;--s:${.48+.86*depth};
      --tilt:${r()*56-28}deg;--ice:${ice};--period:${3.2+r()*3.9}s;--phase:-${r()*7}s;
      animation-duration:${duration}s;animation-delay:-${r()*duration}s`
    return el
  }
  const duration=id==='glitter'?2+r()*4:id==='confetti'?6+r()*7:7+r()*13
  el.className=id
  el.style.cssText=`left:${r()*100}%;--drift:${r()*150-75}px;--y:${r()*100}vh;--s:${.45+r()*.95};--tint:${colors[Math.floor(r()*colors.length)]};animation-duration:${duration}s;animation-delay:-${r()*duration}s`
  return el
}
export function particles(prefs){
  if($('modal').open&&$('scopeHint'))syncPanel(prefs)
  const p=profile(prefs)
  const host=$('petals'),preview=$('modal').open&&$('fxPreview')
  const total=Object.entries(effects).reduce((n,[id,[,amount]])=>n+(enabled(p,id)?strength(p,id)*amount/50:0),0)
  const ratio=Math.min(1,(globalThis.browser?115:260)/Math.max(total,1))
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
  const level=id=>!reduced&&enabled(p,id)?strength(p,id):0
  const shooting=level('meteor'),fireworks=level('fireworks')
  for(const [id,[,amount]] of Object.entries(effects)){
    if(!amount)continue
    const value=level(id)
    const count=value&&!reduced?Math.max(1,Math.round(amount*value/50*ratio)):0
    let layer=host.querySelector('[data-layer="'+id+'"]')
    if(!layer&&!count)continue
    if(!layer){
      layer=document.createElement('div')
      layer.dataset.layer=id
      host.append(layer)
    }
    if(layer.dataset.value!==String(value)||layer.childElementCount!==count){
      layer.dataset.value=value
      layer.style.opacity=Math.min(1,.35+value*.013)
      while(layer.childElementCount>count)layer.lastChild.remove()
      while(layer.childElementCount<count)layer.append(particle(id,layer.childElementCount))
    }
    if(preview){
      let copy=preview.querySelector('[data-layer="'+id+'"]')
      if(!copy){copy=layer.cloneNode(false);preview.append(copy)}
      copy.style.opacity=layer.style.opacity
      const limit=Math.ceil(count*.55)
      while(copy.childElementCount>limit)copy.lastChild.remove()
      while(copy.childElementCount<limit)copy.append(layer.children[copy.childElementCount].cloneNode())
    }
  }
  host.hidden=!(shooting||fireworks||host.querySelector('i'))
  sky(shooting,fireworks)
}
export function bindEffects(state,d,editPercent){
  particles(state.prefs)
  let frame
  function commit(){
    cancelAnimationFrame(frame)
    particles(state.prefs)
    state.save()
  }
  for(const b of d.querySelectorAll('[data-scope]'))b.onclick=()=>{
    const p=state.prefs,local=b.dataset.scope==='card'
    if(local===(profile(p)!==p))return
    const key=imageKey(p)
    p.cardEffects??={}
    p.cardEffects[key]??={effects:[...(p.effects||[])],effectLevels:{...p.effectLevels}}
    p.cardEffects[key].active=local
    commit()
  }
  for(const button of d.querySelectorAll('[data-effect]'))button.onclick=()=>{
    const config=profile(state.prefs),id=button.dataset.effect,set=new Set(config.effects||[])
    if(set.has(id))set.delete(id);else set.add(id)
    config.effects=[...set]
    commit()
  }
  for(const input of d.querySelectorAll('[data-level]')){
    const number=input.closest('.fxLine').querySelector('input[type=number]')
    editPercent(number,value=>{
      input.value=value
      input.oninput()
      commit()
    })
    input.oninput=()=>{
      const config=profile(state.prefs)
      config.effectLevels??={}
      config.effectLevels[input.dataset.level]=input.valueAsNumber
      number.value=input.value
      cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>particles(state.prefs))
    }
    input.onchange=commit
  }
}
