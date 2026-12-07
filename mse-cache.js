(() => {
  'use strict';
  // Passive, bounded cache of buffers already appended by the page. No network requests.
  if(typeof MediaSource==='undefined'||typeof SourceBuffer==='undefined')return;
  const sources=new WeakMap(), buffers=new WeakMap(), byURL=new Map(), ignored=new WeakSet();
  const MAX=64*1024*1024, MAX_APPEND=24*1024*1024;let total=0;
  const origURL=URL.createObjectURL, origRevoke=URL.revokeObjectURL;
  const origAdd=MediaSource.prototype.addSourceBuffer, origAppend=SourceBuffer.prototype.appendBuffer;
  const origRemove=MediaSource.prototype.removeSourceBuffer, origChange=SourceBuffer.prototype.changeType;
  function clear(entry){if(entry.invalid)return;entry.invalid=true;total-=entry.size;entry.size=0;for(const b of entry.buffers)b.ops=[];for(const u of entry.urls)byURL.delete(u);}
  function entryFor(ms){let e=sources.get(ms);if(!e){e={ms,buffers:[],urls:new Set(),size:0,invalid:false};sources.set(ms,e);}return e;}
  function trim(){for(const e of new Set(byURL.values())){if(total<=MAX&&byURL.size<=12)break;clear(e);}}
  URL.createObjectURL=function(obj){const url=origURL.call(this,obj);if(obj instanceof MediaSource&&!ignored.has(obj)){const e=entryFor(obj);if(!e.invalid){e.urls.add(url);byURL.set(url,e);trim();}}return url;};
  // Keep the mapping until eviction even if the original object URL is revoked after attachment.
  MediaSource.prototype.addSourceBuffer=function(type){const sb=origAdd.call(this,type);if(!ignored.has(this)){const e=entryFor(this),b={entry:e,type,ops:[],sb};e.buffers.push(b);buffers.set(sb,b);}return sb;};
  MediaSource.prototype.removeSourceBuffer=function(sb){const result=origRemove.call(this,sb);const b=buffers.get(sb);if(b)clear(b.entry);return result;};
  if(origChange)SourceBuffer.prototype.changeType=function(type){const result=origChange.call(this,type);const b=buffers.get(this);if(b)clear(b.entry);return result;};
  SourceBuffer.prototype.appendBuffer=function(data){
    const b=buffers.get(this);let op=null;
    if(b&&!b.entry.invalid){try{
      const view=ArrayBuffer.isView(data)?new Uint8Array(data.buffer,data.byteOffset,data.byteLength):new Uint8Array(data);
      if(!view.byteLength||b.ops.length>=2048||view.byteLength>MAX_APPEND||!b.entry.urls.size||!/^\/stories\//.test(location.pathname)){clear(b.entry);}else{
        op={bytes:view.slice(),offset:this.timestampOffset,start:this.appendWindowStart,end:this.appendWindowEnd,mode:this.mode};
      }
    }catch{clear(b.entry);}}
    const result=origAppend.call(this,data);
    if(op&&!b.entry.invalid){b.ops.push(op);b.entry.size+=op.bytes.byteLength;total+=op.bytes.byteLength;trim();}
    return result;
  };
  function covers(ranges,duration){try{let end=0;for(let i=0;i<ranges.length;i++){if(ranges.start(i)>end+.12)return false;end=Math.max(end,ranges.end(i));}return end>=duration-.12;}catch{return false;}}
  const mirrors=new Map();
  function release(url){if(!mirrors.has(url))return;clearTimeout(mirrors.get(url));mirrors.delete(url);origRevoke.call(URL,url);}
  function replay(source,duration){
    if(mirrors.size>=1||!/^\/stories\//.test(location.pathname))return '';
    const entry=byURL.get(source);if(!entry||entry.invalid||!entry.buffers.length||!Number.isFinite(duration)||duration<=0||duration>180)return '';
    // Only mirror complete buffered media, including all audio/video source buffers.
    if(entry.buffers.some(b=>!b.ops.length||b.sb.updating||!covers(b.sb.buffered,duration)))return '';
    const records=entry.buffers.map(b=>({type:b.type,ops:b.ops.slice()}));
    const ms=new MediaSource();ignored.add(ms);const url=origURL.call(URL,ms);
    mirrors.set(url,setTimeout(()=>release(url),240000));
    ms.addEventListener('sourceopen',async()=>{
      try{
        const work=records.map(r=>({sb:origAdd.call(ms,r.type),ops:r.ops}));
        await Promise.all(work.map(async({sb,ops})=>{
          for(const op of ops){
            if(sb.mode!==op.mode)sb.mode=op.mode;
            if(sb.timestampOffset!==op.offset)sb.timestampOffset=op.offset;
            sb.appendWindowEnd=Infinity;sb.appendWindowStart=0;sb.appendWindowEnd=op.end;sb.appendWindowStart=op.start;
            await new Promise((resolve,reject)=>{
              const done=()=>{cleanup();resolve();}, fail=()=>{cleanup();reject(Error('MSE append failed'));};
              const cleanup=()=>{sb.removeEventListener('updateend',done);sb.removeEventListener('error',fail);sb.removeEventListener('abort',fail);};
              sb.addEventListener('updateend',done,{once:true});sb.addEventListener('error',fail,{once:true});sb.addEventListener('abort',fail,{once:true});
              try{origAppend.call(sb,op.bytes);}catch(e){cleanup();reject(e);}
            });
          }
        }));
        if(ms.readyState==='open'){if(work.some(({sb})=>!covers(sb.buffered,duration)))throw Error('Incomplete mirror');ms.duration=duration;ms.endOfStream();}
      }catch{try{if(ms.readyState==='open')ms.endOfStream('decode');}catch{}}
    },{once:true});
    return url;
  }
  setInterval(()=>{if(!/^\/stories\//.test(location.pathname)){for(const entry of new Set(byURL.values()))clear(entry);for(const url of mirrors.keys())release(url);}},1000);
  document.addEventListener('iss-mse-request',e=>{try{if(typeof e.detail!=='string'||e.detail.length>1024)return;const q=JSON.parse(e.detail);if(!globalThis.ISSSecurity.uuid(q.nonce)||typeof q.src!=='string'||q.src.length>256||!q.src.startsWith('blob:'+location.origin+'/'))return;const url=replay(q.src,q.duration);document.dispatchEvent(new CustomEvent('iss-mse-response',{detail:JSON.stringify({nonce:q.nonce,url})}));}catch{}});
  document.addEventListener('iss-mse-release',e=>{try{if(typeof e.detail==='string'&&e.detail.length<1024)release(JSON.parse(e.detail).url);}catch{}});
})();
