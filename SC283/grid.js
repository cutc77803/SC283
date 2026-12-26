import {eventCount,tr} from './i18n.js'
import {monthLabel,weekdayNames} from './picker.js'
import {holiday} from './appearance.js'
import {timeLabel} from './model.js'
export function monthGrid(canvas,month,events,zone,festivals){
  const g=canvas.getContext('2d'),W=1800
  const y=+month.slice(0,4),m=+month.slice(5,7),first=new Date(month).getUTCDay(),days=new Date(Date.UTC(y,m,0)).getUTCDate()
  const weeks=Math.ceil((first+days)/7)
  const slots=Array.from({length:weeks*7},()=>[])
  for(const e of events)slots[first+Number(e.date.slice(-2))-1].push(e)
  const rowH=Array.from({length:weeks},(_,r)=>Math.max(405,98+Math.max(...slots.slice(r*7,r*7+7).map(a=>a.length))*108))
  const H=420+rowH.reduce((a,b)=>a+b,0),scale=Math.min(1,32000/H)
  canvas.width=Math.round(W*scale);canvas.height=Math.ceil(H*scale)
  g.scale(scale,scale);g.textBaseline='middle'
  const bg=g.createLinearGradient(0,0,W,H)
  bg.addColorStop(0,'#152853');bg.addColorStop(1,'#574885')
  g.fillStyle=bg;g.fillRect(0,0,W,H)
  let clipped=false
  function line(t,x,y,size,width,color='#263963',weight=600){
    function set(){g.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei","Yu Gothic UI",sans-serif'}
    set()
    while(size>22&&g.measureText(t).width>width){size--;set()}
    if(g.measureText(t).width>width){
      clipped=true
      const a=[...t];while(a.length&&g.measureText(a.join('')+'…').width>width)a.pop()
      t=a.join('')+'…'
    }
    g.fillStyle=color;g.fillText(t,x,y)
  }
  function rect(x,y,w,h,r,col){
    g.fillStyle=col;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()
  }
  line('2 8 3    /    '+tr('出演日历'),60,78,35,770,'#b6dfff')
  line(monthLabel(month),56,165,90,950,'white',700)
  g.textAlign='right';line(zone+'    ·    '+eventCount(events.length),1740,174,39,700,'#c2d6ff')
  // Identify the performers behind the color bars on a shared monthly image.
  const people=[...new Set(events.flatMap(e=>e.people))]
  if(people.length&&people.length<=5){
    let right=1738
    for(const p of people.slice().reverse()){
      const label=p.name
      line(label,right,78,30,205,'#fff',600)
      right-=Math.min(205,g.measureText(label).width)+30
      rect(right,66,19,25,8,p.color)
      right-=27
    }
  }
  g.textAlign='center'
  for(let i=0;i<7;i++)line(weekdayNames[i],180+240*i,273,35,215,i===0?'#ffafc9':i===6?'#9bdbff':'white')
  g.textAlign='left'
  let top=320
  for(let r=0;r<weeks;r++){
    for(let j=0;j<7;j++){
      const n=r*7+j,d=n-first+1,x=64+240*j,on=d>=1&&d<=days,h=rowH[r]-8
      rect(x,top,232,h,17,on?'#f6f8ff':'#ffffff14')
      if(!on)continue
      line(String(d),x+17,top+44,42,58,j===0?'#c84672':j===6?'#3565ce':'#223258',700)
      const iso=month.slice(0,8)+String(d).padStart(2,'0')
      if(festivals){
        g.fillStyle='#af4f77';g.font='600 24px "Segoe UI","Microsoft YaHei","Yu Gothic UI",sans-serif'
        g.fillText(holiday(iso),x+76,top+43,147)
      }
      const row=slots[n],step=Math.min(132,(h-86)/(row.length||1))
      row.forEach((e,i)=>{
        const yy=top+78+i*step,colors=e.people.length?e.people.map(p=>p.color):['#819cde']
        rect(x+9,yy,214,step-8,11,'#e6ecfa')
        colors.forEach((c,k)=>rect(x+10,yy+k*(step-9)/colors.length,9,(step-9)/colors.length+.5,2,c))
        line((e.time||timeLabel(e)),x+29,yy+step*.26,32,180,'#4c6090')
        if(/^[\x20-\x7e]+$/.test(e.title)&&e.title.length<=20){
          g.font='700 26px "Segoe UI",sans-serif'
          g.fillStyle='#192b52'
          g.fillText(e.title,x+29,yy+step*.66,183)
        }else line(e.title,x+29,yy+step*.66,32,185,'#192b52',700)
      })
    }
    top+=rowH[r]
  }
  return clipped?tr('内容较多，部分标题会缩短'):''
}
