(() => {
  'use strict';
  const root = document.createElement('div');
  root.style.cssText = 'all:initial;position:fixed;z-index:2147483647;display:none;pointer-events:none';
  const shadow = root.attachShadow({mode:'closed'});
  shadow.innerHTML = `<style>
    button{all:unset;box-sizing:border-box;display:grid;place-items:center;width:40px;height:40px;border:1px solid #ffffff33;border-radius:11px;background:#141414c9;color:white;cursor:pointer;pointer-events:auto;transition:background .15s;backdrop-filter:blur(8px)}
    button:hover{background:#000e}button:focus-visible{outline:2px solid white;outline-offset:2px}button:disabled{opacity:.6;cursor:wait}svg{width:21px;height:21px}span{display:none;position:absolute;right:0;top:48px;width:max-content;max-width:245px;padding:8px 11px;background:#171717ed;color:#fff;border-radius:8px;font:12px/1.45 system-ui,sans-serif;box-shadow:0 3px 12px #0005}
  </style><button type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></button><span role="status" aria-live="polite"></span>`;
  const button = shadow.querySelector('button'), status = shadow.querySelector('span');
  // Translate only in the isolated extension context, never in MAIN.
  function t(key, substitutions) {
    const valid=typeof key==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(key);
    return (valid&&(substitutions?chrome.i18n.getMessage(key,substitutions):chrome.i18n.getMessage(key)))||chrome.i18n.getMessage('err_download');
  }
  button.title=t('download_button');
  button.setAttribute('aria-label',button.title);
  let busy = false, toastTimer, lastKey = '';
  const ownMedia=new WeakSet();
  const C=globalThis.ISSCore, S=globalThis.ISSSecurity;
  function story(){return C.route(location.pathname);}
  function rect(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 90 || r.height < 110 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return null;
    for (let p = el; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < .05 || p.getAttribute('aria-hidden') === 'true') return null;
    }
    return r;
  }
  function visibleMedia() {
    const candidates = [];
    for (const el of document.querySelectorAll('video,img')) {
      if(ownMedia.has(el))continue;
      const r = rect(el); if (!r) continue;
      const cx = r.left + r.width/2, cy = r.top + r.height/2;
      const dx = Math.abs(cx-innerWidth/2), dy = Math.abs(cy-innerHeight/2);
      if (dx > Math.min(innerWidth*.25, r.width*.6+20)) continue;
      const area = Math.min(r.right,innerWidth)-Math.max(r.left,0);
      const h = Math.min(r.bottom,innerHeight)-Math.max(r.top,0);
      const score = area*h/(1+dx/65+dy/300);
      candidates.push({el,r,score,type:el.tagName==='VIDEO'?'video':'image'});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const first = candidates[0]; if (!first) return null;
    // Prefer a video over its poster if they occupy substantially the same space.
    return candidates.find(c=>c.type==='video' && c.score>=first.score*.70 && Math.abs(c.r.left-first.r.left)<65 && Math.abs(c.r.top-first.r.top)<65) || first;
  }
  function update() {
    const s = story();
    if (!s) {root.style.display='none';lastKey='';return;}
    if (s.key !== lastKey) {lastKey=s.key;status.style.display='none';}
    const m = visibleMedia();
    if (!root.isConnected) document.documentElement.append(root);
    root.style.display='block';
    // Leave Instagram's top progress bar and header accessible.
    root.style.left = `${Math.max(4,Math.min(innerWidth-44,(m?.r.right ?? Math.min(innerWidth,innerWidth/2+innerHeight*9/32))-52))}px`;
    root.style.top = `${Math.max(8,Math.min(innerHeight-48,(m?.r.top ?? 0)+76))}px`;
  }
  function notify(key, persistent=false, substitutions) {status.textContent=t(key,substitutions);status.style.display='block';clearTimeout(toastTimer);if(!persistent)toastTimer=setTimeout(()=>status.style.display='none',4500);}
  function snapshot(m){
    const el=m.el;
    const urls=[el.currentSrc,el.src,...Array.from(el.querySelectorAll('source')).map(x=>x.src)].filter(Boolean);
    const posters=[];
    if(m.type==='video'){
      if(el.poster)posters.push(el.poster);
      // A video may use MediaSource and a separate poster image in the same card.
      for(const img of document.querySelectorAll('img')){const r=rect(img);if(r&&Math.abs(r.left-m.r.left)<25&&Math.abs(r.top-m.r.top)<25&&Math.abs(r.width-m.r.width)<40&&Math.abs(r.height-m.r.height)<40)posters.push(img.currentSrc||img.src);}
    }
    let id='';for(let p=el,i=0;p&&i<5;p=p.parentElement,i++){id=C.numeric((p.getAttribute('data-media-id')||p.getAttribute('data-story-id')||'').split('_')[0]);if(id)break;}
    return {type:m.type,urls:[...new Set(urls.filter(u=>typeof u==='string'&&u.length<=8192))].slice(0,8),posters:[...new Set(posters.filter(u=>typeof u==='string'&&u.length<=8192))].slice(0,8),id};
  }
  function headerOwner(m){
    const r=m.r;const candidates=[];
    for(const a of document.querySelectorAll('a[href]')){
      const name=C.profileFromHref(a.getAttribute('href'));if(!name)continue;
      const b=a.getBoundingClientRect();if(!b.width||!b.height||b.left<r.left-24||b.right>r.right+24||b.top<r.top-65||b.top>r.top+Math.min(115,r.height*.22))continue;
      const style=getComputedStyle(a);if(style.visibility==='hidden'||style.display==='none')continue;
      const text=(a.textContent||'').trim();const score=(text.toLowerCase()===name.toLowerCase()?100:0)+(a.querySelector('img')?30:0)-Math.abs(b.top-r.top)*.15-(b.left-r.left)*.05;
      candidates.push({name,score});
    }
    candidates.sort((a,b)=>b.score-a.score);
    if(candidates[0])return candidates[0].name;
    for(const el of document.querySelectorAll('input,textarea,[contenteditable=true],[role=textbox]')){
      const b=el.getBoundingClientRect();if(!b.width||!b.height||b.left<r.left-24||b.right>r.right+24||b.top<r.top+r.height*.55)continue;
      for(const value of [el.getAttribute('placeholder'),el.getAttribute('aria-label'),el.getAttribute('data-placeholder'),el.textContent]){const n=C.replyOwner(value);if(n)return n;}
    }
    return '';
  }
  function cached(s,snap,header){
    const nonce=crypto.randomUUID();let result=null;
    function listener(e){try{if(typeof e.detail!=='string'||e.detail.length>12000)return;const r=JSON.parse(e.detail);if(r.nonce!==nonce||result)return;
      const entry=r.entry;const clean=entry&&S.id(entry.id)&&S.type(entry.type)&&entry.type===snap.type&&S.mediaUrl(entry.url)&&(!entry.username||S.owner(entry.username))?{id:entry.id,type:entry.type,url:S.mediaUrl(entry.url),username:entry.username||''}:null;
      const groupOwner=S.owner(r.groupOwner)?r.groupOwner:'';
      const known=s.username||header;
      if(known&&((clean?.username&&clean.username.toLowerCase()!==known.toLowerCase())||(groupOwner&&groupOwner.toLowerCase()!==known.toLowerCase())))return;
      result={entry:clean,groupOwner};}catch{}}
    document.addEventListener('iss-media-response',listener);
    try{document.dispatchEvent(new CustomEvent('iss-media-request',{detail:JSON.stringify({...s,...snap,id:s.id||snap.id,username:s.username||'',nonce})}));}finally{document.removeEventListener('iss-media-response',listener);}
    return result;
  }
  for(const name of ['pointerdown','pointerup','mousedown','mouseup','dblclick'])button.addEventListener(name,e=>e.stopPropagation());
  button.addEventListener('click',async e=>{
    e.preventDefault();e.stopPropagation();if(!e.isTrusted||busy)return;
    const s=story();const m=visibleMedia();if(!s)return;if(!m){notify('story_loading');return;}
    busy=true;button.disabled=true;
    let directVideo, directWasPaused, directSrc;
    try{
      const snap=snapshot(m),header=headerOwner(m);
      const info=cached(s,snap,header),source=C.resolve(s,snap,info,header);
      if(!source.error){
        const current=visibleMedia();
        if(story()?.key!==s.key||!current||current.el!==m.el||JSON.stringify(snapshot(current))!==JSON.stringify(snap))throw Error('err_story_changed');
        if(m.type==='video'){directVideo=m.el;directWasPaused=directVideo.paused;directSrc=directVideo.currentSrc||directVideo.src;directVideo.pause();}
        notify('checking_file',true);
        const result=await chrome.runtime.sendMessage({action:'download-story',...source}).catch(()=>({ok:false}));
        if(result?.ok){notify('download_started');return;}
        if(m.type!=='video')throw Error(result?.error||'err_photo_validation');
        // If a CDN response is rejected, video may still be saved from the visible player.
        await new Promise(resolve=>setTimeout(resolve,1100));
        if(story()?.key!==s.key||!m.el.isConnected||JSON.stringify(snapshot(m))!==JSON.stringify(snap))throw Error('err_story_changed');
      }
      if(m.type==='video'){
        const meta=C.identity(s,snap,info,header);
        if(!meta.username)throw Error('err_owner');
        const video=m.el,src=video.currentSrc||video.src;
        // Visibility can change during seeking or a UI redraw; use pinned element/source instead.
        const active=()=>story()?.key===s.key&&video.isConnected&&(video.currentSrc||video.src)===src;
        const wasPaused=video.paused;
        // Pause immediately, before the asynchronous Blob lookup, to avoid advancing meanwhile.
        video.pause();
        try{
          notify('find_video',true);
          let blob=await ISSRecorder.originalBlob(video);
          if(!blob){
            if(!active())throw Error('err_video_changed');
            const independent=await ISSRecorder.mirror(video);
            if(independent){
              ownMedia.add(independent.video);
              try{
                notify('independent_player',true);
                blob=await ISSRecorder.record(independent.video,{active:()=>independent.video.isConnected,earlyStop:false,progress:n=>notify('record_progress',true,[String(n)])});
              }finally{independent.dispose();}
            }else{
              if(!active())throw Error('err_auto_changed');
              notify('record_wait',true);
              blob=await ISSRecorder.record(video,{active,progress:n=>notify('record_progress_wait',true,[String(n)])});
            }
          }
        notify('saving_file',true);
        await ISSRecorder.send(blob,meta,msg=>chrome.runtime.sendMessage(msg));
        notify('video_started');return;
        }finally{if(active()&&!wasPaused&&video.paused&&video.currentTime<video.duration-.15)video.play().catch(()=>{});}
      }
      throw new Error(source.error||'err_photo_unavailable');
    }catch(err){notify(typeof err?.message==='string'&&/^err_[a-z0-9_]{1,60}$/.test(err.message)?err.message:'err_download');}finally{if(directVideo&&!directWasPaused&&story()?.key===s.key&&directVideo.isConnected&&(directVideo.currentSrc||directVideo.src)===directSrc&&directVideo.paused&&directVideo.currentTime<directVideo.duration-.15)directVideo.play().catch(()=>{});busy=false;button.disabled=false;}
  });
  update();setInterval(update,250);window.addEventListener('resize',update);
})();
