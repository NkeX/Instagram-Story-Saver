'use strict';
const S=globalThis.ISSSecurity,jobs=new Map(),lastStart=new Map();let total=0;
function remove(key){const j=jobs.get(key);if(!j)return;if(j.url)URL.revokeObjectURL(j.url);clearTimeout(j.timer);total-=j.reserved;jobs.delete(key);}
function begin(m,reserved){
  if(!Number.isInteger(m.tabId)||m.tabId<0||typeof m.key!=='string'||m.key.length>100||!m.key.startsWith(m.tabId+':')||!(m.action==='download-post-photo'?S.postMeta(m):S.owner(m.username)&&S.id(m.id)))throw Error('err_session');
  if(jobs.has(m.key)||jobs.size>=2||total+reserved>S.MAX_TOTAL||[...jobs.values()].some(j=>j.tabId===m.tabId))throw Error('err_busy');
  const now=Date.now();for(const [tab,t] of lastStart)if(now-t>60000)lastStart.delete(tab);
  if(now-(lastStart.get(m.tabId)||0)<1000||lastStart.size>=128&&!lastStart.has(m.tabId))throw Error('err_rate');
  lastStart.set(m.tabId,now);const j={tabId:m.tabId,username:m.username,id:m.id,postCode:m.postCode,index:m.index,mime:m.mime,chunks:[],size:0,reserved,busy:false,timer:setTimeout(()=>remove(m.key),300000)};jobs.set(m.key,j);total+=reserved;return j;
}
async function finish(key,j,blob){
  if(jobs.get(key)!==j||j.url)throw Error('err_session_expired');
  const mime=S.validateBytes(new Uint8Array(await blob.slice(0,256).arrayBuffer()),blob.type,blob.type.split('/')[0]);
  if(jobs.get(key)!==j)throw Error('err_session_expired');
  j.url=URL.createObjectURL(blob.slice(0,blob.size,mime));j.chunks=[];total-=j.reserved-blob.size;j.reserved=blob.size;
  clearTimeout(j.timer);j.timer=setTimeout(()=>remove(key),300000);
  return {ok:true,url:j.url,filename:S.filename(j,mime)};
}
async function dispatch(m){
  const k=m.key;let j=jobs.get(k);
  if(m.action==='download-story'||m.action==='download-post-photo'){
    if(!S.mediaUrl(m.url)||!S.type(m.type)||m.action==='download-post-photo'&&(m.type!=='image'||!S.postMeta(m)))throw Error('err_invalid_media');
    j=begin(m,m.type==='image'?S.MAX_IMAGE:S.MAX_FILE);j.busy=true;
    try{return await finish(k,j,await S.fetchMedia(m.url,m.type));}catch(e){remove(k);throw e;}
  }
  if(m.action==='record-start'){
    if(!['video/mp4','video/webm','image/png'].includes(m.mime))throw Error('err_invalid_format');begin(m,m.mime==='image/png'?S.MAX_IMAGE:S.MAX_FILE);
  }else if(m.action==='record-cancel'){remove(k);}
  else if(m.action==='record-release'){for(const [key,job] of jobs)if(job.url&&job.url===m.url)remove(key);}
  else if(m.action==='tab-closed'){for(const [key,job] of jobs)if(job.tabId===m.tabId&&!job.url&&!job.busy)remove(key);lastStart.delete(m.tabId);}
  else{
    if(!j||j.url||j.busy||j.tabId!==m.tabId)throw Error('err_save_session_expired');
    if(m.action==='record-chunk'){
      if(typeof m.base64!=='string'||m.base64.length>699052||m.base64.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(m.base64))throw Error('err_chunk');
      const bytes=Uint8Array.from(atob(m.base64),c=>c.charCodeAt(0));if(!bytes.length||j.size+bytes.length>j.reserved||j.chunks.length>=1024){remove(k);throw Error('err_record_budget');}j.size+=bytes.length;j.chunks.push(bytes);
    }else if(m.action==='record-finish'){
      if(!j.size)throw Error('err_no_record_data');j.busy=true;
      try{return await finish(k,j,new Blob(j.chunks,{type:j.mime}));}catch(e){remove(k);throw e;}
    }else throw Error('err_unknown_action');
  }
  return {ok:true};
}
chrome.runtime.onMessage.addListener((m,s,respond)=>{
  if(m?.target!=='iss-offscreen'||s.id!==chrome.runtime.id||s.tab||(s.url!==undefined&&s.url!==chrome.runtime.getURL('background.js'))||(s.origin!==undefined&&s.origin!==chrome.runtime.getURL('').slice(0,-1))||s.documentId!==undefined)return false;
  dispatch(m).then(respond,e=>respond({ok:false,error:S.errorCode(e,'err_security')}));return true;
});
