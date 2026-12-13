(function(root){
  'use strict';
  const username = x => typeof x === 'string' && /^[\w.]{1,30}$/.test(x) && !/^\.+$/.test(x) && !/^(highlights|stories|direct|explore|accounts|reels|p|reel|about|legal|settings|api)$/i.test(x) ? x : '';
  const numeric = x => /^\d{1,30}$/.test(String(x??'')) ? String(x) : '';
  function route(path) {
    const m=/^\/stories\/([\w.]{1,30})(?:\/(\d{1,30}))?\/?$/.exec(path);
    if(!m)return null;
    if(m[1].toLowerCase()==='highlights')return m[2]?{kind:'highlight',groupId:m[2],id:'',username:'',key:'highlight/'+m[2]}:null;
    const user=username(m[1]);return user?{kind:'story',groupId:'',id:m[2]||'',username:user,key:user+'/'+(m[2]||'')}:null;
  }
  const security=typeof module!=='undefined'&&module.exports?require('./security.js'):root.ISSSecurity;
  function mediaUrl(raw){return security.mediaUrl(raw);}
  function mediaKey(raw){try{const u=new URL(mediaUrl(raw));const b=u.pathname.split('/').pop();return b&&b.length>=12&&/\.(?:jpe?g|png|webp|avif|gif|mp4|webm|mov)$/i.test(b)?b:'';}catch{return '';}}
  function sameMedia(a,b){const x=mediaUrl(a),y=mediaUrl(b);if(!x||!y)return false;if(x===y)return true;const k=mediaKey(x);return !!k&&k===mediaKey(y);}
  function profileFromHref(raw){try{const u=new URL(raw,'https://www.instagram.com');if(u.origin!=='https://www.instagram.com')return '';const m=/^\/(?:stories\/)?([\w.]{1,30})\/?$/.exec(u.pathname);return m?username(m[1]):'';}catch{return '';}}
  function hashId(raw){let h=2166136261;for(const c of String(raw))h=Math.imul(h^c.charCodeAt(0),16777619);return String(h>>>0);}
  function identity(s,snapshot,result,header){
    const owner=username(s.username)||username(result?.groupOwner)||username(result?.entry?.username)||username(header);
    return {username:owner,id:numeric(result?.entry?.id)||numeric(s.id)||numeric(snapshot.id)||hashId((snapshot.urls||[])[0]||(snapshot.posters||[])[0]||s.key)};
  }
  function replyOwner(text){return username(/^(?:Reply to|Ответить(?: пользователю)?|Responder a)\s+@?([\w.]{1,30}?)(?:\.{3}|…)?$/i.exec(String(text||'').trim())?.[1]);}
  function verifiedStill(s,snapshot,entry){
    if(snapshot.type!=='video'||entry?.type!=='image'||entry.confirmedStill!==true||!numeric(entry.id)||!mediaUrl(entry.url))return false;
    const known=numeric(s.id)||numeric(snapshot.id);
    if(known)return known===entry.id;
    return !!mediaUrl(entry.matchedPoster)&&[...(snapshot.urls||[]),...(snapshot.posters||[])].some(u=>sameMedia(u,entry.matchedPoster));
  }
  function resolve(s, snapshot, result, header){
    const entry=result?.entry;const type=verifiedStill(s,snapshot,entry)?'image':snapshot.type;
    // Never substitute an unconfirmed video thumbnail for an unresolved video.
    const src=entry?.type===type&&mediaUrl(entry.url)?mediaUrl(entry.url):snapshot.urls.map(mediaUrl).find(Boolean);
    const owner=username(s.username)||username(result?.groupOwner)||username(entry?.username)||username(header);
    if(!src)return {error:type==='video'?'err_no_video_url':'err_photo_loading'};
    if(!owner)return {error:'err_owner'};
    return {url:src,type,username:owner,id:numeric(entry?.id)||numeric(s.id)||numeric(snapshot.id)||hashId(mediaKey(src)||src)};
  }
  function explicitPhoto(s,snapshot,result,header){
    const photo=result?.photo,known=numeric(s.id)||numeric(snapshot.id);
    const owner=username(s.username)||username(header)||username(result?.groupOwner)||username(photo?.username);
    if(!owner)return {error:'err_owner'};
    const imageUrl=raw=>{const u=mediaUrl(raw);return u&&/\.(?:jpe?g|png|webp|avif|gif)$/i.test(new URL(u).pathname)?u:'';};
    const matched=photo&&(!known||known===photo.id)&&(!photo.username||photo.username.toLowerCase()===owner.toLowerCase())&&imageUrl(photo.url);
    const url=matched||(snapshot.posters||[]).map(imageUrl).find(Boolean);
    if(!url||!(/\.(?:jpe?g|png|webp|avif|gif)$/i.test(new URL(url).pathname)))return {error:'err_poster_unavailable'};
    return {url,type:'image',username:owner,id:known||(matched&&numeric(photo?.id))||hashId(mediaKey(url)||url)};
  }
  const api={explicitPhoto,username,numeric,route,mediaUrl,mediaKey,sameMedia,profileFromHref,hashId,resolve,identity,replyOwner,verifiedStill};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ISSCore=api;
})(globalThis);
