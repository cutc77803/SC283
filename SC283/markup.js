// All local templates go through the bundled sanitizer. External text and
// attributes are escaped at the point of use as well. Never execute remote HTML.
export function renderInto(node,html){
  const fragment=globalThis.DOMPurify.sanitize(html,{
    RETURN_DOM_FRAGMENT:true,
    USE_PROFILES:{html:true,svg:true},
    FORBID_TAGS:['style','foreignObject','animate','set','use'],
    ADD_ATTR:['target','loading','decoding','autofocus','referrerpolicy','playsinline','webkitdirectory','inert'],
    ADD_DATA_URI_TAGS:['img']
  })
  for(const img of fragment.querySelectorAll('img[data-local-src]')){
    const src=img.dataset.localSrc
    if(src.startsWith('blob:'+location.origin+'/'))img.src=src
    img.removeAttribute('data-local-src')
  }
  for(const link of fragment.querySelectorAll('a[target]'))link.rel='noopener noreferrer'
  node.replaceChildren(fragment)
}
