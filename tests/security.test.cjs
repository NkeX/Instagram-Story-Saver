const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../security.js');
const B=require('../background.js');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const url='https://scontent.cdninstagram.com/example.jpg';
const mp4=Uint8Array.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
const jpeg=Uint8Array.from([255,216,255,224,1,2,3]);
const ext='a'.repeat(32),doc='11111111-2222-4333-8444-555555555555',token='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const sender={id:ext,url:'https://www.instagram.com/stories/alice/123/',frameId:0,tab:{id:5},documentId:doc};
test('CDN allowlist rejects origin, nonmedia, range including encoded parameter, credentials, ports and fragments',()=>{
  assert.ok(S.mediaUrl(url));assert.ok(S.mediaUrl('https://video.xx.fbcdn.net/movie.mp4?token=abc'));
  for(const u of ['https://www.instagram.com/a.jpg','https://cdninstagram.com.evil.test/a.jpg','https://evilcdninstagram.com/a.jpg','https://cdninstagram.com:444/a.jpg','https://a@cdninstagram.com/a.jpg','https://cdninstagram.com/a.jpg?%62ytestart=1','https://cdninstagram.com/a.jpg#foo','https://cdninstagram.com/a.html','https://cdninstagram.com/a.jpg/evil','http://cdninstagram.com/a.jpg','https://cdninstagram.com/a.mp4?range=1-2','https://cdninstagram.com/a.jpg?'+ 'x'.repeat(9000)])assert.equal(S.mediaUrl(u),'',u.slice(0,100));
});
test('sender verification rejects wrong extension, subframes, other sites, nonstory pages and missing document',()=>{
  assert.equal(B.validSender(sender,ext),true);
  for(const s of [{...sender,id:'evil'},{...sender,frameId:1},{...sender,url:'https://www.instagram.com/alice/'},{...sender,url:'https://evil.test/stories/alice/123/'},{...sender,documentId:undefined}])assert.equal(B.validSender(s,ext),false);
});
test('message validation rejects wrong profile, arbitrary actions and malformed recording payloads',()=>{
  const m={action:'download-story',username:'alice',id:'123',type:'image',url};
  B.validateMessage(m,sender);
  for(const x of [{...m,username:'bob'},{...m,id:'../123'},{...m,target:'iss-offscreen'},{...m,action:'other'},{...m,type:'text'},{...m,url:'https://evil.test/a.jpg'},{action:'record-start',username:'alice',id:'123',token,mime:'text/html'},{action:'record-chunk',token,base64:'!!!!'},{action:'record-chunk',token,base64:'A'.repeat(700000)},{action:'record-finish',token:'fake'}])assert.throws(()=>B.validateMessage(x,sender));
});
test('file signature and MIME must agree; HTML, SVG, executables and unknown ISO BMFF are rejected',()=>{
  assert.equal(S.validateBytes(jpeg,'image/jpeg','image'),'image/jpeg');assert.equal(S.validateBytes(mp4,'video/mp4','video'),'video/mp4');assert.equal(S.validateBytes(mp4,'application/octet-stream','video'),'video/mp4');
  for(const b of [Buffer.from('<html>'),Buffer.from('<svg>'),Buffer.from('MZ'),Buffer.from('0000ftypxxxx0000')])assert.throws(()=>S.validateBytes(b,'image/jpeg','image'));
  assert.throws(()=>S.validateBytes(jpeg,'video/mp4','video'));assert.throws(()=>S.validateBytes(jpeg,'image/png','image'));assert.throws(()=>S.validateBytes(jpeg,'text/html','image'));
});
test('actual format determines filename and unsafe path is rejected',()=>{
  assert.match(S.filename({username:'alice',id:'123'},'image/jpeg'),/\.jpg$/);assert.throws(()=>S.filename({username:'../alice',id:'123'},'image/jpeg'));assert.equal(S.safeFilename('Instagram Stories/../../evil.exe'),false);
});
function response(data,headers={},status=200,address=url,redirected=false){const r=new Response(data,{status,headers});Object.defineProperties(r,{url:{value:address},redirected:{value:redirected}});return r;}
test('fetch uses GET without cookies, referrer, redirect or disk cache; validated bytes preserved',async()=>{
  const blob=await S.fetchMedia(url,'image',async(u,o)=>{assert.equal(u,url);assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.referrerPolicy,'no-referrer');assert.equal(o.cache,'no-store');return response(jpeg,{'content-type':'image/jpeg'});});assert.equal(blob.type,'image/jpeg');assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),jpeg);
});
test('direct download fails closed for redirect, partial, HTML, mismatch and huge Content-Length',async()=>{
  for(const r of [response(jpeg,{},200,'https://evil.test/a.jpg',true),response(jpeg,{},200,'https://cdninstagram.com/other.jpg',true),response(jpeg,{},206),response(jpeg,{'content-range':'bytes 0-5/100'}),response('<html>',{'content-type':'text/html'}),response(mp4,{'content-type':'image/jpeg'}),response(jpeg,{'content-length':String(S.MAX_IMAGE+1)})])await assert.rejects(S.fetchMedia(url,'image',async()=>r));
});
test('bounded reader rejects streaming data beyond budget, even without content-length',async()=>{
  await assert.rejects(S.readBounded(new Response(new Uint8Array(64)),32),/err_file_limit/);assert.equal((await S.readBounded(new Response(new Uint8Array(16)),32)).size,16);
});
function offscreen(){
  let listener;const urls=new Map();let seq=0;const ctx=vm.createContext({ISSSecurity:S,Blob,Uint8Array,atob,Date,setTimeout:()=>0,clearTimeout(){},URL:{createObjectURL:b=>{const u='blob:fixture/'+ ++seq;urls.set(u,b);return u;},revokeObjectURL:u=>urls.delete(u)},chrome:{runtime:{id:ext,getURL:p=>'chrome-extension://'+ext+'/'+p,onMessage:{addListener:l=>listener=l}}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../offscreen.js'),'utf8'),ctx);
  const trusted={id:ext,url:'chrome-extension://'+ext+'/background.js'};
  async function send(m,s=trusted){return await new Promise(resolve=>{if(listener({target:'iss-offscreen',...m},s,resolve)===false)resolve(null);});}
  return {send,urls};
}
test('offscreen ignores content-script and foreign senders; validates recorded bytes before creating download URL',async()=>{
  const {send,urls}=offscreen();const start={action:'record-start',key:'5:fixture',tabId:5,username:'alice',id:'123',mime:'video/mp4'};
  assert.equal(await send(start,sender),null);assert.equal(await send(start,{id:'evil'}),null);assert.equal((await send(start)).ok,true);
  assert.equal((await send({action:'record-chunk',key:start.key,tabId:5,base64:Buffer.from('<html>').toString('base64')})).ok,true);
  assert.equal((await send({action:'record-finish',key:start.key,tabId:5})).ok,false);assert.equal(urls.size,0);
});
test('offscreen accepts valid recording, rejects simultaneous session and releases local URL',async()=>{
  const {send,urls}=offscreen();const start={action:'record-start',key:'5:fixture',tabId:5,username:'alice',id:'123',mime:'video/mp4'};
  assert.equal((await send(start)).ok,true);assert.equal((await send({...start,key:'5:other'})).ok,false);assert.equal((await send({...start,key:'6:other',tabId:6})).ok,false);
  assert.equal((await send({action:'record-chunk',key:start.key,tabId:6,base64:Buffer.from(mp4).toString('base64')})).ok,false);
  assert.equal((await send({action:'record-chunk',key:start.key,tabId:5,base64:Buffer.from(mp4).toString('base64')})).ok,true);
  const result=await send({action:'record-finish',key:start.key,tabId:5});assert.equal(result.ok,true);assert.equal(urls.size,1);assert.match(result.filename,/\.mp4$/);await send({action:'record-release',url:result.url});assert.equal(urls.size,0);
});
test('manifest limits permissions and explicitly disables external code',()=>{
  const m=require('../manifest.json');assert.deepEqual(m.permissions,['downloads','offscreen']);assert.deepEqual(m.host_permissions,['https://*.cdninstagram.com/*','https://*.fbcdn.net/*']);assert.equal(m.externally_connectable,undefined);assert.equal(m.web_accessible_resources,undefined);assert.match(m.content_security_policy.extension_pages,/script-src 'self'/);assert.match(m.content_security_policy.extension_pages,/object-src 'none'/);
});
test('untrusted synthetic click does not trigger media selection or extension calls',async()=>{
  let click,queries=0;const btn={setAttribute(){},addEventListener:(name,f)=>{if(name==='click')click=f;}};const shadow={querySelector:s=>s==='button'?btn:{style:{}}};const root={style:{},attachShadow:()=>shadow,isConnected:true};const ctx=vm.createContext({chrome:{i18n:{getMessage:key=>key}},document:{createElement:()=>root,querySelectorAll:()=>{queries++;return [];},documentElement:{}},location:{pathname:'/stories/alice/123/'},window:{addEventListener(){}},innerWidth:1000,innerHeight:1000,URL,setInterval(){}});
  for(const file of ['security.js','story-core.js','content.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../'+file),'utf8'),ctx);
  const before=queries;await click({isTrusted:false,preventDefault(){},stopPropagation(){}});assert.equal(queries,before);
});
test('explicit PNG frame transfer retains bounded validation and rejects other image formats',async()=>{
  const {send,urls}=offscreen();const start={action:'record-start',key:'5:frame',tabId:5,username:'alice',id:'123',mime:'image/png'};
  B.validateMessage({...start,token},sender);
  assert.throws(()=>B.validateMessage({...start,token,mime:'image/svg+xml'},sender));
  assert.equal((await send(start)).ok,true);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0c0AAAAASUVORK5CYII=','base64');
  assert.equal((await send({action:'record-chunk',key:start.key,tabId:5,base64:png.toString('base64')})).ok,true);
  const result=await send({action:'record-finish',key:start.key,tabId:5});assert.equal(result.ok,true);assert.match(result.filename,/\.png$/);assert.equal(urls.size,1);
});

test('native Chromium document token is accepted without weakening extension or origin checks',()=>{
  const real={...sender,documentId:'D137F983A3CFAB1E9B1C79C862090734'};
  assert.ok(B.validSender(real,ext));
  for(const s of [{...real,documentId:'x'.repeat(32)},{...real,documentId:'a'.repeat(31)},{...real,documentId:'a'.repeat(33)},{...real,documentId:real.documentId+':evil'},{...real,id:'evil'},{...real,frameId:2},{...real,url:'https://example.com/stories/alice/123/'}])assert.equal(B.validSender(s,ext),false);
});
test('mocked end-to-end PNG transfer traverses recorder, worker and offscreen after profile to story SPA navigation',async()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const {webcrypto}=require('node:crypto');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0c0AAAAASUVORK5CYII=','base64');
  const extensionURL='chrome-extension://'+ext+'/';let workerListener,offscreenListener,created=false,downloaded;
  const blobs=new Map();const workerSender={id:ext,url:extensionURL+'background.js',origin:extensionURL.slice(0,-1)};
  const contentSender={...sender,url:'https://www.instagram.com/alice/',origin:'https://www.instagram.com',documentId:'D137F983A3CFAB1E9B1C79C862090734'};
  const pagePath='/stories/alice/123/';
  const runtimeCall=(listener,m,s)=>new Promise(resolve=>{if(listener(m,s,resolve)===false)resolve(undefined);});
  const off=vm.createContext({ISSSecurity:S,Blob,Uint8Array,atob,Date,setTimeout:()=>0,clearTimeout(){},URL:{createObjectURL:blob=>{const url='blob:'+extensionURL+webcrypto.randomUUID();blobs.set(url,blob);return url;},revokeObjectURL:url=>blobs.delete(url)},chrome:{runtime:{id:ext,getURL:p=>extensionURL+p,onMessage:{addListener:fn=>offscreenListener=fn}}}});
  vm.runInContext(read('offscreen.js'),off);
  const worker=vm.createContext({URL,crypto:webcrypto,Date,setTimeout,clearTimeout,console,chrome:{runtime:{id:ext,getURL:p=>extensionURL+p,getContexts:async()=>created?[{}]:[],sendMessage:m=>runtimeCall(offscreenListener,m,workerSender),onMessage:{addListener:fn=>workerListener=fn}},offscreen:{createDocument:async()=>{created=true;}},downloads:{download:async opts=>{assert.ok(blobs.has(opts.url));downloaded={opts,bytes:Buffer.from(await blobs.get(opts.url).arrayBuffer())};return 1;},search:async()=>[{state:'complete'}],onChanged:{addListener(){}}},tabs:{onRemoved:{addListener(){}}}}});
  worker.importScripts=(...files)=>{for(const f of files)vm.runInContext(read(f),worker);};
  vm.runInContext(read('background.js'),worker);
  const client=vm.createContext({crypto:webcrypto,Blob,Uint8Array,btoa});vm.runInContext(read('recorder.js'),client);
  const stages=[];const result=await client.ISSRecorder.send(new Blob([png],{type:'image/png'}),{username:'alice',id:'123'},m=>runtimeCall(workerListener,{...m,pagePath},contentSender),s=>stages.push(s));
  assert.equal(result.ok,true);assert.deepEqual(downloaded.bytes,png);assert.match(downloaded.opts.filename,/^Instagram Stories\/alice_.*_123\.png$/);assert.equal(downloaded.opts.conflictAction,'uniquify');assert.equal(blobs.size,0);
  assert.deepEqual(stages,['record-start','record-chunk','record-finish']);
  const denied=await runtimeCall(workerListener,{action:'record-start',username:'alice',id:'123',mime:'image/png',token,pagePath},{...contentSender,documentId:'invalid'});assert.equal(denied.error,'err_sender');assert.equal(denied.senderReason,'document');
  // Transfer more than one chunk with the same pinned route, then validate bytes unchanged.
  const webm=Buffer.alloc(600000);webm.set([0x1a,0x45,0xdf,0xa3]);webm.write('webm',10);
  // offscreen's per-tab rate limit is independent of route verification: use another tab.
  const videoResult=await client.ISSRecorder.send(new Blob([webm],{type:'video/webm'}),{username:'alice',id:'123'},m=>runtimeCall(workerListener,{...m,pagePath},{...contentSender,tab:{id:6}}));
  assert.equal(videoResult.ok,true);assert.deepEqual(downloaded.bytes,webm);assert.match(downloaded.opts.filename,/\.webm$/);
});


test('SPA route is accepted from isolated client with browser-verified Instagram origin',()=>{
 const s={...sender,url:'https://www.instagram.com/alice/',origin:'https://www.instagram.com'};
 const pagePath='/stories/alice/123/';
 assert.ok(B.validSender(s,ext,pagePath));assert.equal(B.validSender(s,ext),false);
 B.validateMessage({action:'record-start',username:'alice',id:'123',token,mime:'image/png',pagePath},s);
 assert.throws(()=>B.validateMessage({action:'record-start',username:'bob',id:'123',token,mime:'image/png',pagePath},s));
 assert.ok(B.validSender({...s,url:undefined},ext,pagePath));
});
test('SPA override fails closed on wrong origin, untrusted frame, missing document and invalid routes',()=>{
 const s={...sender,url:'https://www.instagram.com/alice/',origin:'https://www.instagram.com'},p='/stories/alice/123/';
 for(const [patch,reason] of [[{id:'evil'},'extension'],[{origin:'null'},'origin'],[{origin:undefined},'origin'],[{url:'https://evil.test/'},'url'],[{frameId:2},'frame'],[{tab:{id:-1}},'tab'],[{tab:{id:5,url:'https://evil.test/'}},'tab_origin'],[{documentId:undefined},'document']])assert.equal(B.senderFailure({...s,...patch},ext,p),reason);
 for(const path of ['/alice/','/stories/','https://www.instagram.com/stories/alice/123/','/stories/alice/123/?x=1',{},'/stories/alice/123/../'])assert.equal(B.senderFailure(s,ext,path),'route');
});
test('SPA post downloads keep permalink, owner and CDN checks',()=>{
 const s={...sender,url:'https://www.instagram.com/alice/',origin:'https://www.instagram.com'},pagePath='/alice/p/Ab_c-123/';
 const m={action:'download-post-photo',pagePath,username:'alice',postCode:'Ab_c-123',index:1,type:'image',url};
 assert.ok(B.validSender(s,ext,pagePath));B.validateMessage(m,s);
 for(const x of [{...m,postCode:'other'},{...m,username:'bob'},{...m,url:'https://evil.test/a.jpg'},{...m,pagePath:'/stories/alice/123/'}])assert.throws(()=>B.validateMessage(x,s));
});
