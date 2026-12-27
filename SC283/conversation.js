import {escape as h} from './model.js'
import {tr} from './i18n.js'
import {postContent,link} from './post-view.js'
import {renderInto} from './markup.js'
import {$,modal,send,fmt,btn} from './ui.js'

// Keep responses in this dialog only. Do not turn other accounts' replies into
// notifications. Reuse a response when switching tabs within the same dialog.
export function conversation(state,post){
  const {id,author,member}=post
  const data=new Map()
  const options={reply:tr('回复'),quote:tr('引用')}
  modal(tr('互动')+' · @'+author,
    '<div class="threadHeader"><div class="threadTabs">'+
    Object.entries(options).map(([k,v])=>'<button data-thread-kind="'+k+'">'+v+'</button>').join('')+
    '</div><span class="spacer"></span>'+btn('reload',tr('刷新动态'),'refresh')+'</div>'+
    '<div class="reading threadBody"><section class="threadSource"><a href="'+link(post)+'" target="_blank">@'+h(author)+' · '+fmt(post.time)+' ↗</a><p dir="auto">'+h(post.text.slice(0,230))+'</p></section>'+
    '<div class="threadStatus" role="status"></div><div id="threadItems"></div></div>','thread')
  const box=$('threadItems'),note=box.previousElementSibling
  const reload=$('modal').querySelector('[data-cmd=reload]')
  const buttons=[...$('modal').querySelectorAll('[data-thread-kind]')]
  let current
  function draw(kind){
    const r=data.get(kind)
    const related=Object.values(state.feeds).flat().filter(t=>!t.repostBy&&t.id!==id&&
      (kind==='reply'?t.parentId===id:t.quote?.id===id||t.quoteId===id))
    const map=new Map((r.rows||[]).map(t=>[t.id,t]))
    for(const t of related){
      const item={...t}
      if(item.parentId===id){delete item.parent;delete item.parentId;delete item.replyTo}
      if(item.quote?.id===id||item.quoteId===id){delete item.quote;delete item.quoteId;delete item.checkQuote;delete item.isQuote}
      map.set(t.id,item)
    }
    const rows=[...map.values()].sort((a,b)=>b.time-a.time)
    reload.disabled=!!r.busy
    reload.classList.toggle('spin',reload.disabled)
    note.textContent=(r.busy?tr('正在获取…'):r.error?tr('读取失败')+' · '+tr('本地缓存'):tr('公开来源'))+
      ' · '+rows.length
    renderInto(box,rows.map(t=>'<article class="post"><div class="byline"><b><a href="'+link(t)+'" target="_blank">@'+h(t.author)+' ↗</a></b><span class="spacer"></span><time>'+fmt(t.time)+'</time></div>'+postContent(t)+'</article>').join('')||
      (r.busy?'':'<div class="empty"><p>'+tr('未找到公开互动')+'</p><a href="'+link(post)+'" target="_blank">'+tr('在 X 查看')+' ↗</a></div>'))
    for(const v of box.querySelectorAll('video'))v.onerror=()=>{v.hidden=true;v.nextElementSibling.hidden=false}
  }
  async function load(kind,force=false){
    current=kind
    for(const b of buttons)b.setAttribute('aria-pressed',b.dataset.threadKind===kind)
    box.parentElement.scrollTop=0
    if(data.has(kind)&&!force)return draw(kind)
    const previous=data.get(kind)?.rows||[]
    data.set(kind,{busy:true,rows:previous})
    draw(kind)
    try{data.set(kind,await send('conversation',{id,author,member,kind}))}
    catch{data.set(kind,{error:true,rows:previous})}
    if(current===kind&&box.isConnected&&$('modal').open)draw(kind)
  }
  for(const b of buttons)b.onclick=()=>load(b.dataset.threadKind)
  reload.onclick=()=>load(current,true)
  load('reply')
}
