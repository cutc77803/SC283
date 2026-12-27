// Draw a few translucent plumes once. Each filament follows the tangent
// of an arched shaft, with loose down at its base and a swept tip.
const sprites=new Map()
function plume(kind,soft){
  const key=kind*2+Number(soft)
  if(sprites.has(key))return sprites.get(key)
  const c=document.createElement('canvas')
  c.width=c.height=360
  const g=c.getContext('2d')
  g.scale(3,3)
  const bend=[1.42,2.36,.76,1.88][kind]
  const length=[109,114,105,112][kind]
  const radius=length/bend
  const start=[.05,-.26,.34,-.12][kind]
  const dx=radius*(Math.sin(start+bend)-Math.sin(start))
  const dy=radius*(Math.cos(start)-Math.cos(start+bend))
  function point(t,d=0){
    const a=start+bend*t
    return [60-dx/2+radius*(Math.sin(a)-Math.sin(start))+Math.sin(a)*d,
      60+dy/2+radius*(Math.cos(a)-Math.cos(start))+Math.cos(a)*d]
  }
  const r=Math.random
  function stroke(a,b,m,n,width,alpha,color='#fff'){
    g.beginPath();g.moveTo(...a);g.bezierCurveTo(...m,...n,...b)
    g.lineWidth=width;g.globalAlpha=alpha;g.strokeStyle=color;g.stroke()
  }
  g.lineCap='round'
  for(const side of [-1,1]){
    for(let j=0;j<212;j++){
      const t=.116+j/212*.87
      const down=Math.max(0,1-Math.abs(t-.205)/.135)
      const wispy=down>.08&&r()<.66
      const reach=wispy?(r()-.35)*.21:Math.min(.115+.13*t,(1-t)*.92)
      const width=Math.pow(Math.max(0,Math.sin((t-.11)*Math.PI/.89)),.72)
      const gap=1-.35*Math.pow(Math.max(0,Math.cos(46*t+side)),9)
      const d=side*(wispy?5+13*r():width*(side>0?9:14)*gap*(.86+.18*r()))
      const tip=t+reach
      const alpha=wispy ? .14+r()*.34:.19+r()*.29
      stroke(point(t),point(tip,d),point(t+reach*.31,d*.64),
        point(tip-.04,d*(wispy?1.28:.97)),wispy ? .34:.52,alpha,r()<.8?'#ffffff':'#d6ecff')
    }
    for(let j=0;j<34;j++){
      const t=.12+r()*.22,d=side*(3+r()*12)
      stroke(point(t),point(t+.15*r()-.09,d),point(t+.03,d*.42),point(t-.04,d*.9),.36,.44)
    }
  }
  for(let j=0;j<64;j++){
    const t=j/64
    g.beginPath();g.moveTo(...point(t));g.lineTo(...point((j+1)/64))
    g.lineWidth=1.65*(1-t)+.15;g.strokeStyle='#fff';g.globalAlpha=.97-t*.36;g.stroke()
  }
  if(soft){
    const f=document.createElement('canvas');f.width=f.height=c.width
    const ctx=f.getContext('2d')
    ctx.filter='blur(4px)';ctx.drawImage(c,0,0)
    sprites.set(key,f.toDataURL())
  }else sprites.set(key,c.toDataURL())
  return sprites.get(key)
}
export function feather(el,index){
  const r=Math.random,close=index%4===2,far=index%4===1
  const size=close?97+37*r():far?32+15*r():53+22*r()
  const duration=close?16+r()*7:22+r()*13
  const swing=(close?105:56)*(r()+.55)
  const period=6+r()*6
  el.className='feather'
  el.style.cssText=`left:${r()*102-2}%;width:${size}px;height:${size}px;--s:1;
    background-image:url("${plume(index%4===2?Math.floor(r()*4):[0,1,3,2][index%4],close)}");
    --swing:${swing}px;--angle:${r()*90-50}deg;--mirror:${r()<.5?-1:1};
    --alpha:${close ? .54:far ? .59:.92};animation-duration:${duration}s,${period}s;
    animation-delay:-${((index*.618+r()*.19+.16)%1)*duration}s,-${period*r()}s`
  return el
}
