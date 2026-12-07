(() => {
  'use strict';
  const types=['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  async function record(video,{active,progress,earlyStop=true}){
    const duration=video.duration;
    if(!Number.isFinite(duration)||duration<=0||duration>180)throw Error('err_duration');
    if(typeof video.captureStream!=='function'||typeof MediaRecorder==='undefined')throw Error('err_capture_support');
    const original={time:video.currentTime,paused:video.paused,rate:video.playbackRate,loop:video.loop};
    let stream,rec,timer,frame,stopReason='',maxTime=0,ended=false,finished=false,stopping=false;
    const chunks=[];let total=0;
    const check=()=>active()&&video.isConnected;
    const nearEnd=()=>maxTime>=duration-Math.min(.12,duration*.015);
    function stop(message=''){if(stopping)return;stopping=true;stopReason=message;if(rec?.state==='recording')rec.stop();}
    function onEnded(){if(stopping)return;if(check()&&video.ended){maxTime=Math.max(maxTime,video.currentTime);ended=nearEnd();}if(ended||nearEnd())stop();else stop('err_stream_ended');}
    function sample(t){if(!stopping&&Number.isFinite(t)&&t>=maxTime){maxTime=t;if(earlyStop&&nearEnd()){stop();try{if(check())video.pause();}catch{}}}}
    const onTime=()=>{if(check())sample(video.currentTime);};
    const onFrame=(_now,meta)=>{if(!stopping&&check()){sample(meta.mediaTime);if(!stopping)frame=video.requestVideoFrameCallback(onFrame);}};
    try{
      video.pause();video.loop=false;video.playbackRate=1;video.currentTime=0;
      for(let i=0;i<100&&(video.seeking||video.currentTime>.25||video.readyState<2);i++){if(!check())throw Error('err_seek_changed');await delay(50);}
      if(!check()||video.seeking||video.currentTime>.25||video.readyState<2)throw Error('err_seek');
      stream=video.captureStream();
      if(!stream.getVideoTracks().length)throw Error('err_stream_unavailable');
      const mimeType=types.find(t=>MediaRecorder.isTypeSupported(t));
      rec=new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:8_000_000,audioBitsPerSecond:192_000});
      const result=new Promise((resolve,reject)=>{
        rec.ondataavailable=e=>{if(e.data.size){total+=e.data.size;if(total>120*1024*1024){stopReason='err_record_limit';stop(stopReason);return;}chunks.push(e.data);}};
        rec.onerror=e=>{const message='err_record';stopReason=message;if(rec.state==='recording')stop(message);else reject(Error(message));};
        rec.onstop=()=>{stopping=true;if(stopReason)return reject(Error(stopReason));if(!ended&&!nearEnd())return reject(Error('err_record_interrupted'));if(!total)return reject(Error('err_record_empty'));resolve(new Blob(chunks,{type:rec.mimeType||mimeType||'video/webm'}));};
      });
      result.catch(()=>{});
      video.addEventListener('ended',onEnded,true);video.addEventListener('timeupdate',onTime,true);
      rec.start(500);
      if(typeof video.requestVideoFrameCallback==='function')frame=video.requestVideoFrameCallback(onFrame);
      const start=performance.now();let lastAdvance=start,lastTime=0;
      timer=setInterval(()=>{
        if(rec.state!=='recording'||stopping)return;
        if(!check()){stop(nearEnd()?'':'err_auto_interrupted');return;}
        const t=video.currentTime;
        if(t<maxTime-.5){stop(nearEnd()?'':'err_playback_seek');return;}
        if(video.ended){onEnded();return;}
        sample(t);
        if(maxTime>lastTime+.02){lastTime=maxTime;lastAdvance=performance.now();}
        if(performance.now()-lastAdvance>10000||performance.now()-start>duration*3000+20000){stop('err_playback_stalled');return;}
        if(!stopping)progress(Math.min(99,Math.floor(t/duration*100)));
      },40);
      try{await video.play();}catch(e){stop('err_playback_start');}
      const blob=await result;finished=true;return blob;
    }finally{
      clearInterval(timer);if(frame!==undefined)video.cancelVideoFrameCallback?.(frame);video.removeEventListener('ended',onEnded,true);video.removeEventListener('timeupdate',onTime,true);
      if(rec?.state==='recording')stop('err_record_cancelled');
      stream?.getTracks().forEach(t=>t.stop());
      if(check()){
        try{video.loop=original.loop;video.playbackRate=original.rate;if(!finished){video.currentTime=original.time;if(!original.paused)video.play().catch(()=>{});else video.pause();}}catch{}
      }
    }
  }
  async function mirror(video){
    const src=video.currentSrc||video.src,duration=video.duration;
    if(typeof src!=='string'||src.length>256||!src.startsWith('blob:'+location.origin+'/')||!Number.isFinite(duration))return null;
    const nonce=crypto.randomUUID();let url='';
    const receive=e=>{try{if(typeof e.detail!=='string'||e.detail.length>1024)return;const r=JSON.parse(e.detail);if(r.nonce===nonce&&!url&&typeof r.url==='string'&&r.url.length<256&&r.url.startsWith('blob:'+location.origin+'/'))url=r.url;}catch{}};
    document.addEventListener('iss-mse-response',receive);
    try{document.dispatchEvent(new CustomEvent('iss-mse-request',{detail:JSON.stringify({nonce,src,duration})}));}finally{document.removeEventListener('iss-mse-response',receive);}
    if(!url)return null;
    const copy=document.createElement('video');copy.playsInline=true;copy.preload='auto';copy.volume=0;copy.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:.001;pointer-events:none;z-index:-1';copy.setAttribute('aria-hidden','true');
    const dispose=()=>{copy.pause();copy.removeAttribute('src');copy.load();copy.remove();document.dispatchEvent(new CustomEvent('iss-mse-release',{detail:JSON.stringify({url})}));};
    try{
      document.documentElement.append(copy);copy.src=url;
      for(let i=0;i<160;i++){
        if(copy.error)break;
        if(copy.readyState>=2&&Math.abs(copy.duration-duration)<.15&&copy.buffered.length&&copy.buffered.start(0)<.12&&copy.buffered.end(copy.buffered.length-1)>=duration-.12)return {video:copy,dispose};
        await delay(50);
      }
    }catch{}dispose();return null;
  }
  async function originalBlob(video){
    const src=video.currentSrc||video.src;
    if(typeof src!=='string'||!src.startsWith('blob:'+(typeof location!=='undefined'?location.origin+'/':''))||src.length>256)return null;
    try{
      // MediaSource object URLs cannot be fetched as complete files; skip those.
      const response=await fetch(src,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)});
      if(!response.ok)return null;
      const blob=await globalThis.ISSSecurity.readBounded(response,120*1024*1024);
      if(!blob.size||blob.size>120*1024*1024)return null;
      const head=new Uint8Array(await blob.slice(0,16).arrayBuffer());
      const mp4=head.length>=12&&String.fromCharCode(...head.slice(4,8))==='ftyp';
      const webm=head[0]===0x1a&&head[1]===0x45&&head[2]===0xdf&&head[3]===0xa3;
      if(!mp4&&!webm)return null;
      return blob.slice(0,blob.size,mp4?'video/mp4':'video/webm');
    }catch{return null;}
  }
  async function send(blob,meta,sendMessage){
    const token=crypto.randomUUID();const mime=blob.type.split(';')[0];
    if(!blob.size||blob.size>120*1024*1024||!['video/mp4','video/webm'].includes(mime))throw Error('err_video_size_format');
    async function call(message){const r=await sendMessage(message);if(!r?.ok)throw Error(r?.error||'err_save_recording');return r;}
    try{
      await call({action:'record-start',token,mime,...meta});
      for(let offset=0;offset<blob.size;offset+=512*1024){const bytes=new Uint8Array(await blob.slice(offset,offset+512*1024).arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));await call({action:'record-chunk',token,base64:btoa(binary)});}
      return await call({action:'record-finish',token});
    }catch(e){await sendMessage({action:'record-cancel',token}).catch(()=>{});throw e;}
  }
  globalThis.ISSRecorder={record,send,originalBlob,mirror};
})();
