'use strict';
if(typeof importScripts==='function')importScripts('security.js','story-core.js','post-core.js');
const S=typeof module!=='undefined'?require('./security.js'):globalThis.ISSSecurity;
const C=typeof module!=='undefined'?require('./story-core.js'):globalThis.ISSCore;
const P=typeof module!=='undefined'?require('./post-core.js'):globalThis.ISSPost;
const isMediaUrl=raw=>!!S.mediaUrl(raw);
// Compatibility helper for filename unit tests. Production filenames use detected MIME.
function buildFilename(meta,now=new Date()){
  const ext=/\.([a-z0-9]+)$/i.exec(new URL(meta.url).pathname)?.[1].toLowerCase();
  const mime=Object.keys(S.formats).find(m=>S.formats[m]===ext&&m.startsWith(meta.type+'/'))||(meta.type==='video'?'video/mp4':meta.type==='image'?'image/jpeg':'');
  return S.filename(meta,mime,now);
}
function recordingFilename(meta,now=new Date()){
  if(!['video/mp4','video/webm'].includes(meta.mime))throw Error('err_record_format_unknown');return S.filename(meta,meta.mime,now);
}
function validSender(sender,extensionId){
  try{const u=new URL(sender.url);return (!extensionId||sender.id===extensionId)&&u.origin==='https://www.instagram.com'&&!!(C.route(u.pathname)||P.route(u.pathname))&&sender.frameId===0&&Number.isInteger(sender.tab?.id)&&sender.tab.id>=0&&(!extensionId||typeof sender.documentId==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(sender.documentId));}catch{return false;}
}
let creating;
async function ensureOffscreen(){
  const url=chrome.runtime.getURL('offscreen.html');
  if((await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[url]})).length)return;
  if(!creating)creating=chrome.offscreen.createDocument({url:'offscreen.html',reasons:['BLOBS'],justification:'Validate and save local media blobs.'}).finally(()=>{creating=null;});
  await creating;
}
const allowed=new Set(['download-story','download-post-photo','record-start','record-chunk','record-finish','record-cancel']);
function validateMessage(m,sender){
  if(!m||typeof m!=='object'||m.target!==undefined||!allowed.has(m.action))throw Error('err_action');
  const pathname=new URL(sender.url).pathname, post=P.route(pathname);
  if(m.action==='download-post-photo'){
    if(!post||!S.postMeta(m)||m.postCode!==post.code||post.username&&post.username.toLowerCase()!==m.username.toLowerCase()||m.type!=='image'||!P.imageUrl(m.url))throw Error('err_media_url');
    return;
  }
  if(!C.route(pathname))throw Error('err_action');
  const start=m.action==='record-start'||m.action==='download-story';
  if(start){
    if(!S.owner(m.username)||!S.id(m.id))throw Error('err_story_data');
    const route=C.route(new URL(sender.url).pathname);
    if(route.username&&route.username.toLowerCase()!==m.username.toLowerCase())throw Error('err_profile_mismatch');
  }
  if(m.action==='download-story'&&(!S.type(m.type)||!isMediaUrl(m.url)))throw Error('err_media_url');
  if(m.action!=='download-story'&&!S.uuid(m.token))throw Error('err_record_session');
  if(m.action==='record-start'&&!['video/mp4','video/webm'].includes(m.mime))throw Error('err_record_format');
  if(m.action==='record-chunk'&&(typeof m.base64!=='string'||m.base64.length===0||m.base64.length>699052||m.base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(m.base64)))throw Error('err_record_chunk');
}
async function handle(m,sender){
  validateMessage(m,sender);const direct=['download-story','download-post-photo'].includes(m.action);const key=sender.tab.id+':'+sender.documentId+':'+(direct?crypto.randomUUID():m.token);
  if(m.action==='record-start'||direct)await ensureOffscreen();
  const payload={target:'iss-offscreen',action:m.action,key,tabId:sender.tab.id};
  if(m.action==='record-start')Object.assign(payload,{mime:m.mime,username:m.username,id:m.id});
  if(m.action==='download-story')Object.assign(payload,{url:m.url,type:m.type,username:m.username,id:m.id});
  if(m.action==='download-post-photo')Object.assign(payload,{url:m.url,type:'image',username:m.username,postCode:m.postCode,index:m.index});
  if(m.action==='record-chunk')payload.base64=m.base64;
  const result=await chrome.runtime.sendMessage(payload);
  if(!result?.ok)throw Error(result?.error||'err_save_file');
  if(!['record-finish','download-story','download-post-photo'].includes(m.action))return {ok:true};
  try{
    const prefix='blob:'+chrome.runtime.getURL('');
    if(typeof result.url!=='string'||!result.url.startsWith(prefix)||!S.uuid(result.url.slice(prefix.length))||!S.safeFilename(result.filename))throw Error('err_local_file');
    const downloadId=await chrome.downloads.download({url:result.url,filename:result.filename,saveAs:false,conflictAction:'uniquify'});
    if(m.action==='download-post-photo'){
      // A carousel is sequential: confirm this item completed and release its Blob before the next.
      const deadline=Date.now()+60000;
      while(Date.now()<deadline){
        const [item]=await chrome.downloads.search({id:downloadId});
        if(!item||item.state==='interrupted')throw Error('err_save_file');
        if(item.state==='complete'){
          await chrome.runtime.sendMessage({target:'iss-offscreen',action:'record-release',url:result.url});
          return {ok:true,downloadId};
        }
        await new Promise(resolve=>setTimeout(resolve,250));
      }
      await chrome.downloads.cancel(downloadId).catch(()=>{});throw Error('err_save_file');
    }
    // Very small downloads may finish before onChanged observes them.
    const [item]=await chrome.downloads.search({id:downloadId}).catch(()=>[]);
    if(['complete','interrupted'].includes(item?.state))await chrome.runtime.sendMessage({target:'iss-offscreen',action:'record-release',url:result.url}).catch(()=>{});
    return {ok:true,downloadId};
  }catch(e){await chrome.runtime.sendMessage({target:'iss-offscreen',action:'record-cancel',key}).catch(()=>{});throw e;}
}
if(typeof chrome!=='undefined'&&chrome.runtime?.onMessage){
  chrome.runtime.onMessage.addListener((m,s,respond)=>{
    if(!validSender(s,chrome.runtime.id)||!allowed.has(m?.action)||m.target!==undefined)return false;
    handle(m,s).then(respond,()=>respond({ok:false,error:'err_safe_save'}));return true;
  });
  chrome.downloads.onChanged.addListener(async delta=>{
    if(!['complete','interrupted'].includes(delta.state?.current))return;
    try{const [item]=await chrome.downloads.search({id:delta.id});if(item?.url?.startsWith('blob:'+chrome.runtime.getURL('')))await chrome.runtime.sendMessage({target:'iss-offscreen',action:'record-release',url:item.url});}catch{}
  });
  chrome.tabs.onRemoved.addListener(tabId=>{chrome.runtime.sendMessage({target:'iss-offscreen',action:'tab-closed',tabId}).catch(()=>{});});
}
if(typeof module!=='undefined')module.exports={isMediaUrl,buildFilename,validSender,recordingFilename,validateMessage};
