(function(root){
  'use strict';
  const S=typeof module!=='undefined'&&module.exports?require('./security.js'):root.ISSSecurity;
  const C=typeof module!=='undefined'&&module.exports?require('./story-core.js'):root.ISSCore;
  const MAX=20, code=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(x);
  function route(path){const m=/^\/(?:(\w[\w.]{0,29})\/)?p\/([A-Za-z0-9_-]{1,32})\/?$/.exec(path);return m&&(!m[1]||C.username(m[1]))?{code:m[2],username:m[1]||''}:null;}
  function context(path){return !!route(path)||/^\/[\w.]{1,30}\/?$/.test(path)&&!!C.username(path.split('/')[1]);}
  function imageUrl(x){const u=S.mediaUrl(x);return u&&/\.(?:jpe?g|png|webp|avif|gif)$/i.test(new URL(u).pathname)?u:'';}
  function slide(node,index){
    if(!node||typeof node!=='object')return null;
    const video=node.is_video===true||node.media_type===2||node.__typename==='GraphVideo'||node.__typename==='XDTGraphVideo'||!!node.video_url||!!node.video_versions?.length;
    const photo=!video&&(node.media_type===1||node.is_video===false||/^(?:XDT)?GraphImage$/.test(node.__typename||''));
    if(!video&&!photo)return null;
    const candidates=[...(Array.isArray(node.image_versions2?.candidates)?node.image_versions2.candidates.slice(0,32):[]),...(Array.isArray(node.display_resources)?node.display_resources.slice(0,32):[])].map(v=>({url:imageUrl(v?.url||v?.src),area:(Number(v?.width||v?.config_width)||0)*(Number(v?.height||v?.config_height)||0)})).filter(v=>v.url).sort((a,b)=>b.area-a.area);
    const urls=[...new Set([...candidates.map(x=>x.url),imageUrl(node.display_url),imageUrl(node.thumbnail_src),imageUrl(node.thumbnail_url)].filter(Boolean))].slice(0,8);
    return {index,type:video?'video':'image',urls};
  }
  function extract(node){
    if(!node||typeof node!=='object')return null;
    const shortcode=node.shortcode||node.code, username=C.username(node.owner?.username)||C.username(node.user?.username);
    if(!code(shortcode)||!username)return null;
    const edges=node.edge_sidecar_to_children?.edges;
    const children=Array.isArray(node.carousel_media)?node.carousel_media:Array.isArray(edges)?edges.map(e=>e?.node):null;
    if(!children||children.length<2||children.length>MAX)return null;
    const count=node.carousel_media_count??node.edge_sidecar_to_children?.count??children.length;
    if(Number(count)!==children.length)return null;
    const slides=children.map((x,i)=>slide(x,i+1));
    if(slides.some(x=>!x||x.type==='image'&&!x.urls.length))return null;
    return {code:shortcode,username,slides};
  }
  function validate(raw,post){
    if(!raw||raw.code!==post.code||!C.username(raw.username)||post.username&&raw.username.toLowerCase()!==post.username.toLowerCase()||!Array.isArray(raw.slides)||raw.slides.length<2||raw.slides.length>MAX)return null;
    const slides=raw.slides.map((s,i)=>{
      if(!s||s.index!==i+1||!['image','video'].includes(s.type)||!Array.isArray(s.urls)||s.urls.length>8)return null;
      const urls=s.urls.map(imageUrl);if(urls.some(u=>!u)||s.type==='image'&&!urls.length)return null;
      return {index:i+1,type:s.type,urls};
    });
    return slides.some(s=>!s)?null:{code:post.code,username:raw.username,slides};
  }
  function match(data,observed){const matches=data?.slides.filter(s=>s.urls.some(u=>observed.some(v=>C.sameMedia(u,v))))||[];return matches.length===1?matches[0]:null;}
  function plan(data){return data.slides.filter(s=>s.type==='image').map(s=>({index:s.index,url:s.urls[0]}));}
  const api={MAX,code,route,context,imageUrl,extract,validate,match,plan};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ISSPost=Object.freeze(api);
})(globalThis);
