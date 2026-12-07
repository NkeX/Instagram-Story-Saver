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
