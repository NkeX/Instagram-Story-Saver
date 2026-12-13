(() => {
  'use strict';
  const C=globalThis.ISSCore, cache=new Map(), groups=new Map(), LIMIT=240;
  const valid=C.mediaUrl, inStory=()=>!!C.route(location.pathname||new URL(location.href).pathname);
  const freshFor=120000;let lastIndexed=0;
  const activeParses=2;let reading=0,lastScan=0;
  const bounded=globalThis.ISSSecurity;
  const list=x=>Array.isArray(x)?x.slice(0,32):[];
  const urls=x=>list(x).map(v=>({url:v?.url||v?.src,width:Number(v?.width||v?.config_width)||0,height:Number(v?.height||v?.config_height)||0})).filter(v=>valid(v.url)).sort((a,b)=>b.width*b.height-a.width*a.height).map(v=>v.url);
  function remember(map,key,value){map.delete(key);map.set(key,value);if(map.size>LIMIT)map.delete(map.keys().next().value);}
  function groupKey(raw){return /^(?:highlight:)?(\d{1,30})$/.exec(String(raw??''))?.[1]||'';}
  function index(root){
    if(Date.now()-lastIndexed>freshFor){cache.clear();groups.clear();}lastIndexed=Date.now();
    const stack=[{obj:root,owner:'',group:''}], seen=new WeakSet();let n=0;
    while(stack.length&&++n<=100000){
      const {obj,owner,group}=stack.pop();if(!obj||typeof obj!=='object'||seen.has(obj))continue;seen.add(obj);
      if(Array.isArray(obj)){for(const v of obj.slice(0,2000)){if(stack.length>=20000)break;stack.push({obj:v,owner,group});}continue;}
      const local=C.username(obj.user?.username)||C.username(obj.owner?.username)||C.username(obj.author?.username)||'';
      const id=C.numeric(String(obj.pk??obj.id??'').split('_')[0]);
      const reel=Array.isArray(obj.items)||Array.isArray(obj.media?.items);
      const gid=reel?(groupKey(obj.id??obj.pk)||group):group;
      if(reel&&gid&&local)remember(groups,gid,local);
      const images=[...urls(obj.image_versions2?.candidates),...urls(obj.display_resources),...urls(obj.image_versions?.candidates),obj.display_url,obj.thumbnail_src,obj.image_url,obj.thumbnail_url].filter(valid);
      const videos=[...urls(obj.video_versions),...urls(obj.video_resources),obj.video_url,obj.playback_url,obj.videoUrl,obj.playbackUrl].filter(valid);
      const explicitImage=String(obj.media_type)==='1'||obj.is_video===false||obj.__typename==='GraphImage';
      const explicitVideo=String(obj.media_type)==='2'||obj.is_video===true||obj.__typename==='GraphVideo';
      const isVideo=explicitVideo||(!explicitImage&&videos.length>0);
      if(id&&(images.length||videos.length)){
        const old=cache.get(id);const still=explicitImage&&!explicitVideo&&images.length>0;
        const type=still||(!explicitVideo&&old?.confirmedStill===true)?'image':isVideo||old?.type==='video'?'video':'image';
        const confirmedStill=type==='image'&&(still||old?.confirmedStill===true);
        const entry={id,type,confirmedStill,username:local||owner||old?.username||'',group:gid||old?.group||'',images:[...new Set([...images,...(old?.images||[])])].slice(0,6),videos:[...new Set([...videos,...(old?.videos||[])])].slice(0,6)};
        entry.url=type==='video'?entry.videos[0]:entry.images[0];remember(cache,id,entry);
      }
      for(const [k,v] of Object.entries(obj))if(v&&typeof v==='object'){
        // Inherit owner only inside an actual reel's media items, not arbitrary nested users.
        const inherit=(reel&&(k==='items'||k==='media'))||Array.isArray(obj.items)===false&&!!group;
        const keyed=/^highlight:(\d{1,30})$/.exec(k)?.[1]||'';
        if(stack.length>=20000)break;stack.push({obj:v,owner:inherit?(local||owner):'',group:keyed||(inherit?gid:'')});
      }
    }
  }
  function parse(text,prefetch=false){if(typeof text!=='string'||text.length>8_000_000||!/video_versions|video_url|image_versions|display_url|video_resources|playback_url|videoUrl|playbackUrl|thumbnail_src|image_url|display_resources/.test(text))return;try{accept(JSON.parse(text.replace(/^for\s*\(\s*;;\s*\);\s*/,'')),prefetch);}catch{for(const l of text.split('\n').slice(0,500))try{accept(JSON.parse(l),prefetch);}catch{}}}
  function accept(root,prefetch){
    if(!prefetch){index(root);return;}
    // Outside Stories, retain only recognisable reel/story containers for imminent navigation.
    const stack=[root],seen=new WeakSet();let n=0,containers=0;
    while(stack.length&&++n<=20000&&containers<16){const o=stack.pop();if(!o||typeof o!=='object'||seen.has(o))continue;seen.add(o);
      if(Array.isArray(o)){for(const x of o.slice(0,500))if(stack.length<5000)stack.push(x);continue;}
      for(const [k,v] of Object.entries(o)){if(!v||typeof v!=='object')continue;
        if(/^(?:reels_media|reels|reel_media|stories|story_items|highlight_reels|highlights|highlight:[0-9]+)$/i.test(k)){index(v);containers++;if(containers>=16)break;continue;}
        if(stack.length<5000)stack.push(v);
      }
    }
  }
  function relevant(raw){try{const u=new URL(raw,location.href);return u.origin===location.origin&&(/graphql|\/api\/v1\/(?:feed\/reels|stories|highlights)/.test(u.pathname)||(inStory()&&/\/api\/v1\/media/.test(u.pathname)));}catch{return false;}}
  const orig=window.fetch;window.fetch=function(...args){const p=orig.apply(this,args);try{if(relevant(args[0]?.url||args[0]))p.then(async r=>{if(reading>=activeParses||!r.ok||Number(r.headers.get('content-length'))>8_000_000||!/json|javascript/i.test(r.headers.get('content-type')||''))return;reading++;try{const blob=await bounded.readBounded(r.clone(),8_000_000);parse(await blob.text(),!inStory());}catch{}finally{reading--;}}).catch(()=>{});}catch{}return p;};
  const open=XMLHttpRequest.prototype.open,send=XMLHttpRequest.prototype.send,tracked=new WeakMap();
  XMLHttpRequest.prototype.open=function(method,url,...rest){tracked.set(this,relevant(url));return open.call(this,method,url,...rest);};
  XMLHttpRequest.prototype.send=function(...args){if(tracked.get(this))this.addEventListener('load',()=>{try{if(this.status>=200&&this.status<300&&Number(this.getResponseHeader('content-length'))<=8_000_000){if(this.responseType==='json')accept(this.response,!inStory());else if(!this.responseType||this.responseType==='text')parse(this.responseText,!inStory());}}catch{}},{once:true});return send.apply(this,args);};
  const scanned=new WeakSet();
  function scan(){if(Date.now()-lastScan<500)return;lastScan=Date.now();let size=0;for(const s of document.querySelectorAll('script[type="application/json"]'))if(!scanned.has(s)){scanned.add(s);const value=s.textContent;if(value.length>8_000_000)continue;size+=value.length;if(size>16_000_000)break;parse(value);}}
  function find({id,username,groupId,type,urls:raw=[],posters=[],allowStill=false}){
    if(Date.now()-lastIndexed>freshFor){cache.clear();groups.clear();}
    const owner=C.username(username), gid=C.numeric(groupId);const exact=cache.get(C.numeric(id));
    const scope=e=>(!owner||!e.username||owner.toLowerCase()===e.username.toLowerCase())&&(!gid||!e.group||e.group===gid);
    const eligible=e=>scope(e)&&(!type||e.type===type);
    const observed=[...(Array.isArray(raw)?raw.slice(0,16):[]),...(Array.isArray(posters)?posters.slice(0,16):[])].filter(valid);
    // A group ID is not a media ID; only exact story IDs or observed sources select entries.
    let entry=exact&&eligible(exact)?exact:null;
    const exactStill=allowStill===true&&type==='video'&&exact&&scope(exact)&&exact.confirmedStill;
    if(exactStill)entry=exact;
    if(!entry&&observed.length){const matches=[...cache.values()].filter(e=>eligible(e)&&observed.some(a=>[...e.images,...e.videos].some(b=>C.sameMedia(a,b))));if(matches.length===1)entry=matches[0];else if(gid){const inGroup=matches.filter(e=>e.group===gid);if(inGroup.length===1)entry=inGroup[0];}}
    // A musical photo can be rendered by a video element. Only accept an explicitly
    // identified still image, never a generic video thumbnail or an ambiguous match.
    let matchedPoster='';
    if(!entry&&allowStill===true&&type==='video'){
      if(exact&&scope(exact)&&exact.confirmedStill)entry=exact;
      else if(!C.numeric(id)&&observed.length){
        const matches=[...cache.values()].filter(e=>scope(e)&&e.images.some(b=>observed.some(a=>C.sameMedia(a,b))));
        if(matches.length===1&&matches[0].confirmedStill){entry=matches[0];matchedPoster=entry.images.find(b=>observed.some(a=>C.sameMedia(a,b)))||'';}
      }
    }
    const photoMatches=observed.length?[...cache.values()].filter(e=>scope(e)&&e.images.some(b=>observed.some(a=>C.sameMedia(a,b)))):[];
    const photoEntry=exact&&scope(exact)?exact:!C.numeric(id)&&photoMatches.length===1?photoMatches[0]:null;
    const photo=photoEntry?.images[0]?{id:photoEntry.id,url:photoEntry.images[0],username:photoEntry.username}:null;
    return {photo,entry:entry?.url?{id:entry.id,url:entry.url,type:entry.type,username:entry.username,confirmedStill:entry.confirmedStill===true,matchedPoster}:null,groupOwner:groups.get(gid)||''};
  }
  if(typeof setInterval==='function'){let was=inStory();setInterval(()=>{const now=inStory();if(was&&!now||Date.now()-lastIndexed>freshFor){cache.clear();groups.clear();}was=now;},1000);}
  document.addEventListener('iss-media-request',e=>{try{if(typeof e.detail!=='string'||e.detail.length>200000)return;const q=JSON.parse(e.detail);if(typeof q.nonce!=='string'||q.nonce.length>64)return;scan();const result=find(q);document.dispatchEvent(new CustomEvent('iss-media-response',{detail:JSON.stringify({nonce:q.nonce,...result})}));}catch{}});
})();
