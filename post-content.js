(() => {
  'use strict';
  const P=globalThis.ISSPost,C=globalThis.ISSCore,S=globalThis.ISSSecurity;
  const t=(key,args)=>chrome.i18n.getMessage(key,args)||chrome.i18n.getMessage('err_download');
  const root=document.createElement('div');root.style.cssText='all:initial;position:fixed;z-index:2147483647;display:none;pointer-events:none';
  const shadow=root.attachShadow({mode:'closed'});
  shadow.innerHTML=`<style>
    .actions{display:flex;gap:6px}button{all:unset;box-sizing:border-box;display:grid;place-items:center;width:40px;height:40px;border:1px solid #ffffff44;border-radius:11px;background:#141414dd;color:white;cursor:pointer;pointer-events:auto}button:hover{background:#000e}button:focus-visible{outline:2px solid white;outline-offset:2px}button:disabled{opacity:.5;cursor:wait}button[hidden]{display:none}svg{width:21px;height:21px}span{display:none;position:absolute;right:0;top:48px;width:max-content;max-width:245px;padding:8px 11px;background:#171717ed;color:#fff;border-radius:8px;font:12px/1.45 system-ui,sans-serif;box-shadow:0 3px 12px #0005}
  </style><div class="actions"><button id="one" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg></button><button id="all" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v3H4zM4 10h16v3H4zM12 15v6m-3-3 3 3 3-3"/></svg></button></div><span role="status" aria-live="polite"></span>`;
  const one=shadow.querySelector('#one'),all=shadow.querySelector('#all'),status=shadow.querySelector('span');
  for(const [b,key] of [[one,'post_one'],[all,'post_all']]){b.title=t(key);b.setAttribute('aria-label',b.title);for(const n of ['pointerdown','pointerup','mousedown','mouseup','dblclick'])b.addEventListener(n,e=>e.stopPropagation());}
  let busy=false,timer,oldCode='',lastQuery=0,metadata=null;
  function notify(key,args,persistent=false){status.textContent=t(key,args);status.style.display='block';clearTimeout(timer);if(!persistent)timer=setTimeout(()=>status.style.display='none',5000);}
  function clipped(el){const r=el.getBoundingClientRect();let l=Math.max(0,r.left),top=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
    for(let p=el;p&&p!==document.documentElement;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)<.05||p.getAttribute('aria-hidden')==='true')return null;
      if(p!==el){const b=p.getBoundingClientRect();if(/hidden|clip|scroll|auto/.test(s.overflowX)){l=Math.max(l,b.left);right=Math.min(right,b.right);}if(/hidden|clip|scroll|auto/.test(s.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}}
    }
    const area=Math.max(0,right-l)*Math.max(0,bottom-top);if(r.width<150||r.height<150||area<r.width*r.height*.55||right-l<100||bottom-top<100)return null;return {left:l,top,right,bottom,area};
  }
  function select(post){
    const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(el=>{const r=el.getBoundingClientRect();return r.width>200&&r.height>200;});
    const scope=dialogs.at(-1)||document.querySelector('main');if(!scope)return null;
    const articles=[...scope.querySelectorAll('article')].filter(a=>{const r=a.getBoundingClientRect();return r.width>200&&r.height>150&&r.bottom>0&&r.top<innerHeight;});
    let article=articles.length===1?articles[0]:articles.find(a=>[...a.querySelectorAll('a[href]')].some(l=>{try{return P.route(new URL(l.href).pathname)?.code===post.code;}catch{return false;}}));
    if(!article&&articles.length===0&&dialogs.length)article=scope;if(!article)return null;
    const media=[];for(const el of article.querySelectorAll('img,video')){const r=clipped(el);if(!r)continue;const video=el.tagName==='VIDEO';const url=P.imageUrl(video?el.poster:el.currentSrc||el.src);if(!video&&!url)continue;media.push({el,r,video,url});}
    media.sort((a,b)=>b.r.area-a.r.area);let current=media[0];if(!current)return null;
    const overlapping=media.find(m=>m.video&&m.r.area>=current.r.area*.7&&Math.abs(m.r.left-current.r.left)<65&&Math.abs(m.r.top-current.r.top)<65);if(overlapping)current=overlapping;
    // Only use visible profile links from the post's header, not comments or profile suggestions.
    const names=[];const header=article.querySelector('header')||article;
    for(const a of header.querySelectorAll('a[href]')){const user=C.profileFromHref(a.getAttribute('href'));if(!user)continue;const b=a.getBoundingClientRect();if(b.width<=0||b.height<=0||b.top>current.r.top+95||b.bottom<current.r.top-120)continue;if(a.textContent.trim().toLowerCase()===user.toLowerCase()||a.querySelector('img'))names.push(user);}
    const owner=post.username||names[0]||'';
    const arrows=[...article.querySelectorAll('[aria-label]')].some(el=>/^(next|previous|следующ(?:ая|ее|ий)|предыдущ(?:ая|ее|ий))$/i.test(el.getAttribute('aria-label')||''));
    const observed=[current.url,P.imageUrl(current.el.src)].filter(Boolean);
    return {current,owner,observed,arrows,article};
  }
  function query(post){const nonce=crypto.randomUUID();let result=null;
    const listener=e=>{try{if(result||typeof e.detail!=='string'||e.detail.length>1400000)return;const value=JSON.parse(e.detail);if(value.nonce===nonce)result=P.validate(value.data,post);}catch{}};
    document.addEventListener('iss-post-response',listener);try{document.dispatchEvent(new CustomEvent('iss-post-request',{detail:JSON.stringify({nonce,code:post.code})}));}finally{document.removeEventListener('iss-post-response',listener);}return result;
  }
  function matched(post,view,raw){if(!raw||view.owner&&view.owner.toLowerCase()!==raw.username.toLowerCase())return null;const slide=P.match(raw,view.observed);return slide&&(!view.current.video||slide.type==='video')?{data:raw,slide}:null;}
  function update(){const post=P.route(location.pathname);if(!post){root.style.display='none';oldCode='';metadata=null;return;}
    if(post.code!==oldCode){oldCode=post.code;metadata=null;lastQuery=0;status.style.display='none';}
    const view=select(post);if(!view){root.style.display='none';return;}
    if(Date.now()-lastQuery>1500){lastQuery=Date.now();metadata=query(post)||metadata;}
    const match=matched(post,view,metadata),hasAll=match?P.plan(match.data).length>0:(view.arrows||!!metadata);
    one.hidden=view.current.video||match?.slide.type==='video';all.hidden=!hasAll;
    if(one.hidden&&all.hidden){root.style.display='none';return;}
    if(!root.isConnected)document.documentElement.append(root);root.style.display='block';const width=!one.hidden&&!all.hidden?86:40;
    root.style.left=`${Math.max(4,Math.min(innerWidth-width-4,view.current.r.right-width-10))}px`;root.style.top=`${Math.max(4,Math.min(innerHeight-48,view.current.r.top+10))}px`;
  }
  async function save(e,batch){e.preventDefault();e.stopPropagation();if(!e.isTrusted||busy)return;
    const pagePath=location.pathname,post=P.route(pagePath),view=post&&select(post);if(!view)return;
    const match=matched(post,view,query(post)||metadata);let jobs,owner=match?.data.username||view.owner;
    if(batch){if(!match){notify('err_post_metadata');return;}jobs=P.plan(match.data);}
    else{if(view.current.video||match?.slide.type==='video')return;const url=match?.slide.urls[0]||view.current.url;if(!url){notify('err_photo_loading');return;}jobs=[{index:match?.slide.index??(view.arrows||metadata?0:1),url}];}
    if(!S.owner(owner)){notify('err_post_owner');return;}if(!jobs?.length)return;
    busy=true;one.disabled=all.disabled=true;let done=0;
    try{for(const job of jobs){if(P.route(location.pathname)?.code!==post.code)throw Error('err_post_changed');notify('post_progress',[String(done+1),String(jobs.length)],true);
        const result=await chrome.runtime.sendMessage({action:'download-post-photo',pagePath,type:'image',username:owner,postCode:post.code,index:job.index,url:job.url});if(!result?.ok)throw Error('err_safe_save');done++;
        if(done<jobs.length)await new Promise(r=>setTimeout(r,1100));
      }notify('post_done',[String(done)]);
    }catch{notify('post_failed',[String(done),String(jobs.length)]);}finally{busy=false;one.disabled=all.disabled=false;}
  }
  one.addEventListener('click',e=>save(e,false));all.addEventListener('click',e=>save(e,true));update();setInterval(update,500);window.addEventListener('resize',update);
})();
