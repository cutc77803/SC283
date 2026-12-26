import {greeting} from './birthdays.js'
import {profiles} from './cast.js'
import {tr,region} from './i18n.js'
import {$,btn} from './ui.js'
import {localDay} from './model.js'
import {jp} from './jp.js'
const common={'01-01':['元旦','元日','New Year’s Day'],'02-14':['情人节','バレンタイン','Valentine’s Day'],'10-31':['万圣夜','ハロウィン','Halloween'],'12-24':['平安夜','クリスマスイブ','Christmas Eve'],'12-25':['圣诞节','クリスマス','Christmas']}
const special={
 zh:{'03-08':'妇女节','05-01':'劳动节','05-04':'青年节','06-01':'儿童节','09-10':'教师节','10-01':'国庆节','2026-04-05':'清明节','2027-04-05':'清明节','2026-02-16':'除夕','2027-02-05':'除夕','2027-02-06':'春节','2027-02-20':'元宵节'},
 ja:{'02-11':'建国記念の日','02-23':'天皇誕生日','03-03':'ひな祭り','04-29':'昭和の日','05-03':'憲法記念日','05-04':'みどりの日','05-05':'こどもの日','07-07':'七夕','08-11':'山の日','11-03':'文化の日','11-23':'勤労感謝の日','12-31':'大晦日',...jp},
 en:{'06-19':'Juneteenth','07-04':'Independence Day','11-11':'Veterans Day','12-31':'New Year’s Eve'}
}
const lunar=new Intl.DateTimeFormat('en-u-ca-chinese',{month:'numeric',day:'numeric',timeZone:'UTC'})
const cache=new Map()
// Gregorian Easter (Meeus/Jones/Butcher). Use UTC for calendar dates.
function australianHoliday(iso,d){
  const day=iso.slice(5),weekday=d.getUTCDay()
  const fixed={'01-26':'Australia Day','04-25':'Anzac Day','12-26':'Boxing Day','12-31':'New Year’s Eve'}
  if(fixed[day])return fixed[day]
  if(weekday===1){
    if(day==='01-02'||day==='01-03')return 'New Year’s Day (observed)'
    if(day==='01-27'||day==='01-28')return 'Australia Day (observed)'
  }
  if(day==='12-27'&&[1,2].includes(weekday))return 'Christmas Day (observed)'
  if(day==='12-28'&&[1,2].includes(weekday))return 'Boxing Day (observed)'
  if(day<'03-20'||day>'04-26')return ''
  const y=d.getUTCFullYear(),floor=Math.floor
  const a=y%19,b=floor(y/100),c=y%100
  const h=(19*a+b-floor(b/4)-floor((b-floor((b+8)/25)+1)/3)+15)%30
  const l=(32+2*(b%4)+2*floor(c/4)-h-c%4)%7
  const t=h+l-7*floor((a+11*h+22*l)/451)+114
  const easter=Date.UTC(y,floor(t/31)-1,t%31+1)
  return ({'-2':'Good Friday',0:'Easter Sunday',1:'Easter Monday'})[(d-easter)/86400000]||''
}
export function holiday(iso,language=region){
  const key=language+iso
  if(cache.has(key))return cache.get(key)
  const day=iso.slice(5),d=new Date(iso),m=d.getUTCMonth()+1,w=d.getUTCDay(),n=d.getUTCDate(),rank=Math.ceil(n/7)
  if(language==='en-AU'){
    const au=australianHoliday(iso,d)||common[day]?.[2]||''
    cache.set(key,au)
    return au
  }
  let name=special[language][iso]||special[language][day]||common[day]?.[['zh','ja','en'].indexOf(language)]
  // Some ICU releases place the 2027 new moon one day late.
  // https://www.hko.gov.hk/tc/gts/time/calendar/pdf/files/2027.pdf
  if(language==='zh'&&!iso.startsWith('2027-02')){
    const parts=Object.fromEntries(lunar.formatToParts(d).map(p=>[p.type,p.value]))
    name=({'1-1':'春节','1-15':'元宵节','5-5':'端午节','7-7':'七夕节','8-15':'中秋节','9-9':'重阳节'})[parts.month+'-'+parts.day]||name
  }
  if(language==='en'&&!name){
    if(w===1)name=({'1-3':'MLK Day','2-3':'Presidents’ Day','9-1':'Labor Day','10-2':'Columbus Day'})[m+'-'+rank]
    if(m===5&&w===1&&n>=25)name='Memorial Day'
    if(m===11&&w===4&&rank===4)name='Thanksgiving'
  }
  if(language==='ja'&&!name&&w===1)name=({'1-2':'成人の日','7-3':'海の日','9-3':'敬老の日','10-2':'スポーツの日'})[m+'-'+rank]
  cache.set(key,name||'')
  return name||''
}
const fonts={system:'"Segoe UI","Microsoft YaHei UI","Yu Gothic UI",sans-serif',serif:'Georgia,"Yu Mincho","SimSun",serif',round:'"Arial Rounded MT Bold","Meiryo","Microsoft YaHei",sans-serif',mono:'Consolas,"MS Gothic",monospace'}
const groups={clock:tr('时钟日期'),pins:tr('书签'),upcoming:tr('近期出演'),tools:tr('工具按钮'),search:tr('搜索框'),dock:tr('侧边头像栏')}
const targets={clock:'#clock',pins:'#pins',upcoming:'#upcoming',tools:'#tools .widget,#theme',dock:'#dock',search:'#search'}
const defaults=k=>({font:'system',color:k==='search'?'#233753':'#ffffff',size:100,back:k==='search'?93:['upcoming','tools','dock'].includes(k)?30:0})
const get=(p,k)=>{
  const v={...defaults(k),...(p.look?.[k]??(k==='dock'?p.look?.tools:null))}
  if(!v.fill){
    const [r,g,b]=v.color.match(/\w\w/g).map(x=>parseInt(x,16))
    v.fill=r*.299+g*.587+b*.114>155?'#0e1c3c':'#ffffff'
  }
  return v
}
export function styleHome(p){
  for(const [k,selector] of Object.entries(targets)){
    const {font,color,size,back,fill}=get(p,k)
    const c=color.match(/\w\w/g).map(x=>parseInt(x,16)),light=c[0]*.299+c[1]*.587+c[2]*.114>155
    for(const el of document.querySelectorAll(selector)){
      el.style.setProperty('--homeFont',fonts[font]||fonts.system)
      el.style.setProperty('--fg',color)
      el.style.setProperty('--fontFactor',size/100)
      el.style.setProperty('--plate',fill+Math.round(back*2.55).toString(16).padStart(2,'0'))
      el.style.setProperty('--edge',light?'#06123199':'#ffffffcc')
    }
  }
  const day=localDay(new Date())
  const mark=[p.holidays===false?'':holiday(day),greeting(day)].filter(Boolean).join('\n')
  $('holiday').classList.toggle('celebration',!!greeting(day))
  $('holiday').textContent=mark
  $('holiday').hidden=!mark
}
export function stylePanel(p){
  return `<section class="appearance"><div class="row"><strong>${tr('文字与底色')}</strong><span class="spacer"></span>
    <button class="soft" id="lightPaper">${tr('浅色壁纸')}</button><button class="soft" id="darkPaper">${tr('深色壁纸')}</button></div>
    <div class="styleTools"><select id="styleTarget" aria-label="${tr('主页组件')}">${Object.entries(groups).map(([k,label])=>`<option value="${k}">${label}</option>`).join('')}<option value="all">${tr('所有组件')}</option></select>
    <select id="styleFont" aria-label="${tr('字体')}">${['系统字体','衬线体','圆体','等宽体'].map((v,i)=>`<option value="${Object.keys(fonts)[i]}">${tr(v)}</option>`).join('')}</select>
    </div>
    <div class="inkRow">
    ${['Color','Fill'].map(k=>`<div class="inkField"><button class="inkChoice" type="button" data-ink="${k}">${tr(k==='Color'?'文字颜色':'底色')} <b></b></button><input aria-label="${tr(k==='Color'?'文字颜色':'底色')}" type="color" id="style${k}"></div>`).join('')}
    <button class="soft" id="paletteToggle" aria-expanded="false">${tr('应援色')} ▾</button></div>
    <div id="palette" hidden>${profiles.map(c=>`<button data-swatch="${c.color}" title="${c.idol} · ${c.color.toUpperCase()}" style="--tone:${c.color}"><img src="${c.img}" alt=""><span>${c.id==='283'?'283':c.idol}<b>${c.color.toUpperCase()}</b></span></button>`).join('')}</div>
    <div class="sample" id="sample">12:25　·　283 ${tr('出演日历')}</div>
    <label class="slider">${tr('字号')}<input type="range" min="80" max="125" step="5" id="styleSize"><output></output></label>
    <label class="slider">${tr('底色浓度')}<input type="range" min="0" max="100" id="styleBack"><output></output></label>
    <div class="row"><button class="text" id="styleReset">${tr('重置')}</button><span class="spacer"></span>
    <label><input type="checkbox" id="holidays" ${p.holidays===false?'':'checked'}> ${tr('节日提醒')}</label></div></section>`
}
export function bindStyle(state){
  const target=()=>$('styleTarget').value
  const key=()=>target()==='all'?'clock':target()
  let ink='Color'
  function sync(){
    const v=get(state.prefs,key())
    for(const k of ['Font','Color','Fill','Size','Back']){
      const el=$('style'+k)
      el.value=v[k.toLowerCase()]
      if(el.type==='range')el.nextElementSibling.textContent=el.value+'%'
    }
    for(const b of document.querySelectorAll('[data-ink]')){
      b.setAttribute('aria-pressed',b.dataset.ink===ink)
      b.querySelector('b').textContent=v[b.dataset.ink.toLowerCase()].toUpperCase()
    }
    for(const b of document.querySelectorAll('[data-swatch]'))b.setAttribute('aria-pressed',b.dataset.swatch.toLowerCase()===v[ink.toLowerCase()].toLowerCase())
    styleHome(state.prefs)
    const ref=document.querySelector(targets[key()])
    const sample=$('sample')
    sample.style.cssText='color:'+v.color+';font-family:'+fonts[v.font]+';font-size:'+v.size*.18+'px;background:linear-gradient('+ref.style.getPropertyValue('--plate')+','+ref.style.getPropertyValue('--plate')+'),linear-gradient(105deg,#b8c6e3,#526493);text-shadow:0 1px 5px '+ref.style.getPropertyValue('--edge')
  }
  $('styleTarget').onchange=sync
  const showPalette=on=>{
    $('palette').hidden=!on
    $('paletteToggle').setAttribute('aria-expanded',on)
  }
  $('paletteToggle').onclick=()=>showPalette($('palette').hidden)
  for(const b of document.querySelectorAll('[data-ink]'))b.onclick=()=>{
    ink=b.dataset.ink;showPalette(true);sync()
  }
  $('palette').onclick=e=>{
    const b=e.target.closest('[data-swatch]')
    if(!b)return
    const el=$('style'+ink)
    el.value=b.dataset.swatch;el.onchange()
  }
  for(const k of ['Font','Color','Fill','Size','Back']){
    const el=$('style'+k)
    el.onfocus=()=>{if(el.type==='color'){ink=k;sync()}}
    el.oninput=()=>{
      if(el.type==='color')ink=k
      const look=state.prefs.look??={}
      look.dock??=get(state.prefs,'dock')
      for(const id of target()==='all'?Object.keys(groups):[key()]){
        const before=get(state.prefs,id)
        if(k==='Fill'&&!before.back)before.back=55
        look[id]={...before,[k.toLowerCase()]:el.type==='range'?Number(el.value):el.value}
      }
      sync()
    }
    el.onchange=()=>{el.oninput();state.save()}
  }
  $('holidays').onchange=e=>{state.prefs.holidays=e.target.checked;sync();state.save();state.updateDays()}
  $('styleReset').onclick=()=>{state.prefs.look={};sync();state.save()}
  for(const id of ['lightPaper','darkPaper'])$(id).onclick=()=>{
    const light=id==='lightPaper',look=state.prefs.look??={}
    for(const k in groups)look[k]={...get(state.prefs,k),fill:light?'#ffffff':'#0e1c3c',color:light?'#182947':'#ffffff',back:['clock','pins'].includes(k)?55:k==='search'?90:72}
    sync();state.save()
  }
  sync()
}
