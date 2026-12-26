import {monthGrid} from './grid.js'
import {brief} from './programs.js'
import {eventCount,tr,locale} from './i18n.js'
import {monthLabel,weekdayNames} from './picker.js'
import {timeLabel} from './model.js'
import {modal,$,btn,toast,download} from './ui.js'

// Draw from the filtered month, including all entries beyond the current scroll position.
export async function poster(month,rows,visibleCast,zone,festivals){
  const events=rows.map(e=>({...e,people:visibleCast(e)}))
  const people=[...new Set(events.flatMap(e=>e.people))]
  const avatars=new Map()
  modal(tr('保存图片'),`<div class="posterBody"><div class="posterView"><canvas></canvas></div>
    <div class="posterActions"><h3>${monthLabel(month)}</h3><span>${zone} · ${eventCount(rows.length)}</span>
    ${btn('grid',tr('月历表格'),'calendar','soft',tr('月历表格'))}
    ${btn('wall',tr('手机壁纸'),'','soft',tr('手机壁纸'))}
    ${btn('long',tr('完整长图'),'','soft',tr('完整长图'))}
    <small></small>${btn('savePNG',tr('保存 PNG'),'photo','primary',tr('保存 PNG'))}</div></div>`,'posterBox')
  const pane=$('modal').querySelector('.posterBody'),canvas=pane.querySelector('canvas')
  const button=id=>pane.querySelector('[data-cmd='+id+']')
  const save=button('savePNG')
  save.disabled=true
  await Promise.all(people.map(async p=>{
    const img=new Image();img.src=p.img
    try{await img.decode();avatars.set(p,img)}catch{}
  }))
  if(!pane.isConnected)return
  let full=false,grid=false
  function render(long,isGrid=false){
    grid=isGrid;button('grid').setAttribute('aria-pressed',grid)
    full=long
    button('wall').setAttribute('aria-pressed',!long&&!grid)
    button('long').setAttribute('aria-pressed',long)
    const shorter=events.map(e=>({...e,title:brief(e)}))
    const message=grid?monthGrid(canvas,month,shorter,zone,festivals):draw(canvas,month,shorter,people,avatars,zone,long)
    pane.querySelector('small').textContent=message
    pane.querySelector('.posterView').scrollTop=0
    save.disabled=false
  }
  button('grid').onclick=()=>render(false,true)
  button('wall').onclick=()=>render(false)
  button('long').onclick=()=>render(true)
  save.onclick=()=>{
    const name='283-'+month.slice(0,7)+(grid?'-grid':full?'-list':'-wall')+'.png'
    canvas.toBlob(blob=>blob?download(blob,name,'image/png'):toast(tr('无法生成图片')),'image/png')
  }
  render(false,true)
}
function draw(canvas,month,events,people,avatars,zone,full){
  const g=canvas.getContext('2d')
  const font=(size,weight=500)=>g.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei","Yu Gothic UI",sans-serif'
  function wrap(str,max){
    const lines=[]
    let line=''
    for(const token of str.replace(/\s+/g,' ').trim().match(/[a-zA-Z0-9'_-]+|./gu)||[]){
      if(line&&g.measureText(line+token).width>max){lines.push(line.trimEnd());line=''}
      for(const ch of token){
        if(g.measureText(line+ch).width>max){lines.push(line);line=''}
        if(line||ch!==' ')line+=ch
      }
    }
    if(line)lines.push(line)
    return lines
  }
  let clipped=false
  function shorten(str,max){
    if(g.measureText(str).width<=max)return str
    clipped=true
    const a=Array.from(str)
    while(a.length&&g.measureText(a.join('')+'…').width>max)a.pop()
    return a.join('')+'…'
  }
  const n=events.length,W=1080,two=!full&&n>23
  const cols=two?2:1,count=Math.ceil(n/cols),gap=two?16:0
  const cw=(W-108-gap)/cols
  const top=full?235:500
  const slot=full?0:Math.max(two?59:81,Math.min(230,Math.floor((2260-top)/count)))
  const layouts=events.map(e=>{
    font(36,650)
    const title=wrap(e.title,cw-211)
    font(29)
    const meta=wrap([e.people.map(p=>p.name).join('、'),e.place].filter(Boolean).join('   ·   '),cw-211)
    return {e,title,meta,height:full?Math.max(170,66+title.length*49+meta.length*42):slot}
  })
  const total=full?layouts.reduce((a,o)=>a+o.height,0):count*slot
  const H=full?top+total+108:Math.max(2400,top+total+135)
  const scale=Math.min(1,32000/H)
  canvas.width=Math.round(W*scale);canvas.height=Math.ceil(H*scale)
  g.scale(scale,scale)
  g.textBaseline='middle'
  function text(t,x,y,size,weight=500,color='#fff',max=0){
    font(size,weight);g.fillStyle=color
    g.fillText(max?shorten(t,max):t,x,y)
  }
  function rect(x,y,w,h,r,color){
    g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=color;g.fill()
  }
  function disc(x,y,r,color){
    g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=color;g.fill()
  }
  const bg=g.createLinearGradient(0,0,W,H)
  bg.addColorStop(0,'#101d46');bg.addColorStop(.45,'#253969');bg.addColorStop(1,'#51457c')
  g.fillStyle=bg;g.fillRect(0,0,W,H)
  function bloom(x,y,r,c){
    const b=g.createRadialGradient(x,y,0,x,y,r)
    b.addColorStop(0,c);b.addColorStop(1,'#90ceff00');g.fillStyle=b;g.fillRect(0,0,W,H)
  }
  bloom(W,top-170,840,'#499dde85');bloom(0,H,880,'#c491f366')
  let seed=283
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let i=0;i<H/5;i++){
    const x=rnd()*W,y=rnd()*H,r=rnd()*2.1
    disc(x,y,r,'#e7f4ff80')
    if(i%24===0){rect(x-1,y-8,2,16,1,'#ffffff88');rect(x-7,y-1,14,2,1,'#ffffff88')}
  }
  function face(p,x,y,r){
    disc(x,y,r+3,p.color);disc(x,y,r,'white')
    const img=avatars.get(p)
    if(img){g.save();g.clip();g.drawImage(img,x-r,y-r,r*2,r*2);g.restore()}
  }
  const offset=full?0:Math.max(0,(2260-top-total)*.36)
  const first=top+offset
  text('2 8 3    /    '+tr('出演日历'),60,first-167,29,600,'#b7eaff')
  text(monthLabel(month),56,first-86,65,700)
  const sample=people.slice(0,locale==='en-US'?4:6)
  sample.forEach((p,i)=>face(p,W-105-65*(sample.length-1-i),first-103,37))
  g.textAlign='right'
  text(zone+'    ·    '+eventCount(n),W-66,first-37,25,550,'#c9e8ff')
  g.textAlign='left'
  let y=first
  const dim='#c0d5f4'
  for(const [i,{e,title,meta,height}] of layouts.entries()){
    if(i===count)y=first
    const x=54+(i>=count?cw+gap:0),h=height-(height<100?5:12)
    const color=e.people[0]?.color||'#90d5ff',dy=y+h/2
    const dow=new Date(e.date).getUTCDay(),day=e.date.slice(-2),weekday=weekdayNames[dow]
    const ink=dow===0?'#ffb5cc':dow===6?'#87dcff':'#ffffff'
    rect(x,y,cw,h,Math.min(26,h*.25),'#111e42b8')
    const colors=e.people.length?e.people.map(p=>p.color):[color]
    const len=(h-24)/colors.length
    colors.forEach((c,j)=>rect(x+7,y+12+j*len,7,len+.35,Math.min(3,len/2),c))
    if(two){
      text(day,x+24,dy,27,700,ink)
      text((e.time||timeLabel(e)),x+69,dy,e.time?22:17,600,dim,73)
      text(e.title,x+151,dy,24,600,'#fff',cw-162)
    }else if(!full&&height<130){
      text(day,x+32,dy,40,700,ink)
      text(weekday,x+91,dy,24,500,ink,53)
      text((e.time||timeLabel(e)),x+157,dy,29,600,dim,142)
      if(e.people[0])face(e.people[0],x+325,dy,23)
      text(e.title,x+366,dy,31,650,'#fff',cw-383)
    }else{
      const middle=x+181
      text(day,x+36,y+40,44,700,ink)
      text(weekday,x+98,y+42,23,600,ink,60)
      text((e.time||timeLabel(e)),x+35,y+86,29,650,'#d3ecff',139)
      if(e.time&&e.end&&height>=150)text('– '+e.end,x+35,y+122,23,500,dim)
      if(full){
        let ly=y+44
        for(const t of title){text(t,middle,ly,36,650);ly+=49}
        for(const t of meta){text(t,middle,ly+4,29,500,dim);ly+=42}
      }else{
        const lines=height>=180?2:1
        font(36,650)
        const size=g.measureText(e.title).width<=cw-211?36:g.measureText(e.title).width*.89<cw-211?32:36
        font(size,650)
        const parts=lines>1?wrap(e.title,cw-211):[e.title]
        let ly=dy-(parts.length>1?47:25)
        text(parts[0],middle,ly,size,650,'#fff',cw-211)
        if(parts.length>1){ly+=46;text(parts.slice(1).join(' '),middle,ly,36,650,'#fff',cw-211)}
        const group=e.people.slice(0,3)
        group.forEach((p,j)=>face(p,middle+21+j*39,ly+52,20))
        const indent=group.length?group.length*39+18:0
        const who=e.people.length>3?tr('%s 人').replace('%s',e.people.length):e.people.map(p=>p.name).join('、')
        text([who,e.place].filter(Boolean).join('  ·  '),middle+indent,ly+52,27,500,dim,cw-211-indent)
      }
    }
    y+=height
  }
  return !full&&H>2400?tr('日程较多，已加长图片'):clipped?tr('内容较多，部分标题会缩短'):''
}

