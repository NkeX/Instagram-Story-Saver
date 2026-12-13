(function(root){
  'use strict';
  const MiB=1024*1024, MAX_FILE=120*MiB, MAX_IMAGE=32*MiB, MAX_TOTAL=160*MiB;
  const formats=Object.freeze({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/gif':'gif','video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov'});
  function mediaUrl(raw){
    if(typeof raw!=='string'||raw.length>8192||/[\x00-\x20\x7f\\]/.test(raw))return '';
    try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&/^(?:[a-z0-9-]+\.)*(?:cdninstagram\.com|fbcdn\.net)$/i.test(u.hostname)&&/\.(?:jpe?g|png|webp|avif|gif|mp4|webm|mov)$/i.test(u.pathname)&&!Array.from(u.searchParams.keys()).some(k=>/^(?:bytestart|byteend|range)$/i.test(k))?u.href:'';}catch{return '';}
  }
  const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
  const owner=x=>typeof x==='string'&&/^[a-z0-9_.]{1,30}$/i.test(x)&&!/^[.]+$/.test(x)&&!/^highlights$/i.test(x);
  const id=x=>typeof x==='string'&&/^\d{1,30}$/.test(x);
  const type=x=>x==='image'||x==='video';
  const postCode=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(x);
  const postIndex=x=>Number.isInteger(x)&&x>=0&&x<=20;
  function postMeta(meta){return owner(meta?.username)&&postCode(meta?.postCode)&&postIndex(meta?.index);}
  function filename(meta,mime,now=new Date()){
    if(meta?.postCode!==undefined){
      if(!postMeta(meta)||!Object.hasOwn(formats,mime)||!mime.startsWith('image/'))throw Error('err_file_data');
      const user=meta.username.replace(/^\.+|\.+$/g,'');
      return `Instagram Posts/${user}_${meta.postCode}_${String(meta.index).padStart(2,'0')}.${formats[mime]}`;
    }
    if(!owner(meta?.username)||!id(meta?.id)||!Object.hasOwn(formats,mime))throw Error('err_file_data');
    const user=meta.username.replace(/^\.+|\.+$/g,'');
    return `Instagram Stories/${user}_${now.toISOString().replace('T','_').replace(/:/g,'-').slice(0,19)}_${meta.id}.${formats[mime]}`;
  }
  const safeFilename=x=>typeof x==='string'&&(/^Instagram Stories\/[a-z0-9_][a-z0-9_.]{0,29}_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_\d{1,30}\.(?:jpg|png|webp|avif|gif|mp4|webm|mov)$/i.test(x)||/^Instagram Posts\/[a-z0-9_][a-z0-9_.]{0,29}_[A-Za-z0-9_-]{1,32}_(?:0[0-9]|1[0-9]|20)\.(?:jpg|png|webp|avif|gif)$/i.test(x));
  function sniff(b){
    const at=(p,s)=>b.length>=p+s.length&&Array.from(s).every((c,i)=>b[p+i]===c.charCodeAt(0));
    const bytes=(...a)=>b.length>=a.length&&a.every((v,i)=>b[i]===v);
    if(bytes(255,216,255))return 'image/jpeg';
    if(bytes(137,80,78,71,13,10,26,10))return 'image/png';
    if(at(0,'RIFF')&&at(8,'WEBP'))return 'image/webp';
    if(at(0,'GIF87a')||at(0,'GIF89a'))return 'image/gif';
    if(bytes(0x1a,0x45,0xdf,0xa3))return 'video/webm';
    if(at(4,'ftyp')&&b.length>=16){
      const n=new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0);if(n<16)return '';
      const brands=[];for(let p=8;p+4<=Math.min(n,b.length);p+=4)if(p!==12)brands.push(String.fromCharCode(...b.subarray(p,p+4)));
      if(brands.some(x=>x==='avif'||x==='avis'))return 'image/avif';
      if(brands.some(x=>x==='qt  '))return 'video/quicktime';
      if(brands.some(x=>/^(?:iso[2-9m]|mp4[12]|avc1|dash|M4V |MSNV|hvc1|hev1|cmfc|cmfs)$/.test(x)))return 'video/mp4';
    }
    return '';
  }
  function validateBytes(head,declared,kind){
    const mime=sniff(head);const advertised=String(declared||'').split(';')[0].trim().toLowerCase();
    if(!type(kind)||!mime.startsWith(kind+'/')||!Object.hasOwn(formats,mime)||!(advertised===mime||advertised==='application/octet-stream'||advertised===''))throw Error('err_file_format');
    return mime;
  }
  async function readBounded(response,limit){
    const length=response.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))throw Error('err_file_limit');
    if(!response.body)throw Error('err_empty_response');
    const reader=response.body.getReader(), chunks=[];let size=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;if(!value?.byteLength)continue;size+=value.byteLength;if(size>limit||chunks.length>=32768)throw Error('err_file_limit');chunks.push(value);}if(!size)throw Error('err_empty_file');return new Blob(chunks);}
    catch(e){reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
  }
  async function fetchMedia(url,kind,fetcher=fetch){
    if(!mediaUrl(url)||!type(kind))throw Error('err_media_url');
    const r=await fetcher(url,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(25000)});
    if(r.status!==200||r.redirected||r.headers.get('content-range')||!mediaUrl(r.url)||new URL(r.url).href!==new URL(url).href)throw Error('err_partial_response');
    const declared=r.headers.get('content-type');if(declared&&!declared.toLowerCase().startsWith(kind+'/')&&!/^application\/octet-stream(?:;|$)/i.test(declared))throw Error('err_response_type');
    const blob=await readBounded(r,kind==='image'?MAX_IMAGE:MAX_FILE);
    const mime=validateBytes(new Uint8Array(await blob.slice(0,256).arrayBuffer()),declared,kind);
    return blob.slice(0,blob.size,mime);
  }
  const errorCode=(e,fallback)=>typeof e?.message==='string'&&/^err_[a-z0-9_]{1,60}$/.test(e.message)?e.message:fallback;
  const api={errorCode,MiB,MAX_FILE,MAX_IMAGE,MAX_TOTAL,formats,mediaUrl,uuid,owner,id,type,postCode,postIndex,postMeta,filename,safeFilename,sniff,validateBytes,readBounded,fetchMedia};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ISSSecurity=Object.freeze(api);
})(globalThis);
