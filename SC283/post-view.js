import {escape as h,url} from './model.js'
import {tr} from './i18n.js'
import {image,movie} from './social.js'
import {kinds,entryKey} from './feed.js'
import {person} from './cast.js'
import {fmt,icon,portrait} from './ui.js'

export const link=t=>'https://x.com/'+encodeURIComponent(t.author)+'/status/'+encodeURIComponent(t.id)
export const labels={all:'全部',original:'投稿',reply:'回复',repost:'转帖',quote:'引用',media:'媒体'}
const external='target="_blank" rel="noopener noreferrer"'
const textLink=(href,text)=>'<a href="'+h(href)+'" '+external+'>'+h(text)+'</a>'
function linkify(text){
  let at=0,out=''
  for(const m of String(text||'').matchAll(/https?:\/\/[^\s<>"'「」【】、，。！？]+|(?<![\w@])@\w{1,15}\b/giu)){
    out+=h(text.slice(at,m.index))
    const value=m[0].replace(/[.,!)\]]+$/,'')
    const mention=value.startsWith('@')
    const href=mention?'https://x.com/'+value.slice(1):url(value)
    out+=href?textLink(href,mention||value.length<58?value:new URL(href).hostname+'…'):h(value)
    at=m.index+value.length
  }
  return out+h((text||'').slice(at))
}
function thumbnail(src){
  const u=new URL(src)
  if(u.hostname==='pbs.twimg.com'&&u.searchParams.get('name')==='orig')u.searchParams.set('name','medium')
  return u.href
}
function body(t,fold=false){
  const photos=(t.media||[]).filter(image).map((src,i)=>'<a href="'+h(src)+'" data-photo '+external+'><img src="'+h(thumbnail(src))+'" '+(image(t.mediaFallback?.[i])?'data-fallback="'+h(t.mediaFallback[i])+'" ':'')+'loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="'+tr('推文配图')+' '+(i+1)+'"></a>').join('')
  const videos=(t.videos||[]).filter(movie).map(src=>'<video controls playsinline preload="none" src="'+h(src)+'"></video><a hidden class="text" href="'+link(t)+'" '+external+'>'+tr('在 X 查看视频')+'</a>').join('')
  const long=fold&&(t.text?.length>260||t.text?.split('\n').length>9)
  const more=long?'<button type="button" class="readMore" aria-expanded="false">'+tr('展开全文')+'</button>':''
  return (t.text?'<p dir="auto"'+(long?' class="folded"':'')+'>'+linkify(t.text)+'</p>':'')+more+
    (photos?'<div class="media">'+photos+'</div>':'')+videos+
    (t.needsVideo&&!videos?textLink(link(t),tr('在 X 查看视频')+' ↗'):'')+
    (t.truncated?textLink(link(t),tr('展开全文')+' ↗'):'')
}
function reference(t,label){
  return '<section class="origin"><b>'+label+'</b> · '+textLink(link(t),'@'+t.author+' ↗')+' <time>'+fmt(t.time)+'</time>'+body(t)+'</section>'
}
export function postContent(t,fold=false){
  let result=''
  if(t.parent)result+=reference(t.parent,tr('回复原帖'))
  else if(t.parentId||t.replyTo)result+='<div class="origin">'+textLink(t.parentId?'https://x.com/i/status/'+t.parentId:link(t),
    tr('回复')+' '+(t.replyTo|| (t.target?'@'+t.target:''))+' · '+tr('在 X 查看')+' ↗')+'</div>'
  result+=body(t,fold)
  if(t.quote)result+=reference(t.quote,tr('引用原帖'))
  else if(t.quoteId||t.isQuote||t.checkQuote)result+='<div class="origin">'+textLink(t.quoteId?'https://x.com/i/status/'+t.quoteId:link(t),tr(t.quoteId||t.isQuote?'引用原帖':'在 X 查看')+' ↗')+'</div>'
  return result
}
export function card(t,i,unread,mixed){
  const p=person[t.member]
  const owner=t.repostBy?'<div class="repostLine">'+icon('refresh',14)+h(p.name)+' · '+tr('转帖')+
    '<span class="spacer"></span>'+tr(t.repostedAt?'转帖时间':'首次看到')+' '+fmt(t.repostedAt||t.observedAt)+'</div>':''
  const name=!t.repostBy&&mixed?p.name:'@'+t.author
  const badge=kinds(t).filter(k=>k!=='repost').map(k=>'<span class="tag '+k+'">'+tr(labels[k])+'</span>').join('')
  return '<article class="post" data-post="'+h(t.id)+'" data-key="'+h(entryKey(t))+'" data-owner="'+h(t.member)+'">'+owner+
    '<div class="byline">'+(mixed?'<button class="jumpMember" data-member="'+p.id+'" title="'+h(p.name)+'">'+portrait(p)+'</button>':'')+
    '<b title="@'+h(t.author)+'">'+textLink('https://x.com/'+t.author,name)+'</b>'+badge+'<span class="spacer"></span>'+
    (unread?'<i class="unseen" title="'+tr('未读')+'"></i>':'')+'<time title="'+h(new Date(t.time).toLocaleString())+'">'+fmt(t.time)+'</time></div>'+
    postContent(t,true)+'<div class="postFoot"><button data-draft="'+i+'">'+icon('calendar',15)+tr('加入日历')+'</button>'+
    '<button data-thread="'+i+'">'+icon('list',15)+tr('互动')+'</button>'+
    '<span class="spacer"></span><a href="'+link(t)+'" '+external+'>'+tr('查看原帖')+icon('link',14)+'</a></div></article>'
}
