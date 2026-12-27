import {tr} from './i18n.js'

const components={
  clock:'时钟日期',search:'搜索框',pins:'书签',brand:'企划标志',
  upcoming:'近期出演',dock:'成员动态',theme:'壁纸切换',petals:'壁纸特效',
  notebook:'变更提醒',calendarTool:'出演日历',layoutTool:'调整布局',prefsTool:'设置'
}
const presets=[['时间和搜索',['clock','search']],['仅时钟',['clock']],['仅壁纸',[]]]
export function selectedWidgets(prefs){
  const value=prefs.minimalWidgets
  return Array.isArray(value)?Object.keys(components).filter(k=>value.includes(k)):[...presets[0][1]]
}
export function minimalPanel(){
  return '<section id="minimalPanel"><div class="miniHead"><b>'+tr('极简模式保留')+'</b><div>'+
    presets.map(([name],i)=>'<button type="button" data-mini-preset="'+i+'">'+tr(name)+'</button>').join('')+
    '</div></div><div class="miniOptions">'+Object.entries(components).map(([id,name])=>
    '<label><input type="checkbox" data-mini="'+id+'"><span>'+tr(name)+'</span></label>').join('')+
    '</div></section>'
}
export function bindMinimal(prefs,changed=()=>{}){
  const panel=document.getElementById('minimalPanel')
  const inputs=[...panel.querySelectorAll('[data-mini]')]
  const buttons=[...panel.querySelectorAll('[data-mini-preset]')]
  function paint(){
    const chosen=selectedWidgets(prefs)
    for(const el of inputs)el.checked=chosen.includes(el.dataset.mini)
    buttons.forEach((b,i)=>{
      const keys=presets[i][1]
      b.setAttribute('aria-pressed',keys.length===chosen.length&&keys.every(k=>chosen.includes(k)))
    })
  }
  function set(keys){
    prefs.minimalWidgets=[...keys]
    paint()
    changed()
  }
  buttons.forEach((b,i)=>b.onclick=()=>set(presets[i][1]))
  for(const el of inputs)el.onchange=()=>set(inputs.filter(e=>e.checked).map(e=>e.dataset.mini))
  paint()
  return panel
}
