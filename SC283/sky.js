// Each animation paints a small local rectangle. Only the visible scene runs.
const rand=(a,b)=>a+Math.random()*(b-a)
const pick=a=>a[Math.floor(Math.random()*a.length)]
const palette=[
  ['#45e5da','#fff599','#fffcea'],
  ['#fc7194','#93eaff','#ffefc2'],
  ['#9287ff','#ff86cd','#ffe1ad'],
  ['#ffbe70','#ffedba','#fff8db'],
  ['#ff89b5','#ffd790','#fff7dc'],
  ['#85dfff','#cba5ff','#ecffff'],
  ['#cd9eff','#ffabd6','#fff0fa']
]
const sprites=new Map()
function light(color){
  if(!sprites.has(color)){
    const c=document.createElement('canvas')
    c.width=c.height=48
    const g=c.getContext('2d'),grad=g.createRadialGradient(24,24,0,24,24,24)
    grad.addColorStop(0,'white');grad.addColorStop(.12,color)
    grad.addColorStop(.32,color+'70');grad.addColorStop(1,color+'00')
    g.fillStyle=grad;g.fillRect(0,0,48,48)
    sprites.set(color,c)
  }
  return sprites.get(color)
}
const fade=x=>Math.min(1,Math.max(0,x))
function meteor(width,height){
  const length=width*.92,tilt=rand(.19,.32),curve=rand(.17,.25)
  const tint=pick(['#b3dfff','#d1c8ff','#fff0cb','#a7efff'])
  const x=t=>width*.96-length*t
  const y=t=>5+length*(tilt*t+curve*t*t)
  const tail=rand(.25,.36)
  return (ctx,t)=>{
    const end=.87*t+.13*t*t,start=Math.max(0,end-tail)
    const opacity=fade(t*7)*fade((1-t)*4)
    const headX=x(end),headY=y(end)
    const gradient=ctx.createLinearGradient(x(start),y(start),headX,headY)
    gradient.addColorStop(0,tint+'00')
    gradient.addColorStop(.62,tint+'77')
    gradient.addColorStop(1,'#fcffff')
    // Sample the same accelerating arc for both sides of a tapering streak.
    ctx.beginPath()
    for(let n=0;n<=16;n++){
      const u=n/16,a=start+(end-start)*u
      ctx.lineTo(x(a),y(a)-.86*u)
    }
    for(let n=16;n>=0;n--){
      const u=n/16,a=start+(end-start)*u
      ctx.lineTo(x(a),y(a)+.86*u)
    }
    ctx.globalAlpha=opacity*.85
    ctx.fillStyle=gradient;ctx.fill()
    ctx.drawImage(light(tint),headX-3.5,headY-3.5,7,7)
  }
}
// Draw without replacement so consecutive shells have different silhouettes.
const sequence=[]
let previousKind,nextSide=Math.random()<.5
function nextShell(){
  if(!sequence.length)sequence.push('willow','sakura','saturn','bouquet','heart','chrysanthemum','peony')
  let index=Math.floor(Math.random()*sequence.length)
  if(sequence[index]===previousKind)index=(index+1)%sequence.length
  previousKind=sequence.splice(index,1)[0]
  return previousKind
}
function burst(w,h,level){
  const kind=nextShell(),r=w*.415,cx=w/2,cy=w*.45
  const colors=pick(palette),gold=light('#ffdc89'),white=light('#fffbe4')
  const wind=rand(-.065,.065),size=Math.max(.8,Math.min(1.45,r/155))
  const count=Math.round(48+level*.34),shells=[]
  // Coordinates are fractions of the outer radius. Each group has its own
  // ignition, drag, gravity, colour transitions and intrinsic rotation.
  function shell(n,color,shape,{x=0,y=0,delay=0,span=.95,fall=.34,drag=4,trail=.11,
      second=colors[2],twist=0,glints=.35,scale=1}={}){
    const sparks=[]
    for(let j=0;j<n;j++){
      const a=(j+rand(-.16,.16))*Math.PI*2/n
      const [vx,vy]=shape(a,j)
      sparks.push({vx:vx*r,vy:vy*r,life:rand(.76,1),phase:rand(0,6.28),
        sparkle:Math.random()<glints,d:rand(6,11)*size*scale})
    }
    shells.push({sparks,x:cx+x*r,y:cy+y*r,delay,span,fall:fall*r,drag,trail,
      twist,color,second,core:light(color),tip:light(second)})
  }
  function circle(radius,scatter=.045){
    return a=>{
      const l=radius*rand(1-scatter,1+scatter)
      return [Math.cos(a)*l,Math.sin(a)*l]
    }
  }
  if(kind==='willow'){
    shell(count,'#ffbd58',circle(.96,.08),{drag:5,fall:1.06,trail:.25,glints:1,second:'#fff1ac'})
    shell(32,'#fff8ce',circle(.59,.12),{delay:.08,fall:.7,trail:.19,glints:.9})
  }else if(kind==='saturn'){
    const tilt=rand(-.72,.72)
    shell(52,colors[1],a=>[Math.cos(a)*Math.cos(tilt)-.31*Math.sin(a)*Math.sin(tilt),
      Math.cos(a)*Math.sin(tilt)+.31*Math.sin(a)*Math.cos(tilt)],{twist:.26,fall:.19,trail:.055})
    shell(36,colors[0],circle(.55,.07),{delay:.05,fall:.2,twist:-.3})
    shell(17,colors[2],circle(.29),{delay:.13,span:.7})
  }else if(kind==='heart'){
    shell(count,'#ff80b4',a=>[.86*Math.sin(a)**3,-.053*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))-.11],
      {fall:.2,second:'#ffdeea',trail:.06,glints:.12})
    shell(26,'#fff3bf',circle(.34,.19),{delay:.19,span:.67})
  }else if(kind==='sakura'){
    shell(count,'#ffa9cd',a=>{
      const len=.55+.42*Math.pow(.5+.5*Math.cos(5*a+Math.PI/2),.63)
      return [Math.cos(a)*len,Math.sin(a)*len]
    },{twist:.15,fall:.16,trail:.07,second:'#ffedfa'})
    shell(27,'#ffe894',circle(.32,.18),{delay:.11,span:.65,fall:.16})
  }else if(kind==='bouquet'){
    shell(35,colors[0],circle(.68,.14),{span:.6,fall:.17})
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5-1.57
      shell(18,colors[i%3],circle(.29,.12),{x:.66*Math.cos(a),y:.66*Math.sin(a),
        delay:.24+i*.037,span:.6,fall:.19,glints:.52,scale:.82})
    }
  }else if(kind==='chrysanthemum'){
    shell(count,colors[0],circle(.98),{twist:.49,trail:.18,glints:.72,fall:.53,second:colors[1]})
    shell(32,colors[1],circle(.71),{twist:-.52,delay:.055,trail:.18,fall:.4})
    shell(18,'#fff2bf',circle(.36),{delay:.14,span:.72,fall:.26})
  }else{
    shell(count,colors[0],circle(.95,.11),{trail:.09,second:colors[1]})
    shell(33,colors[1],circle(.6,.19),{delay:.06,trail:.08,glints:.8})
    shell(21,colors[2],circle(.34,.12),{delay:.2,span:.68,fall:.26})
  }
  const samples=Array.from({length:6},()=>({}))
  return (ctx,t)=>{
    const u=(t-.22)/.78
    if(u<0){
      const v=t/.22
      for(let j=0;j<16;j++){
        const f=v-j*.014
        if(f<=0)break
        const y=cy+(h-cy)*(1-f)**1.52
        const x=cx+wind*r*2*(1-f)+Math.sin(f*12)*.75
        const d=(j?5:13)*size
        ctx.globalAlpha=(1-j/16)*.88*fade(v*8)
        ctx.drawImage(gold,x-d/2,y-d/2,d,d)
      }
      return
    }
    ctx.lineWidth=.95*size
    ctx.globalCompositeOperation='lighter'
    for(const g of shells){
      const age=(u-g.delay)/g.span
      if(age<=0||age>=1)continue
      if(age<.23){
        const d=r*(g.x===cx?1:.42)*(.49+age*3)
        ctx.globalAlpha=.68*(1-age/.23)
        ctx.drawImage(g.core,g.x-d/2,g.y-d/2,d,d)
        ctx.drawImage(white,g.x-d/6,g.y-d/6,d/3,d/3)
      }
      for(let j=0;j<samples.length;j++){
        const e=samples[j],a=Math.max(0,age-g.trail*j*.43)
        const dist=(1-Math.exp(-g.drag*a))/(1-Math.exp(-g.drag))
        e.c=dist*Math.cos(g.twist*a);e.s=dist*Math.sin(g.twist*a)
        e.x=g.x+wind*r*a;e.y=g.y+g.fall*a*a
      }
      const [front,mid,end]=samples
      ctx.strokeStyle=age<.44?g.color:g.second
      for(const s of g.sparks){
        if(age>=s.life)continue
        const x=front.x+s.vx*front.c-s.vy*front.s,y=front.y+s.vy*front.c+s.vx*front.s
        const alpha=fade(age*7)*fade((s.life-age)*3.65)*(age<.33?1:.76+.24*Math.cos(age*52+s.phase))
        ctx.globalAlpha=alpha*.59
        ctx.beginPath();ctx.moveTo(x,y)
        ctx.quadraticCurveTo(mid.x+s.vx*mid.c-s.vy*mid.s,mid.y+s.vy*mid.c+s.vx*mid.s,
          end.x+s.vx*end.c-s.vy*end.s,end.y+s.vy*end.c+s.vx*end.s)
        ctx.stroke()
        if(s.sparkle){
          for(let j=2;j<6;j++){
            const e=samples[j]
            ctx.globalAlpha=alpha*(6-j)*.18*fade(e.c*4)
            ctx.drawImage(gold,e.x+s.vx*e.c-s.vy*e.s-2,e.y+s.vx*e.s+s.vy*e.c-2,4,4)
          }
        }
        const d=s.d*(1.15-age*.43)
        ctx.globalAlpha=alpha
        ctx.drawImage(age>.42+.08*Math.sin(s.phase)?g.tip:g.core,x-d/2,y-d/2,d,d)
      }
    }
  }
}

let levels={},target,raf,timer,last=0,interval=1000/60,slow=0,previousFrame=0
const pool=[],active=[],due={meteor:0,fireworks:0}
function spawn(type,now){
  const canvas=pool.pop()||document.createElement('canvas')
  const meteorMode=type==='meteor'
  const w=Math.round(meteorMode?Math.min(innerWidth*.7,innerHeight*1.1)*rand(.68,1):
    Math.min(innerWidth*.56,innerHeight*.66)*rand(.66,1))
  const h=Math.ceil(w*(meteorMode ? .64:1.31))
  const preview=target.id==='fxPreview'
  const scale=preview ? .55:Math.min(devicePixelRatio,1.4,880/w)
  canvas.width=Math.max(1,Math.ceil(w*scale));canvas.height=Math.max(1,Math.ceil(h*scale))
  const ctx=canvas.getContext('2d')
  ctx.scale(scale,scale)
  // Keep the centre of the wallpaper quieter for portraits.
  const inset=rand(.01,.29)*(innerWidth-w)
  if(!meteorMode)nextSide=!nextSide
  const left=meteorMode?rand(0,innerWidth-w):nextSide?inset:innerWidth-w-inset
  const top=rand(0,Math.max(0,innerHeight*.81-(meteorMode?h:w)))
  canvas.style.cssText=`position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px`
  canvas.style.opacity=Math.min(1,.37+levels[type]*.011)
  target.append(canvas)
  const duration=meteorMode?rand(1050,1600):rand(2750,3570)
  active.push({type,canvas,ctx,w,h,start:now,duration,draw:meteorMode?meteor(w,h):burst(w,h,levels[type])})
  due[type]=now+rand(.86,1.16)*(meteorMode?123000:164000)/(levels[type]+10)
}
function recycle(i){
  const {canvas}=active.splice(i,1)[0]
  canvas.remove()
  if(pool.length<3)pool.push(canvas)
}
function tick(now){
  raf=0
  if(!target)return
  if(active.length&&previousFrame){
    slow=Math.max(0,Math.min(35,slow+(now-previousFrame>24?3:-1)))
    if(slow>=16)interval=1000/30
    if(slow===0)interval=1000/60
  }
  previousFrame=now
  if(now-last<interval-1.6){raf=requestAnimationFrame(tick);return}
  last=now
  let next=Infinity
  for(const type of ['meteor','fireworks']){
    if(!levels[type])continue
    if(now>=due[type]&&active.length<4)spawn(type,now)
    next=Math.min(next,due[type])
  }
  for(let i=active.length-1;i>=0;i--){
    const a=active[i],t=(now-a.start)/a.duration
    if(t>=1||!levels[a.type]){recycle(i);continue}
    a.ctx.clearRect(0,0,a.w,a.h)
    a.draw(a.ctx,t)
  }
  if(active.length)raf=requestAnimationFrame(tick)
  else if(isFinite(next)){
    last=previousFrame=0
    timer=setTimeout(()=>{raf=requestAnimationFrame(tick)},Math.max(10,next-now))
  }
}
function refresh(){
  const d=document.getElementById('modal')
  const enabled=(levels.meteor||levels.fireworks)&&!document.hidden&&document.getElementById('veil').hidden
  const next=enabled?(d.open&&!d.classList.contains('framing')?document.getElementById('fxPreview'):document.getElementById('petals')):null
  clearTimeout(timer);cancelAnimationFrame(raf)
  if(target!==next){
    while(active.length)recycle(0)
    target=next
    due.meteor=due.fireworks=last=previousFrame=slow=0
    interval=1000/60
  }
  if(target)raf=requestAnimationFrame(tick)
  else pool.length=0
}
let watching=false
export function sky(meteor,fireworks){
  if(!watching&&!meteor&&!fireworks)return
  if(!watching){
    watching=true
    const observer=new MutationObserver(refresh)
    observer.observe(document.getElementById('modal'),{childList:true,attributeFilter:['open','class']})
    observer.observe(document.getElementById('veil'),{attributeFilter:['hidden']})
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('resize',()=>{target=null;refresh()})
  }
  if(!levels.meteor&&meteor)due.meteor=0
  if(!levels.fireworks&&fireworks)due.fireworks=0
  levels={meteor,fireworks}
  for(const a of active)a.canvas.style.opacity=Math.min(1,.37+levels[a.type]*.011)
  refresh()
}

