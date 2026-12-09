const {test}=require('node:test');const assert=require('node:assert/strict');
const P=require('../post-core.js'),S=require('../security.js'),B=require('../background.js');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const url=n=>`https://scontent.cdninstagram.com/photo_${n}_123456789.jpg`;
const photo=n=>({media_type:1,image_versions2:{candidates:[{url:url(n)+'?small=1',width:200,height:200},{url:url(n),width:1000,height:1000}]}});
const fixture={code:'Ab_c-123',user:{username:'alice'},carousel_media_count:3,carousel_media:[photo(1),{...photo(2),media_type:2},photo(3)]};
const post=P.route('/p/Ab_c-123/');
test('post routes support direct and username permalink but not stories, profile grids, reels or malformed paths',()=>{
 assert.deepEqual(post,{code:'Ab_c-123',username:''});assert.equal(P.route('/alice/p/Ab_c-123/').username,'alice');
 for(const x of ['/alice/','/stories/alice/123/','/reel/Ab_c-123/','/p/../','/p/a/b/'])assert.equal(P.route(x),null);
});
test('API carousel preserves order and highest resolution; skips video without saving its poster',()=>{
 const data=P.extract(fixture);assert.deepEqual(P.plan(data),[{index:1,url:url(1)},{index:3,url:url(3)}]);assert.equal(P.match(data,[url(2)]).type,'video');assert.equal(P.match(data,[url(3)+'?other=1']).index,3);
});
test('GraphQL sidecar extraction supports image nodes and original ordered indexes',()=>{
 const data=P.extract({shortcode:'Ab_c-123',owner:{username:'alice'},edge_sidecar_to_children:{edges:[{node:{__typename:'GraphImage',display_url:url(1)}},{node:{__typename:'GraphImage',display_url:url(3)}}]}});
 assert.deepEqual(P.plan(data),[{index:1,url:url(1)},{index:2,url:url(3)}]);
});
test('partial, unknown, oversized and malicious carousel metadata fails closed',()=>{
 for(const f of [{...fixture,carousel_media_count:4},{...fixture,carousel_media:[photo(1),{}]},{...fixture,carousel_media:Array(21).fill(photo(1))},{...fixture,carousel_media:[photo(1),{media_type:1,display_url:'https://evil.test/a.jpg'}]}])assert.equal(P.extract(f),null);
 const data=P.extract(fixture);assert.equal(P.validate(data,post).slides.length,3);assert.equal(P.validate({...data,code:'other'},post),null);assert.equal(P.validate(data,P.route('/bob/p/Ab_c-123/')),null);assert.equal(P.validate({...data,slides:[{index:2,type:'image',urls:[url(1)]},data.slides[1]]},post),null);
 assert.equal(P.validate({...data,slides:[{index:1,type:'image',urls:['https://evil.test/a.jpg']},...data.slides.slice(1)]},post),null);assert.equal(P.match(data,[url(1),url(3)]),null);
});
const sender={id:'a'.repeat(32),url:'https://www.instagram.com/alice/p/Ab_c-123/',frameId:0,tab:{id:5},documentId:'11111111-2222-4333-8444-555555555555'};
const message={action:'download-post-photo',username:'alice',postCode:'Ab_c-123',index:1,type:'image',url:url(1)};
test('post messages are top-frame, route, owner, shortcode, index and image-URL scoped; story actions cannot run on post routes',()=>{
 assert.ok(B.validSender(sender,sender.id));B.validateMessage(message,sender);
 for(const x of [{...message,postCode:'other'},{...message,index:21},{...message,index:-1},{...message,index:1.5},{...message,username:'bob'},{...message,type:'video'},{...message,url:'https://scontent.cdninstagram.com/a.mp4'},{...message,url:'https://evil.test/a.jpg'},{...message,target:'iss-offscreen'},{action:'download-story',username:'alice',id:'1',url:url(1),type:'image'}])assert.throws(()=>B.validateMessage(x,sender));
 assert.throws(()=>B.validateMessage(message,{...sender,url:'https://www.instagram.com/stories/alice/123/'}));assert.equal(B.validSender({...sender,frameId:1},sender.id),false);
});
test('post filenames preserve owner, case-sensitive code and position; path traversal and video MIME rejected',()=>{
 const m={username:'alice',postCode:'Ab_c-123',index:3};const f=S.filename(m,'image/jpeg');assert.equal(f,'Instagram Posts/alice_Ab_c-123_03.jpg');assert.ok(S.safeFilename(f));assert.equal(S.safeFilename('Instagram Posts/../a.jpg'),false);assert.equal(S.safeFilename('Instagram Posts/alice_Ab_c-123_21.jpg'),false);assert.throws(()=>S.filename(m,'video/mp4'));assert.throws(()=>S.filename({...m,postCode:'../x'},'image/jpeg'));
});
test('post offscreen path validates bytes and creates the correct local filename',async()=>{
 let listener;const urls=new Map(),trusted={id:sender.id,url:'chrome-extension://'+sender.id+'/background.js'};
 const fakeS={...S,fetchMedia:async(u,kind)=>{assert.equal(kind,'image');return new Blob([Uint8Array.from([255,216,255,224,1,2,3])],{type:'image/jpeg'});}};
 const ctx=vm.createContext({ISSSecurity:fakeS,Blob,Uint8Array,atob,Date,setTimeout:()=>0,clearTimeout(){},URL:{createObjectURL:b=>{urls.set('blob:fixture',b);return 'blob:fixture';},revokeObjectURL:u=>urls.delete(u)},chrome:{runtime:{id:sender.id,getURL:p=>'chrome-extension://'+sender.id+'/'+p,onMessage:{addListener:l=>listener=l}}}});vm.runInContext(read('offscreen.js'),ctx);
 const send=(m,s=trusted)=>new Promise(resolve=>{if(listener({target:'iss-offscreen',...m},s,resolve)===false)resolve(null);});
 const m={...message,key:'5:fixture',tabId:5};assert.equal(await send(m,sender),null);assert.equal((await send({...m,index:99})).ok,false);
 const r=await send(m);assert.equal(r.ok,true);assert.equal(r.filename,'Instagram Posts/alice_Ab_c-123_01.jpg');assert.equal(urls.size,1);await send({action:'record-release',url:r.url});assert.equal(urls.size,0);
});
function mount(data=P.extract(fixture),selected=1){
 const callbacks={},events={},sent=[];const buttons={one:{setAttribute(){},addEventListener(n,f){if(n==='click')callbacks.one=f;}},all:{setAttribute(){},addEventListener(n,f){if(n==='click')callbacks.all=f;}}};const status={style:{}};const root={style:{},isConnected:true,attachShadow:()=>({querySelector:s=>s==='#one'?buttons.one:s==='#all'?buttons.all:status})};
 const rect={left:100,right:500,top:100,bottom:500,width:400,height:400};const photo={tagName:'IMG',getBoundingClientRect:()=>rect,getAttribute:()=>null,currentSrc:url(selected),src:url(selected)};
 const link={getAttribute:()=>'/alice/',getBoundingClientRect:()=>({left:110,right:190,top:60,bottom:80,width:80,height:20}),textContent:'alice',querySelector:()=>null};const article={getBoundingClientRect:()=>rect,querySelector:()=>null,querySelectorAll:s=>s==='img,video'?[photo]:s==='a[href]'?[link]:[]};const main={querySelectorAll:()=>[article]};
 const document={documentElement:{},createElement:()=>root,querySelector:()=>main,querySelectorAll:()=>[],addEventListener:(n,f)=>events[n]=f,removeEventListener:n=>delete events[n],dispatchEvent:e=>{if(e.type==='iss-post-request'){const q=JSON.parse(e.detail);events['iss-post-response']?.({detail:JSON.stringify({nonce:q.nonce,data})});}}};
 const ctx=vm.createContext({document,location:{pathname:'/p/Ab_c-123/'},window:{addEventListener(){}},innerWidth:1000,innerHeight:1000,URL,crypto:require('node:crypto').webcrypto,CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail;}},getComputedStyle:()=>({display:'block',visibility:'visible',opacity:'1'}),setInterval(){},setTimeout:f=>{f();return 0;},clearTimeout(){},chrome:{i18n:{getMessage:k=>k},runtime:{sendMessage:async m=>{sent.push(m);return {ok:true};}}}});
 for(const file of ['security.js','story-core.js','post-core.js','post-content.js'])vm.runInContext(read(file),ctx);
 const click=(key,isTrusted=true)=>callbacks[key]({isTrusted,preventDefault(){},stopPropagation(){}});return {buttons,sent,click,status};
}
test('post UI offers two actions for a carousel; synthetic clicks ignored; one and all use ordered image-only requests',async()=>{
 const x=mount();assert.equal(x.buttons.one.hidden,false);assert.equal(x.buttons.all.hidden,false);await x.click('all',false);assert.equal(x.sent.length,0);await x.click('one');assert.deepEqual(x.sent.map(m=>m.index),[1]);await x.click('all');assert.deepEqual(x.sent.map(m=>m.index),[1,1,3]);assert.equal(x.status.textContent,'post_done');
});
test('single photo UI uses current image without metadata and hides batch; batch cannot run without complete data',async()=>{
 const x=mount(null,3);assert.equal(x.buttons.all.hidden,true);await x.click('all');assert.equal(x.sent.length,0);await x.click('one');assert.equal(x.sent[0].url,url(3));assert.equal(x.sent[0].index,1);
});
