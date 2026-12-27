import {needsDetail} from './social.js'
import {tr} from './i18n.js'
import {escape as h,today} from './model.js'
import {person,official} from './cast.js'
import {History} from './history.js'
import {entryKey,isRecent,PAGE_SIZE,unread,markRead,matchesPost} from './feed.js'
import {card,labels,link,postContent} from './post-view.js'
import {$,icon,btn,portrait,db,send,fmt,modal,toast} from './ui.js'
import {renderInto} from './markup.js'
import {conversation} from './conversation.js'
import {editor} from './calendar.js'

export const hasUnread=(state,id)=>state.feeds[id]?.some(t=>isRecent(t)&&unread(t,state['seen:'+id]))||false
export function reader(state,dots){
  const tl=$('timeline'),pending=new Set()
  let history=new History(),selected=null,filter='all',query='',limit=PAGE_SIZE,display=[],readTimer,dirty=false,unreadKeys,opener
  const expanded=new Set()
  const mixed=()=>selected==='combined'
  const ids=()=>mixed()?state.prefs.following:[selected]
  const isOpen=()=>selected&&!tl.hidden
  const canRead=()=>isOpen()&&!document.hidden&&!$('modal').open
  const entryId=t=>t.member+':'+entryKey(t)
  const isNew=t=>unread(t,state['seen:'+t.member])
  const allRows=()=>history.list(state,ids())
  const position=()=>mixed()||query||filter==='unread'?null:history.position(state,selected)
  const filtered=()=>allRows().filter(t=>(filter!=='unread'||unreadKeys.has(entryId(t)))&&matchesPost(t,filter==='unread'?'all':filter,query,person[t.member]))
  const keyOf=el=>el.dataset.owner+':'+el.dataset.key
  function updateRead(){
    dots()
    for(const el of tl.querySelectorAll('.post')){
      const t=display[Number(el.querySelector('[data-draft]').dataset.draft)]
      if(t&&!isNew(t))el.querySelector('.unseen')?.remove()
    }
    const mark=tl.querySelector('[data-cmd="mark"]')
    if(mark)mark.disabled=!ids().some(id=>hasUnread(state,id))
  }
  async function acknowledge(groups,through=0){
    await navigator.locks.request('sc283-seen',async()=>{
      const data=await db.get(['feeds',...[...groups.keys()].map(id=>'seen:'+id)])
      const patch={}
      for(const [id,keys] of groups){
        const key='seen:'+id
        const next=markRead(data.feeds?.[id]||[],data[key],keys,through)
        if(JSON.stringify(next)!==JSON.stringify(data[key]))patch[key]=next
      }
      if(Object.keys(patch).length)await db.set(patch)
    }).catch(()=>toast(tr('保存失败，请重试')))
  }
  function visible(){
    if(!canRead())return []
    const viewport=tl.querySelector('.posts').getBoundingClientRect()
    return [...tl.querySelectorAll('.post')].filter(el=>{
      const box=el.getBoundingClientRect()
      return el.querySelector('.unseen')&&Math.min(box.bottom,viewport.bottom)-Math.max(box.top,viewport.top)>=Math.min(96,box.height*.65)
    })
  }
  function scheduleRead(){
    clearTimeout(readTimer)
    const start=new Set(visible())
    if(!start.size)return
    readTimer=setTimeout(()=>{
      const groups=new Map()
      for(const el of visible()){
        if(!start.has(el))continue
        const id=el.dataset.owner
        if(!groups.has(id))groups.set(id,[])
        groups.get(id).push(el.dataset.key)
      }
      if(groups.size)acknowledge(groups)
    },950)
  }
  function status(){
    if(!isOpen())return
    const info=state.feedInfo||{},busy=pending.has(selected)
    const controls=tl.querySelector('[data-cmd="refresh"]')
    controls.disabled=busy||!ids().length
    controls.classList.toggle('spin',busy)
    const more=tl.querySelector('[data-cmd=more]')
    if(more)more.disabled=busy
    let line
    if(mixed()){
      const subtitle=tl.querySelector('header small')
      if(subtitle)subtitle.textContent=tr('我的关注')+' · '+ids().length
      const n=ids().filter(id=>state.feeds[id]?.length).length
      line=tr('已取得')+' '+n+' / '+ids().length+' · '+tr('按时间排序')
    }else{
      const records=info.sources?.[selected]||{}
      const time=info.times?.[selected]
      const failed=records.yahoo?.status
      line=time?tr('上次获取')+' '+fmt(time):tr(state.feeds[selected]?.length?'本地缓存':'未取得数据')
      if(!busy&&['error','layout','limit','partial'].includes(records.profile?.status))line=tr('部分未更新')+' · '+line
      else if(!busy&&['error','layout','limit'].includes(failed))line=tr(failed==='limit'?'请求过多，稍后重试':'部分未更新')+' · '+line
    }
    tl.querySelector('.sourceStatus').textContent=busy?tr('正在获取…'):state.autoFeed===false?tr('已暂停'):line
    updateRead()
  }
  function paint(reset=false){
    if(!isOpen())return
    status()
    const list=tl.querySelector('.posts')
    if(!reset&&[...list.querySelectorAll('video')].some(v=>!v.paused)){dirty=true;return}
    dirty=false
    let anchor,offset=0
    const top=list.getBoundingClientRect().top
    if(!reset&&list.scrollTop>8){
      const el=[...list.querySelectorAll('.post')].find(n=>n.getBoundingClientRect().bottom>top+5)
      if(el){anchor=keyOf(el);offset=el.getBoundingClientRect().top-top}
    }
    const focus=document.activeElement
    const focusKey=focus?.closest('.post')
    if(filter==='unread')for(const t of allRows())if(isNew(t))unreadKeys.add(entryId(t))
    const rows=filtered()
    if(anchor)limit=Math.max(limit,rows.findIndex(t=>entryId(t)===anchor)+6)
    const before=display[0]
    const added=before?rows.findIndex(t=>entryId(t)===entryId(before)):0
    const jump=tl.querySelector('.jumpTop')
    if(anchor&&added>0&&rows.slice(0,added).some(isNew)){
      jump.classList.add('newPosts')
      jump.title=tr('新动态')+' · '+added
      jump.dataset.count=tr('新动态')
    }
    if(reset||!anchor)jump.classList.remove('newPosts')
    const more=rows.length>limit||!!position()
    display=rows.slice(0,limit)
    tl.querySelector('.readerFoot span').textContent=tr(filter==='unread'?'未读':labels[filter])+' · '+display.length
    const empty=filter!=='all'||query?tr('没有符合条件的动态'):!ids().length?tr('尚未关注成员'):pending.has(selected)?tr('正在获取公开动态…'):tr('暂时没有可用动态')
    const action=!ids().length?btn('manage',tr('我的担当'),'settings','soft',tr('我的担当')):filter!=='all'||query?btn('clear',tr('重置筛选'),'refresh','soft',tr('重置筛选')):pending.has(selected)?'':btn('reload',tr('立即刷新'),'refresh','soft',tr('立即刷新'))
    renderInto(list,(display.map((t,i)=>card(t,i,isNew(t),mixed())).join('')||
      '<div class="empty">'+icon('list',30)+'<p>'+empty+'</p>'+action+'</div>')+
      (more?btn('more',tr('加载更多'),'down','soft',tr('加载更多')):''))
    if(more)list.querySelector('[data-cmd=more]').disabled=pending.has(selected)
    for(const b of list.querySelectorAll('.readMore')){
      if(expanded.has(keyOf(b.closest('.post'))))showFull(b,true)
    }
    list.scrollTop=0
    const find=k=>[...list.querySelectorAll('.post')].find(el=>keyOf(el)===k)
    const keep=anchor&&find(anchor)
    if(keep)list.scrollTop=keep.getBoundingClientRect().top-top-offset
    if(focusKey)find(keyOf(focusKey))?.querySelector(focus.hasAttribute('data-draft')?'[data-draft]':'a')?.focus({preventScroll:true})
    tl.querySelector('.jumpTop').hidden=list.scrollTop<80
    for(const v of list.querySelectorAll('video'))v.onerror=()=>{v.hidden=true;v.nextElementSibling.hidden=false}
    for(const img of list.querySelectorAll('[data-photo] img'))img.onerror=()=>{
      const a=img.parentElement
      if(!a)return
      if(img.dataset.fallback&&img.src!==img.dataset.fallback){
        img.src=img.dataset.fallback
        delete img.dataset.fallback
        return
      }
      if(img.src!==a.href){img.src=a.href;return}
      a.classList.add('missingPhoto')
      a.textContent=tr('图片未加载')+' ↗'
    }
    scheduleRead()
  }
  async function refresh(quiet=false){
    const id=selected
    if(!isOpen()||pending.has(id)||!ids().length)return
    pending.add(id)
    if(display.length)status();else paint()
    try{
      const r=mixed()?await send('followed'):await send(quiet?'autoMember':'member',id)
      if(!quiet&&id===selected&&isOpen()){
        const msg=r.fresh?'已取得新动态':r.status==='empty'?'未返回帖子':
          !r.count?'暂时无法连接，已保留本地内容':r.incomplete||r.checked>r.count?'部分未更新':'暂无新动态'
        toast(tr(msg))
      }
    }catch{if(!quiet)toast(tr('暂时无法连接，已保留本地内容'))}
    finally{
      pending.delete(id)
      if(selected===id&&isOpen()){
        status()
        if(!display.length)paint()
      }
    }
  }
  function requestDetails(){
    if(!canRead()||state.autoFeed===false)return
    if(display.some(needsDetail)||filter==='quote'&&allRows().some(t=>t.checkQuote))
      send('details',{member:selected,kind:filter==='unread'?'all':filter}).catch(()=>{})
  }
  function check(){
    if(state.autoFeed!==false&&canRead()&&!mixed()&&Date.now()-(state.feedInfo?.sources?.[selected]?.yahoo?.at||0)>=55000)refresh(true)
  }
  function open(p){
    if(!isOpen()||!tl.contains(document.activeElement))opener=document.activeElement
    $('calendar').hidden=true
    $('veil').hidden=tl.hidden=false
    history=new History();selected=p.id;filter='all';query='';limit=PAGE_SIZE
    const profile=mixed()?'<div class="mixBadge">'+icon('list',22)+'</div><div><h2>'+tr('关注动态')+'</h2><small>'+tr('我的关注')+' · '+ids().length+'</small></div>':
      '<a class="openProfile" href="https://x.com/'+p.handle+'" target="_blank" title="'+tr('在新标签页打开 X 主页')+'">'+portrait(p)+icon('link',12)+'</a><div><h2>'+h(p.name)+'</h2><a href="https://x.com/'+p.handle+'" target="_blank">@'+p.handle+'</a></div>'
    const controls=mixed()?btn('manage',tr('我的担当'),'settings','icon'):btn('permalink',tr('按链接补帖'),'plus','icon')
    renderInto(tl,'<header>'+profile+'<span class="spacer"></span>'+controls+btn('refresh',tr('刷新动态'),'refresh')+btn('hide',tr('关闭'),'close')+'</header>'+
      '<div class="feedSearch">'+icon('search',17)+'<input type="search" id="postSearch" autocomplete="off" aria-label="'+tr('搜索已缓存动态')+'" placeholder="'+tr('搜索已缓存动态')+'">'+
      btn('mark',tr('全部标为已读'),'check','text',tr('全部标为已读'))+'</div>'+
      '<div class="feedTabs">'+Object.entries({all:labels.all,unread:'未读',...labels}).map(([k,v])=>'<button data-filter="'+k+'" aria-pressed="'+(k==='all')+'">'+tr(v)+'</button>').join('')+'</div>'+
      '<div class="sourceStatus" role="status"></div><div class="posts" tabindex="0"></div>'+
      '<div class="readerFoot"><span></span><span class="spacer"></span>'+btn('xsettings',tr('同步设置'),'settings','text',tr('同步设置'))+'</div>'+
      btn('top',tr('回到顶部'),'up','jumpTop'))
    const list=tl.querySelector('.posts')
    list.onscroll=()=>{
      if(!list.isConnected||!isOpen())return
      const jump=tl.querySelector('.jumpTop')
      jump.hidden=list.scrollTop<80
      if(jump.hidden){jump.classList.remove('newPosts');jump.title=tr('回到顶部')}
      scheduleRead()
    }
    $('postSearch').oninput=e=>{query=e.target.value.trim();limit=PAGE_SIZE;paint(true)}
    paint(true)
    tl.querySelector('[data-cmd="hide"]').focus({preventScroll:true})
    check()
    requestDetails()
  }
  async function more(){
    const member=selected,kind=filter,session=history
    if(!isOpen()||pending.has(member))return
    const start=display.length,rows=filtered(),from=position()
    const showBatch=()=>{limit=start+PAGE_SIZE;paint()}
    if(rows.length-start>=PAGE_SIZE||!from||rows.length>start&&!from.cursor){
      showBatch()
      return
    }
    pending.add(member)
    status()
    try{
      const page=await send('earlier',{member,kind,manual:true,position:from})
      if(!isOpen()||history!==session)return
      session.append(from,page)
      if(kind!==filter||query){paint();return}
      showBatch()
      if(display.length<=start)toast(tr(session.next?'本页没有匹配的动态':'没有更早的动态'))
    }catch{
      if(isOpen()&&history===session&&kind===filter){
        if(rows.length>start)showBatch()
        toast(tr('读取失败'))
      }
    }finally{
      pending.delete(member)
      if(isOpen()&&selected===member)status()
    }
  }
  async function markAll(){
    const session=history
    const groups=new Map(ids().map(id=>[id,(state.feeds[id]||[]).map(entryKey)]))
    await acknowledge(groups,Date.now())
    if(isOpen()&&session===history&&filter==='unread')choose('unread')
  }
  function choose(kind){
    filter=kind;limit=PAGE_SIZE
    if(kind==='repost'&&state.autoFeed!==false)send('reposts').catch(()=>{})
    if(kind==='unread')unreadKeys=new Set(allRows().filter(isNew).map(entryId))
    for(const b of tl.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',b.dataset.filter===kind)
    paint(true)
    requestDetails()
  }
  function preview(photo){
    const files=[...photo.closest('.media').querySelectorAll('a')]
    let i=files.indexOf(photo)
    modal(tr('推文配图'),'<div class="viewer">'+btn('prev',tr('上一张'),'left')+'<a target="_blank" rel="noreferrer"><img referrerpolicy="no-referrer"></a>'+btn('next',tr('下一张'),'right')+'</div><div class="viewerCount"></div>','large photoModal')
    const box=$('modal').querySelector('.viewer')
    const change=d=>{
      i=(i+d+files.length)%files.length
      const img=box.querySelector('img'),file=files[i]
      img.onerror=()=>{
        img.onerror=null
        const preview=file.querySelector('img')?.src
        if(preview&&preview!==img.src)img.src=preview
        else img.alt=tr('图片未加载')+' ↗'
      }
      img.src=box.querySelector('a').href=file.href
      box.querySelector('img').alt=tr('推文配图')+' '+(i+1)
      box.nextElementSibling.textContent=(i+1)+' / '+files.length
    }
    for(const b of box.querySelectorAll('button')){b.hidden=files.length===1;b.onclick=()=>change(b.dataset.cmd==='prev'?-1:1)}
    box.tabIndex=0;box.focus()
    box.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key))change(e.key==='ArrowLeft'?-1:1)}
    change(0)
  }
  async function permalink(){
    const id=selected
    modal(tr('按链接补帖'),'<form id="fetchPost"><div class="reading"><label>'+tr('粘贴本人帖子或转帖的原文链接')+' · @'+person[id].handle+'<input type="url" required autofocus placeholder="https://x.com/…/status/…" id="postUrl"></label><p role="status"></p></div><footer><button class="primary">'+tr('按链接补帖')+'</button></footer></form>')
    const form=$('fetchPost')
    form.onsubmit=async e=>{
      e.preventDefault()
      const b=form.querySelector('button')
      b.disabled=true;form.querySelector('p').textContent=tr('正在获取…')
      const r=await send('permalink',{member:id,url:$('postUrl').value.trim()}).catch(()=>null)
      if(!form.isConnected||!$('modal').open)return
      b.disabled=false
      if(!r?.row){form.querySelector('p').textContent=tr('未能确认该帖子，请检查链接');return}
      modal((r.row.repostBy?person[id].name+' · '+tr('转帖')+' · ':'')+'@'+r.row.author+' · '+fmt(r.row.time),'<div class="reading post">'+postContent(r.row)+'<a class="text" target="_blank" href="'+link(r.row)+'">'+tr('查看原帖')+' ↗</a></div>')
    }
  }
  function showFull(b,open){
    const key=keyOf(b.closest('.post'))
    if(open)expanded.add(key);else expanded.delete(key)
    b.previousElementSibling.classList.toggle('folded',!open)
    b.setAttribute('aria-expanded',open)
    b.textContent=tr(open?'收起':'展开全文')
  }
  tl.onclick=e=>{
    const photo=e.target.closest('[data-photo]')
    if(photo){e.preventDefault();preview(photo);return}
    const b=e.target.closest('button')
    if(!b)return
    if(b.classList.contains('readMore')){
      const open=b.getAttribute('aria-expanded')!=='true'
      showFull(b,open)
      if(!open)b.closest('.post').scrollIntoView({block:'nearest'})
      scheduleRead()
      return
    }
    if(b.dataset.filter)return choose(b.dataset.filter)
    if(b.dataset.member)return open(person[b.dataset.member])
    if(b.dataset.thread)return conversation(state,display[b.dataset.thread])
    if(b.dataset.draft){
      const t=display[b.dataset.draft]
      return editor(null,{date:today(),title:t.text.slice(0,56),note:t.text.slice(0,1800),link:link(t),cast:t.member===official.id||t.repostBy?[]:[t.member]})
    }
    switch(b.dataset.cmd){
      case 'xsettings':state.settings('sync');break
      case 'permalink':permalink();break
      case 'manage':state.settings('producer');break
      case 'clear':$('postSearch').value=query='';choose('all');break
      case 'more':more();break
      case 'top':tl.querySelector('.posts').scrollTop=0;break
      case 'mark':markAll();break
      case 'hide':$('veil').click();break
      case 'reload':case 'refresh':refresh()
    }
  }
  function close(){
    history=new History();display=[];expanded.clear();clearTimeout(readTimer);tl.replaceChildren();selected=null;display=[];dots()
    if(opener?.isConnected)opener.focus({preventScroll:true})
  }
  tl.addEventListener('pause',()=>{if(dirty)queueMicrotask(()=>paint())},true)
  document.addEventListener('visibilitychange',()=>{scheduleRead();check()})
  $('modal').addEventListener('close',scheduleRead)
  setInterval(check,60000)
  return {open,close,status,paint,updateRead,
    marked(id){
      if(!isOpen()||!ids().includes(id))return
      if(filter==='unread'){
        for(const t of allRows())if(t.member===id&&!isNew(t))unreadKeys.delete(entryId(t))
        paint()
      }
    },
    get selected(){return selected},changed(change){
    if(!isOpen())return
    if(ids().some(id=>JSON.stringify(change.oldValue?.[id])!==JSON.stringify(change.newValue?.[id])))paint()
  }}
}
