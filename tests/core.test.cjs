const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {buildFilename,isMediaUrl,validSender}=require('../background.js');
const url='https://scontent.cdninstagram.com/a.jpg';
test('filename contains profile, UTC timestamp, ID and subfolder',()=>{
  assert.equal(buildFilename({username:'some.user',id:'1234567890123456789',type:'image',url},new Date('2026-12-07T05:53:00Z')),'Instagram Stories/some.user_2026-12-07_05-53-00_1234567890123456789.jpg');
});
test('video, webp, unsafe name',()=>{
  assert.match(buildFilename({username:'abc',id:'123',type:'video',url}),/\.mp4$/);
  assert.match(buildFilename({username:'abc',id:'123',type:'image',url:'https://scontent.cdninstagram.com/a.webp'}),/\.webp$/);
  assert.throws(()=>buildFilename({username:'../other',id:'123',type:'image',url}));
});
test('reject nonmedia hosts, ranges and URL credentials',()=>{
  assert.equal(isMediaUrl(url),true);
  for(const u of ['https://cdninstagram.com.evil.test/a.jpg','blob:https://www.instagram.com/a','http://cdninstagram.com/a','https://cdninstagram.com/a?bytestart=12','https://user@cdninstagram.com/a']) assert.equal(isMediaUrl(u),false,u);
});
test('sender must be top level Instagram tab',()=>{
  assert.equal(validSender({url:'https://www.instagram.com/stories/a/123/',frameId:0,tab:{id:1}}),true);
  assert.equal(validSender({url:'https://example.com/',frameId:0,tab:{id:1}}),false);
  assert.equal(validSender({url:'https://www.instagram.com/',frameId:2,tab:{id:1}}),false);
});
test('passive cache selects exact story, highest resolution, checks profile, handles video',()=>{
  class CE extends Event {constructor(type,options){super(type);this.detail=options.detail;}}
  const doc=new EventTarget();
  const script={textContent:JSON.stringify({items:[
    {pk:'1234567890123456789',user:{username:'alice'},image_versions2:{candidates:[{url:'https://scontent.cdninstagram.com/small.jpg',width:100,height:100},{url:'https://scontent.cdninstagram.com/big.jpg',width:1000,height:1000}]}},
    {pk:'1234567890123456790',user:{username:'bob'},media_type:2,video_versions:[{url:'https://scontent.cdninstagram.com/movie.mp4',width:500,height:900}],image_versions2:{candidates:[{url,width:100,height:100}]}},
    {pk:'1234567890123456791',media_type:2,image_versions2:{candidates:[{url,width:100,height:100}]}}
  ]})};
  doc.querySelectorAll=()=>[script];
  class XHR{open(){}send(){}}
  const ctx={document:doc,window:{fetch:async()=>{}},XMLHttpRequest:XHR,CustomEvent:CE,URL,location:{href:'https://www.instagram.com/',origin:'https://www.instagram.com'}};
  vm.createContext(ctx);for(const file of ['security.js','story-core.js','media-cache.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../'+file),'utf8'),ctx);
  let response;doc.addEventListener('iss-media-response',e=>response=JSON.parse(e.detail));
  function get(id,username){response=undefined;doc.dispatchEvent(new CE('iss-media-request',{detail:JSON.stringify({id,username,nonce:'test'})}));return response.entry;}
  assert.equal(get('1234567890123456789','alice').url,'https://scontent.cdninstagram.com/big.jpg');
  assert.equal(get('1234567890123456789','bob'),null);
  assert.equal(get('1234567890123456790','bob').type,'video');
  assert.equal(get('1234567890123456791','bob'),null);
});
const C=require('../story-core.js');
const highlight=C.route('/stories/highlights/17960530063847316/');
const a='https://scontent.cdninstagram.com/123456789012345.jpg?token=1';
const b='https://other.fbcdn.net/234567890123456.jpg';
const movie='https://scontent.cdninstagram.com/345678901234567.mp4';
test('highlight route is supported without treating collection ID as story ID or profile',()=>{
  assert.equal(highlight.kind,'highlight');assert.equal(highlight.groupId,'17960530063847316');assert.equal(highlight.id,'');assert.equal(highlight.username,'');
  assert.equal(C.route('/stories/alice/123/').id,'123');assert.equal(C.route('/stories/alice/').username,'alice');assert.equal(C.route('/alice/'),null);assert.equal(C.route('/stories/highlights/'),null);
});
test('direct photos and videos use real profile and unique media identifier within same highlight',()=>{
  const p=C.resolve(highlight,{type:'image',urls:[a]},null,'alice');const q=C.resolve(highlight,{type:'image',urls:[b]},null,'alice');
  assert.equal(p.username,'alice');assert.notEqual(p.id,q.id);assert.equal(p.url,a);
  assert.equal(C.resolve(highlight,{type:'video',urls:[movie]},null,'alice').url,movie);
  assert.ok(C.resolve(highlight,{type:'image',urls:[a]},null,'').error);
  assert.equal(C.profileFromHref('/alice/'),'alice');assert.equal(C.profileFromHref('/stories/highlights/'),'');
});
test('highlight cached video resolves blob using associated poster and does not use a photo as video',()=>{
  const snap={type:'video',urls:['blob:https://www.instagram.com/xyz'],posters:[a]};
  const result={entry:{id:'987',url:movie,type:'video',username:'alice'},groupOwner:'owner'};
  assert.equal(C.resolve(highlight,snap,result,'other').url,movie);assert.equal(C.resolve(highlight,snap,result,'other').username,'owner');
  assert.ok(C.resolve(highlight,snap,{entry:{url:a,type:'image',username:'alice'}},'alice').error);
  assert.equal(C.mediaUrl('https://cdninstagram.com/x.mp4?bytestart=1'),'');assert.equal(C.mediaUrl('https://cdninstagram.com/x.m4s'),'');
});
test('highlight metadata matches current photo or video poster, not first or last item',()=>{
  class CE extends Event {constructor(type,options){super(type);this.detail=options.detail;}}
  const doc=new EventTarget();const group=highlight.groupId;
  const script={textContent:JSON.stringify({reels:[{id:'highlight:'+group,owner:{username:'alice'},items:[
    {pk:'1111111111111111',image_versions2:{candidates:[{url:a,width:1080,height:1920}]}},
    {pk:'2222222222222222',media_type:2,image_versions2:{candidates:[{url:b,width:1080,height:1920}]},video_versions:[{url:movie,width:1080,height:1920}]}
  ]}]})};
  doc.querySelectorAll=()=>[script];class XHR{open(){}send(){}}
  const ctx=vm.createContext({chrome:{i18n:{getMessage:key=>key}},document:doc,window:{fetch:async()=>{}},XMLHttpRequest:XHR,CustomEvent:CE,URL,location:{href:'https://www.instagram.com/',origin:'https://www.instagram.com'}});
  for(const file of ['security.js','story-core.js','media-cache.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../'+file),'utf8'),ctx);
  let response;doc.addEventListener('iss-media-response',e=>response=JSON.parse(e.detail));
  function get(query){response=undefined;doc.dispatchEvent(new CE('iss-media-request',{detail:JSON.stringify({...highlight,nonce:'test',...query})}));return response;}
  const p=get({type:'image',urls:[a.replace('token=1','token=2')]});assert.equal(p.entry.id,'1111111111111111');assert.equal(p.entry.username,'alice');assert.equal(p.groupOwner,'alice');
  const v=get({type:'video',urls:['blob:https://www.instagram.com/xyz'],posters:[b]});assert.equal(v.entry.id,'2222222222222222');assert.equal(v.entry.url,movie);
  assert.equal(get({type:'video',urls:[],posters:[]}).entry,null);
  assert.equal(get({type:'video',urls:[],posters:[a]}).entry,null);
});
test('content button visible for highlight URL even before media loads, hidden outside stories',()=>{
  const button={setAttribute(){},addEventListener(){}};const status={style:{}};const shadow={querySelector:s=>s==='button'?button:status};
  const root={style:{},attachShadow:()=>shadow,isConnected:false};const doc={createElement:()=>root,querySelectorAll:()=>[],documentElement:{append(el){el.isConnected=true;}}};
  let tick;const location={pathname:'/stories/highlights/17960530063847316/'};
  const ctx=vm.createContext({chrome:{i18n:{getMessage:key=>key}},document:doc,window:{addEventListener(){}},location,innerWidth:1920,innerHeight:1080,URL,setInterval:f=>{tick=f;}});
  for(const file of ['security.js','story-core.js','content.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../'+file),'utf8'),ctx);
  assert.equal(root.style.display,'block');assert.equal(root.isConnected,true);
  location.pathname='/alice/';tick();assert.equal(root.style.display,'none');
  location.pathname='/stories/alice/123/';tick();assert.equal(root.style.display,'block');
});

test('recording format and profile identity',()=>{
 const {recordingFilename}=require('../background.js');
 assert.match(recordingFilename({username:'alice',id:'123',mime:'video/webm'}),/Instagram Stories\/alice_.*\.webm$/);
 assert.match(recordingFilename({username:'alice',id:'123',mime:'video/mp4'}),/\.mp4$/);
 assert.throws(()=>recordingFilename({username:'alice',id:'123',mime:'text/html'}));
 assert.equal(C.replyOwner('Reply to carvalheirooo...'),'carvalheirooo');
 assert.equal(C.identity(highlight,{urls:['blob:https://www.instagram.com/test'],type:'video'},null,'alice').username,'alice');
});

test('original blob is copied without re-encoding and unknown content is rejected',async()=>{
 const ctx=vm.createContext({Blob,Uint8Array,AbortSignal,fetch,URL});
 ctx.ISSSecurity=require('../security.js');
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
 const bytes=Uint8Array.from([0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0]);
 const url=URL.createObjectURL(new Blob([bytes]));
 try{const b=await ctx.ISSRecorder.originalBlob({src:url});assert.equal(b.type,'video/mp4');assert.deepEqual(new Uint8Array(await b.arrayBuffer()),bytes);}finally{URL.revokeObjectURL(url);}
 assert.equal(await ctx.ISSRecorder.originalBlob({src:'blob:invalid'}),null);
});
test('recording transfer uses bounded chunks and preserves filename metadata',async()=>{
 const ctx=vm.createContext({Blob,Uint8Array,crypto,btoa});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
 const bytes=new Uint8Array(600000).fill(42),messages=[];
 const result=await ctx.ISSRecorder.send(new Blob([bytes],{type:'video/webm'}),{username:'alice',id:'123'},async m=>{messages.push(m);return {ok:true};});
 assert.equal(result.ok,true);assert.equal(messages[0].action,'record-start');assert.equal(messages[0].username,'alice');assert.equal(messages[0].mime,'video/webm');assert.equal(messages[1].base64.length,699052);assert.equal(messages.at(-1).action,'record-finish');
 assert.deepEqual(Buffer.concat(messages.filter(m=>m.action==='record-chunk').map(m=>Buffer.from(m.base64,'base64'))),Buffer.from(bytes));
});

function recordingFixture(){
  let instance;
  class Recorder{
    static isTypeSupported(){return true;}
    constructor(){this.state='inactive';this.mimeType='video/webm';instance=this;}
    start(){this.state='recording';}
    stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob(['fixture'])});this.onstop();});}
  }
  class Video extends EventTarget{
    duration=1;currentTime=0;paused=false;playbackRate=1;loop=false;seeking=false;readyState=4;isConnected=true;ended=false;
    pause(){this.paused=true;}
    async play(){this.paused=false;}
    captureStream(){const track={stop(){}};return {getVideoTracks:()=>[track],getTracks:()=>[track]};}
    advance(t){this.currentTime=t;this.dispatchEvent(new Event('timeupdate'));}
  }
  const ctx=vm.createContext({Blob,MediaRecorder:Recorder,performance,setInterval,clearInterval,setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
  return {api:ctx.ISSRecorder,video:new Video(),getRecorder:()=>instance};
}
test('near-complete recording stops before automatic story replacement',async()=>{
  const {api,video}=recordingFixture();
  const promise=api.record(video,{active:()=>video.isConnected,progress:()=>{}});
  video.advance(.99);video.isConnected=false;
  assert.equal((await promise).size,7);
});
test('early replacement does not save truncated or wrong story',async()=>{
  const {api,video}=recordingFixture();
  const promise=api.record(video,{active:()=>video.isConnected,progress:()=>{}});
  video.advance(.35);video.isConnected=false;
  await assert.rejects(promise,/err_auto_interrupted/);
});
test('independent player waits for the natural ending',async()=>{
  const {api,video}=recordingFixture();
  const promise=api.record(video,{active:()=>video.isConnected,progress:()=>{},earlyStop:false});
  video.advance(.99);assert.equal(video.paused,false);
  video.currentTime=1;video.ended=true;video.dispatchEvent(new Event('ended'));
  assert.equal((await promise).size,7);
});

test('native recorder stop before final timeupdate accepts a completed pinned video',async()=>{
  const {api,video,getRecorder}=recordingFixture();
  const promise=api.record(video,{active:()=>video.isConnected,progress:()=>{},earlyStop:false});
  video.advance(.9);video.currentTime=1;video.ended=true;
  video.played={length:1,start:()=>0,end:()=>1};
  getRecorder().stop();
  assert.equal((await promise).size,7);
});
test('native recorder stop midway rejects incomplete media',async()=>{
  const {api,video,getRecorder}=recordingFixture();
  const promise=api.record(video,{active:()=>video.isConnected,progress:()=>{},earlyStop:false});
  video.advance(.4);getRecorder().stop();
  await assert.rejects(promise,/err_record_interrupted/);
});
test('native recorder stop after discontinuous seek cannot pass final-time reconciliation',async()=>{
  const {api,video,getRecorder}=recordingFixture();
  const promise=api.record(video,{active:()=>video.isConnected,progress:()=>{},earlyStop:false});
  video.advance(.4);video.currentTime=1;video.ended=true;
  video.played={length:2,start:i=>i===0?0:.9,end:i=>i===0?.4:1};getRecorder().stop();
  await assert.rejects(promise,/err_record_interrupted/);
});
test('native recorder stop cannot reconcile time from a replaced player',async()=>{
  const {api,video,getRecorder}=recordingFixture();
  const promise=api.record(video,{active:()=>video.isConnected,progress:()=>{},earlyStop:false});
  video.advance(.4);video.isConnected=false;video.currentTime=1;video.ended=true;getRecorder().stop();
  await assert.rejects(promise,/err_record_interrupted/);
});
test('explicit musical photo metadata resolves original photo rather than recording a video',()=>{
  const route=C.route('/stories/alice/123/');const snap={type:'video',urls:['blob:https://www.instagram.com/abc'],posters:[a]};
  const entry={id:'123',type:'image',confirmedStill:true,url:a,username:'alice'};
  assert.equal(C.resolve(route,snap,{entry},'alice').type,'image');
  assert.equal(C.resolve(route,snap,{entry:{...entry,confirmedStill:false}},'alice').error,'err_no_video_url');
  assert.equal(C.resolve(route,snap,{entry:{...entry,id:'124'}},'alice').error,'err_no_video_url');
  assert.equal(C.resolve(highlight,snap,{entry:{...entry,matchedPoster:a}},'alice').type,'image');
  assert.equal(C.resolve(highlight,snap,{entry:{...entry,matchedPoster:b}},'alice').error,'err_no_video_url');
});
test('media cache identifies explicit photos rendered as video, but never substitutes generic thumbnails',()=>{
  class CE extends Event{constructor(type,options){super(type);this.detail=options.detail;}}
  const doc=new EventTarget();const script={textContent:JSON.stringify({items:[
    {pk:'123',user:{username:'alice'},media_type:1,image_versions2:{candidates:[{url:a}]}},
    {pk:'124',user:{username:'alice'},image_versions2:{candidates:[{url:b}]}},
    {pk:'125',user:{username:'alice'},media_type:2,image_versions2:{candidates:[{url:a}]},video_versions:[{url:movie}]}
  ]})};doc.querySelectorAll=()=>[script];class XHR{open(){}send(){}}
  const ctx=vm.createContext({document:doc,window:{fetch:async()=>{}},XMLHttpRequest:XHR,CustomEvent:CE,URL,location:{href:'https://www.instagram.com/stories/alice/123/',origin:'https://www.instagram.com'}});
  for(const file of ['security.js','story-core.js','media-cache.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../'+file),'utf8'),ctx);
  let response;doc.addEventListener('iss-media-response',e=>response=JSON.parse(e.detail));
  const get=(id,poster,allowStill=true)=>{doc.dispatchEvent(new CE('iss-media-request',{detail:JSON.stringify({id,username:'alice',nonce:'test',type:'video',posters:poster?[poster]:[],allowStill})}));return response.entry;};
  assert.equal(get('123',null).confirmedStill,true);assert.equal(get('123',a).type,'image');assert.equal(get('123',null,false),null);
  assert.equal(get('124',b),null);assert.equal(get('125',a).type,'video');
  assert.equal(get('',a).type,'video');assert.equal(get('999',b),null);
});

test('prefetched reel metadata survives navigation, excludes unrelated post records and expires',()=>{
  class CE extends Event {constructor(type,options){super(type);this.detail=options.detail;}}
  const doc=new EventTarget();doc.querySelectorAll=()=>[];
  class XHR extends EventTarget{open(){}send(){}getResponseHeader(){return '1000';}}
  const loc={href:'https://www.instagram.com/alice/',pathname:'/alice/',origin:'https://www.instagram.com'};
  let now=1000;const ctx=vm.createContext({document:doc,window:{fetch:async()=>{}},XMLHttpRequest:XHR,CustomEvent:CE,URL,location:loc,Date:{now:()=>now}});
  for(const file of ['security.js','story-core.js','media-cache.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../'+file),'utf8'),ctx);
  const xhr=new XHR();xhr.open('POST','/graphql/query');xhr.send();xhr.status=200;xhr.responseType='json';xhr.response={data:{reels:[{id:'555',owner:{username:'alice'},items:[{pk:'123',media_type:1,image_versions2:{candidates:[{url:a}]},video_versions:[{url:movie}]}]}],unrelated:{pk:'999',media_type:1,user:{username:'alice'},display_url:b}}};xhr.dispatchEvent(new Event('load'));
  loc.pathname='/stories/alice/123/';let result;doc.addEventListener('iss-media-response',e=>result=JSON.parse(e.detail));
  function get(id){doc.dispatchEvent(new CE('iss-media-request',{detail:JSON.stringify({id,username:'alice',type:'video',allowStill:true,nonce:'test'})}));return result;}
  const hit=get('123');assert.equal(hit.entry.type,'image');assert.equal(hit.entry.confirmedStill,true);assert.equal(hit.entry.url,a);assert.equal(hit.photo.url,a);
  assert.equal(get('999').entry,null);assert.equal(get('999').photo,null);
  now+=120001;assert.equal(get('123').entry,null);
});
test('explicit still download is opt-in and uses only matching image candidates',()=>{
  const route=C.route('/stories/alice/123/');const snap={type:'video',urls:['blob:https://www.instagram.com/abc'],posters:[a]};
  const result={photo:{id:'123',url:b,username:'alice'}};
  assert.equal(C.explicitPhoto(route,snap,result,'alice').url,b);
  assert.ok(C.resolve(route,snap,result,'alice').error);
  assert.equal(C.explicitPhoto(route,snap,{photo:{id:'124',url:b,username:'alice'}},'alice').url,a);
  assert.equal(C.explicitPhoto(route,snap,{photo:{id:'123',url:b,username:'bob'}},'alice').url,a);
  assert.equal(C.explicitPhoto(route,{...snap,posters:[movie]},null,'alice').error,'err_poster_unavailable');
  assert.equal(C.explicitPhoto(highlight,{...snap,posters:[]},null,'').error,'err_owner');
});
test('recorder uses a fixed track set rather than mutable captureStream topology',async()=>{
  let recStream;
  const tracks=[{kind:'video',stop(){}},{kind:'audio',stop(){}}];
  class StableStream{constructor(t){this.tracks=[...t];}}
  class Recorder{static isTypeSupported(){return true;}constructor(s){recStream=s;this.state='inactive';this.mimeType='video/webm';}start(){this.state='recording';}stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob(['ok'])});this.onstop();});}}
  class Video extends EventTarget{duration=1;currentTime=0;paused=false;playbackRate=1;loop=false;seeking=false;readyState=4;isConnected=true;pause(){this.paused=true;}async play(){this.paused=false;}captureStream(){return {getVideoTracks:()=>[tracks[0]],getTracks:()=>tracks};}}
  const ctx=vm.createContext({Blob,MediaStream:StableStream,MediaRecorder:Recorder,performance,setInterval,clearInterval,setTimeout,clearTimeout});vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
  const video=new Video(),promise=ctx.ISSRecorder.record(video,{active:()=>true,progress:()=>{}});tracks.push({kind:'audio',stop(){}});assert.equal(recStream.tracks.length,2);video.currentTime=.999;video.dispatchEvent(new Event('timeupdate'));assert.equal((await promise).size,2);
});
test('stable mirror captures independent canvas and audio destination tracks, not native decoder tracks',async()=>{
  const tracks=[{kind:'video',stop(){this.stopped=true;}},{kind:'audio',stop(){this.stopped=true;}}];let draws=0,connected=false,closed=false;
  const canvas={getContext:()=>({drawImage(){draws++;}}),captureStream:()=>({getVideoTracks:()=>[tracks[0]],getTracks:()=>[tracks[0]]})};
  class AudioContext{state='running';createMediaElementSource(){return {connect(){connected=true;},disconnect(){connected=false;}};}createMediaStreamDestination(){return {stream:{getAudioTracks:()=>[tracks[1]],getTracks:()=>[tracks[1]]}};}async resume(){}async close(){closed=true;}}
  class MediaStream{constructor(t){this.t=t;}getTracks(){return this.t;}}
  const ctx=vm.createContext({document:{createElement:()=>canvas},AudioContext,MediaStream,Blob,setTimeout,clearTimeout});vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
  const video={videoWidth:1080,videoHeight:1920,readyState:4,muted:true,volume:0,captureStream(){throw Error('native capture not allowed');}};
  const source=await ctx.ISSRecorder.stableCapture(video);assert.equal(source.stream.getTracks().length,2);assert.equal(video.muted,false);assert.equal(connected,true);source.draw();assert.equal(draws,2);await source.dispose();assert.equal(closed,true);assert.equal(connected,false);assert.ok(tracks.every(t=>t.stopped));
});
test('explicit frame capture saves decoded PNG and rejects unavailable or tainted frames',async()=>{
  const canvas={getContext:()=>({drawImage(){}}),toBlob:cb=>cb(new Blob(['fixture'],{type:'image/png'}))};const ctx=vm.createContext({document:{createElement:()=>canvas},Blob});vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
  const video={videoWidth:1080,videoHeight:1920,readyState:4};assert.equal((await ctx.ISSRecorder.stillFrame(video)).type,'image/png');await assert.rejects(ctx.ISSRecorder.stillFrame({...video,readyState:0}),/err_frame_capture/);canvas.toBlob=()=>{throw Error('SecurityError');};await assert.rejects(ctx.ISSRecorder.stillFrame(video),/err_frame_capture/);
});

test('live canvas capture uses independent video track and only existing browser audio',()=>{
  const mk=kind=>({kind,readyState:'live',stop(){this.stopped=true;}});
  const decoded=mk('video'),canvasVideo=mk('video'),audio=mk('audio');let draws=0;
  const canvas={getContext:()=>({drawImage(){draws++;}}),captureStream:()=>({getVideoTracks:()=>[canvasVideo],getTracks:()=>[canvasVideo]})};
  class Stream{constructor(tracks){this.tracks=tracks;}getTracks(){return this.tracks;}}
  const ctx=vm.createContext({document:{createElement:()=>canvas},MediaStream:Stream});vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
  const video={videoWidth:1080,videoHeight:1920,readyState:4,captureStream:()=>({getAudioTracks:()=>[audio],getTracks:()=>[decoded,audio]})};
  const capture=ctx.ISSRecorder.liveCanvasCapture(video);assert.equal(capture.stream.tracks[0],canvasVideo);assert.equal(capture.stream.tracks[1],audio);assert.equal(capture.stream.tracks.length,2);capture.draw();assert.equal(draws,2);capture.dispose();assert.ok([decoded,canvasVideo,audio].every(t=>t.stopped));
  const silent=ctx.ISSRecorder.liveCanvasCapture({...video,captureStream:()=>{throw Error('NotSupportedError');}});assert.equal(silent.stream.tracks.length,1);silent.dispose();
  assert.throws(()=>ctx.ISSRecorder.liveCanvasCapture({...video,mediaKeys:{}}),/err_frame_capture/);
});
test('recording transfer identifies failed message stage without leaking browser error details',async()=>{
  const ctx=vm.createContext({Blob,crypto:require('node:crypto').webcrypto,Uint8Array,btoa});vm.runInContext(fs.readFileSync(path.join(__dirname,'../recorder.js'),'utf8'),ctx);
  const stages=[];await assert.rejects(ctx.ISSRecorder.send(new Blob(['x'],{type:'image/png'}),{username:'alice',id:'123'},async m=>{if(m.action==='record-chunk')throw Error('Sensitive browser details');return {ok:true};},s=>stages.push(s)),/err_message_channel/);assert.deepEqual(stages,['record-start','record-chunk']);
});
