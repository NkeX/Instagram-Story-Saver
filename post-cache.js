(() => {
  'use strict';
  const P=globalThis.ISSPost,S=globalThis.ISSSecurity, cache=new Map(), scanned=new WeakSet();
  let reading=0,lastScan=0,bytes=0;
  function clear(){cache.clear();bytes=0;}
  function drop(key){const old=cache.get(key);if(old){bytes-=old.bytes;cache.delete(key);}}
  function index(root){const stack=[root],seen=new WeakSet();let n=0;
    while(stack.length&&++n<=60000){const obj=stack.pop();if(!obj||typeof obj!=='object'||seen.has(obj))continue;seen.add(obj);
      if(!Array.isArray(obj)){const entry=P.extract(obj);if(entry){drop(entry.code);const size=JSON.stringify(entry).length*2;cache.set(entry.code,{entry,bytes:size});bytes+=size;while(cache.size>24||bytes>4*1024*1024)drop(cache.keys().next().value);}}
      for(const v of (Array.isArray(obj)?obj.slice(0,1500):Object.values(obj)))if(v&&typeof v==='object'&&stack.length<12000)stack.push(v);
    }
  }
  function parse(text){if(typeof text!=='string'||text.length>6_000_000||!/carousel_media|edge_sidecar_to_children/.test(text))return;try{index(JSON.parse(text.replace(/^for\s*\(\s*;;\s*\);\s*/,'')));}catch{for(const line of text.split('\n').slice(0,200))try{index(JSON.parse(line));}catch{}}}
  function relevant(raw){try{const u=new URL(raw,location.href);return u.origin===location.origin&&/\/graphql(?:\/|$)|\/api\/v1\/(?:media|feed\/user|users)\//.test(u.pathname);}catch{return false;}}
  const orig=window.fetch;window.fetch=function(...args){const p=orig.apply(this,args);try{if(P.context(location.pathname)&&relevant(args[0]?.url||args[0]))p.then(async r=>{if(!P.context(location.pathname)||reading>=1||!r.ok||Number(r.headers.get('content-length'))>6_000_000||!/json|javascript/i.test(r.headers.get('content-type')||''))return;reading++;try{const blob=await S.readBounded(r.clone(),6_000_000);if(P.context(location.pathname))parse(await blob.text());}catch{}finally{reading--;}}).catch(()=>{});}catch{}return p;};
  const open=XMLHttpRequest.prototype.open,send=XMLHttpRequest.prototype.send,tracked=new WeakMap();
  XMLHttpRequest.prototype.open=function(method,url,...rest){tracked.set(this,P.context(location.pathname)&&relevant(url));return open.call(this,method,url,...rest);};
  XMLHttpRequest.prototype.send=function(...args){if(tracked.get(this))this.addEventListener('load',()=>{try{if(!P.context(location.pathname)||this.status<200||this.status>=300||Number(this.getResponseHeader('content-length'))>6_000_000)return;if(this.responseType==='json')index(this.response);else if(!this.responseType||this.responseType==='text')parse(this.responseText);}catch{}},{once:true});return send.apply(this,args);};
  function scan(){if(Date.now()-lastScan<1500)return;lastScan=Date.now();let size=0;for(const s of document.querySelectorAll('script[type="application/json"]'))if(!scanned.has(s)){const value=s.textContent;if(value.length>6_000_000){scanned.add(s);continue;}if(size+value.length>12_000_000)break;scanned.add(s);size+=value.length;parse(value);}}
  setInterval(()=>{if(!P.context(location.pathname))clear();},1000);
  document.addEventListener('iss-post-request',e=>{try{if(typeof e.detail!=='string'||e.detail.length>256)return;const q=JSON.parse(e.detail),post=P.route(location.pathname);if(!post||q.code!==post.code||!S.uuid(q.nonce))return;scan();const data=cache.get(post.code)?.entry||null;document.dispatchEvent(new CustomEvent('iss-post-response',{detail:JSON.stringify({nonce:q.nonce,data})}));}catch{}});
})();
