(function client(voices,prompts,reasons,icon,sticker,transport){
 const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
 const txt=(id,v)=>$(id).textContent=v, show=(id,yes=true)=>$(id).hidden=!yes;
 const message=(id,s)=>{txt(id,s);show(id,!!s)};
 const wait=t=>new Promise(r=>setTimeout(r,t));
 function bind(id,fn){if($(id))$(id).onclick=fn}
 let notice;
 function toast(msg){message('toast',msg);clearTimeout(notice);notice=setTimeout(()=>show('toast',false),4000)}
 const {keys,wave}=transport();
 const def=id=>voices.find(v=>v[0]===id);
 const api=(function browser(base,apikey){
 if(window.self!==window.top){document.body.textContent='Open Talking Bird in a separate tab.';throw Error('Embedded page blocked')}
 let device=crypto.randomUUID()+crypto.randomUUID();
 try{
   const prior=localStorage.getItem('talkingbird.device');
   if(/^[\da-f-]{72}$/.test(prior))device=prior;
   else localStorage.setItem('talkingbird.device',device);
 }catch{}
 return async function api(op,data={},timeout=6500,keepalive=false){
   const entry=op==='boot'||(op==='join'&&!data.tones);
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),entry?14000:timeout);
   const p={...data,device,op};
   const headers={apikey,'Content-Type':'application/json'};
   if(['save','review','dashboard'].includes(op)&&window.talkingBirdSession)headers.Authorization='Bearer '+window.talkingBirdSession;
   try{
     const r=await fetch(base+(entry?'/functions/v1/bird-entry':'/rest/v1/rpc/bird_call'),{
       method:'POST',headers,body:JSON.stringify(entry?p:{p}),keepalive,credentials:'omit',signal:controller.signal
     });
     const answer=await r.json();
     if(!r.ok||answer?.error||!answer){
       let message=answer?.error;
       if(!message||typeof message!=='string')message=r.status===401?'Sign in again to manage Talking Bird.':'The call service is unavailable. Try again shortly.';
       throw Object.assign(Error(message),{status:answer?.status||r.status});
     }
     return answer;
   }catch(e){
     if(e.name==='TypeError'||e.name==='AbortError'||e.name==='SyntaxError')throw Error('Could not reach Talking Bird. Please check your connection and retry.');
     throw e;
   }finally{clearTimeout(timer)}
 };
})("https://yyvyvbadeskayofgyeui.supabase.co","sb_publishable_gJAbzKJBbRcIG4s6gIMu1g_6_Ifa3s3");
 function stopMedia(s){
    if(!s||s.stopped)return;
    s.stopped=true;clearInterval(s.clock);clearTimeout(s.timeout);
    if(s.node){s.node.port.onmessage=null;s.node.disconnect()}
    s.source?.disconnect();s.stream?.getTracks().forEach(t=>t.stop());
    if(s.ctx&&s.ctx.state!=='closed')s.ctx.close().catch(()=>{});
 }
 async function media(s,voice,testHz=0){
   if(!window.isSecureContext||!window.AudioWorkletNode||!window.crypto?.subtle)throw Error('Open the website directly in Safari or Chrome using its secure link.');
   if(!testHz&&!navigator.mediaDevices?.getUserMedia)throw Error('Open the link in Safari or Chrome to use your microphone.');
   const Ctx=window.AudioContext||window.webkitAudioContext;
   const ctx=s.ctx=new Ctx({latencyHint:'interactive'});
   const audio=ctx.resume();
   const module=ctx.audioWorklet.addModule('./mask.js');
   const mic=testHz?Promise.resolve(null):navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false}).then(stream=>{
     if(s.stopped)stream.getTracks().forEach(t=>t.stop());else s.stream=stream;
   });
   await Promise.all([audio,module,mic]);
   if(s.stopped)return;
   if(ctx.state!=='running')throw Error('Tap again to enable sound in this browser.');
   const n=s.node=new AudioWorkletNode(ctx,'talking-bird',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],processorOptions:{voice}});
   const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=voice==='squirrel'?3000:voice==='bird'?3500:4900;
   if(testHz){
     s.source=ctx.createOscillator();s.source.frequency.value=testHz;
     const gain=ctx.createGain();gain.gain.value=.16;s.source.connect(gain);gain.connect(filter);s.source.start();
   }else{
     s.source=ctx.createMediaStreamSource(s.stream);s.source.connect(filter);
   }
   filter.connect(n);n.connect(ctx.destination);
 }
 function friendly(e){
   if(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(e.name))return 'Microphone blocked. Allow microphone access for this site, then try again in Safari or Chrome.';
   if(['NotFoundError','NotReadableError','OverconstrainedError'].includes(e.name))return 'No free microphone found. Close other calls and check your mic.';
   if(e.name==='AbortError')return 'Audio could not start. Reopen the link in Safari or Chrome.';
   return e.message||'Could not start. Please try again.';
 }
 function farewell(s){if(s?.id)api('leave',{id:s.id},3500,true).catch(()=>{})}
 async function diagnose(){
   const button=$('test');button.disabled=true;
   const pool=crypto.randomUUID(), a={id:crypto.randomUUID()}, b={id:crypto.randomUUID()};
   const trial=async(s,v,hz)=>{
     s.frames=[];s.n=0;s.ack=0;s.loud=false;
     s.keys=await keys();s.node.port.onmessage=({data})=>{s.frames.push(data.audio);if(s.frames.length>3)s.frames.shift();if(data.remote>.025)s.loud=true};
     await api('join',{id:s.id,voice:v,pub:s.keys.pub,check:pool,tones:true});
   };
   try{
     txt('result','Opening two test callers. You may hear a brief pair of tones.');
     await Promise.all([media(a,'bird',352),media(b,'demon',574),api('boot')]);
     await trial(a,'bird',352);await wait(700);await trial(b,'demon',574);
     a.cipher=await a.keys.pair(b.keys.pub);b.cipher=await b.keys.pair(a.keys.pub);
     const tick=async s=>{
       if(!s.frames.length)return;
       const n=++s.n,frame=await s.cipher.seal(s.frames.shift(),n);
       const data=await api('pulse',{id:s.id,ack:s.ack,seq:n,frame,heard:!!s.ack});
       if(data.state!=='matched')throw Error('The two test callers did not pair. Try again.');
       for(const pkt of data.frames){
         if(pkt.n<=s.ack)continue;
         s.node.port.postMessage({audio:await s.cipher.open(pkt.data,pkt.n)});s.ack=pkt.n;
       }
     };
     const limit=Date.now()+15000;
     while(Date.now()<limit&&!(a.loud&&b.loud)){await Promise.all([tick(a),tick(b)]);await wait(160)}
     if(!a.loud||!b.loud)throw Error('Test incomplete. Both callers need to receive sound. Check your network.');
     txt('result','Passed. Both callers received changed audio. The test used tones. Your mic stayed off.');
   }catch(e){txt('result',friendly(e))}
   finally{[a,b].forEach(s=>{stopMedia(s);farewell(s)});button.disabled=false}
 }
 if($('controls')){
   function render(state){
     $('controls').disabled=false;$('paused').checked=state.paused;$('clips').checked=state.clips;$('message').value=state.note;
     voices.forEach(([v])=>$('enable'+v).checked=!state.disabled.includes(v));
     txt('calls',state.calls);txt('waiting',state.waiting);txt('openCount',state.flags.filter(f=>!f.reviewed).length);
     $('flags').replaceChildren();
     if(!state.flags.length)txt('flags','No reports yet.');
     for(const f of state.flags){
       let row=document.createElement('div');row.className='row';
       let p=document.createElement('p');p.textContent=f.reason+' · '+new Date(f.stamp).toLocaleString()+(f.banned?' · Blocked':f.reviewed?' · Reviewed':'');row.append(p);
       function btn(label,what){let el=document.createElement('button');el.className='gentle';el.textContent=label;el.onclick=()=>{if(what==='ban'&&!confirm('Block this browser and end its current call?'))return;manage('review',{id:f.id,what})};row.append(el)}
       if(!f.reviewed)btn('Mark reviewed','dismiss');
       btn(f.banned?'Unblock browser':'Block browser',f.banned?'allow':'ban');
       $('flags').append(row);
     }
   }
   async function manage(op='dashboard',body={}){
     try{render(await api(op,body));txt('feedback',op==='save'?'Your changes are live.':op==='review'?'Report updated.':'')}
     catch(e){txt('feedback',friendly(e))}
   }
   bind('reload',()=>manage());bind('test',diagnose);
   bind('save',()=>manage('save',{paused:$('paused').checked,clips:$('clips').checked,note:$('message').value,disabled:voices.map(v=>v[0]).filter(v=>!$('enable'+v).checked)}));
   manage();
   return;
 }
 if(!$('setup'))return;
 let v='bird',session=null,preview=null,conf=null,ready,number=0;
 const select=voice=>{v=voice;all('.voice').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.voice===v)))};
 function refresh(){
   ready=api('boot').then(d=>{
     conf=d;message('announcement',d.note);
     const policy=document.permissionsPolicy||document.featurePolicy;
     txt('network',(d.region?'Bangladesh network detected.':d.known?'Your current network appears to be outside Bangladesh.':'We could not confirm the country on this network.')+' '+(!navigator.mediaDevices?.getUserMedia||policy?.allowsFeature?.('microphone')===false?'This browser blocks the mic. Open the link in a separate browser.':'This browser supports microphone requests.'));
     all('.voice').forEach(b=>b.disabled=d.disabled.includes(b.dataset.voice));
     if(d.disabled.includes(v))select(voices.find(x=>!d.disabled.includes(x[0]))[0]);
     $('find').disabled=d.paused;
     if(d.paused)message('error','New calls are paused. You can still try a voice.');
     return d;
   }).catch(e=>{message('error',friendly(e));return null});
 }
 refresh();
 all('.voice').forEach(el=>el.onclick=()=>{cancelPreview();select(el.dataset.voice)});
 all('[data-close]').forEach(el=>el.onclick=()=>el.closest('dialog').close());
 bind('test',diagnose);bind('help',()=>$('info').showModal());bind('rules',e=>{e.preventDefault();$('info').showModal()});
 bind('share',async()=>{
   const url=new URL('./',location.href).href;
   try{
     if(navigator.share)await navigator.share({title:'Talking Bird',text:'Pick a voice and come say hi!',url});
     else{await navigator.clipboard.writeText(url);toast('Link copied')}
   }catch(e){if(e.name!=='AbortError')prompt('Copy this link',url)}
 });
 function cancelPreview(){
   stopMedia(preview);preview=null;show('previewStatus',false);
   $('preview').innerHTML=icon('wave')+' Try my voice';
 }
 bind('preview',async()=>{
   if(preview){cancelPreview();return}
   const s=preview={};$('preview').innerHTML=icon('close')+' Stop test';
   show('error',false);message('previewStatus','Allow your mic. This preview stays on your device.');
   s.timeout=setTimeout(()=>{if(preview===s){cancelPreview();message('error','Microphone timed out. Allow access and try again.')}},22000);
   try{
     await media(s,v);
     if(s.stopped)return;
     message('previewStatus','Say something now. You’ll hear two seconds back.');
     const blocks=[];let peak=0;
     s.node.port.onmessage=({data})=>{
       if(s.stopped||blocks.length>=10)return;
       blocks.push(data.audio);peak=Math.max(peak,data.peak);
       if(blocks.length===10){
         s.stream.getAudioTracks().forEach(t=>t.stop());
         message('previewStatus',peak<.005?'We could not hear you. Check your microphone.':'Playing your '+def(v)[1]+' voice…');
         function feed(){if(s.stopped)return;const audio=blocks.shift();if(audio){s.node.port.postMessage({audio,preview:true});setTimeout(feed,181)}}
         s.node.port.onmessage=null;feed();clearTimeout(s.timeout);
         s.timeout=setTimeout(()=>{if(preview===s){cancelPreview();if(peak<.005)message('error','No sound detected. Check your mic and try again.')}},2300);
       }
     };
   }catch(e){if(preview===s){cancelPreview();message('error',friendly(e))}}
 });
 function stopRecording(s){
   if(!s.recording)return;
   s.recording=false;s.recOn=false;s.node?.port.postMessage({record:false});
   if(s.blocks.length){
     const a=document.createElement('a');a.href=URL.createObjectURL(wave(s.blocks));a.download='TalkingBird-'+Date.now()+'.wav';
     a.textContent='Save clip '+(++number)+' · '+(s.blocks.length/5).toFixed(1)+' seconds';$('saves').prepend(a);show('saves');
     s.blocks=[];toast('Your clip is ready below. Save it before closing.');
   }
 }
 function setClip(s,clip,enabled){
   if(clip&&s.ignored.has(clip.token))clip=null;
   if(!enabled)clip=null;
   if(clip?.token!==s.clip?.token||!clip?.recording)stopRecording(s);
   s.clip=clip;
   show('recordBox',enabled);
   if(clip?.recording&&!s.recording&&s.live){
     s.recording=true;s.blocks=[];s.recordAt=Date.now()+650;s.recordUntil=Date.now()+clip.remaining*1000;
   }
   let m='Both must agree. Each person can save a 90 second clip.';
   if(clip?.recording)m='Recording both voices · '+clip.remaining+'s left';
   else if(clip)m=clip.ours?'Waiting for their consent…':'Record both voices for up to 90 seconds? You can both save a copy.';
   txt('clipStatus',m);$('recordBox').classList.toggle('active',!!clip?.recording);
   show('ask',!clip);show('agree',!!(clip&&!clip.ours&&!clip.recording));show('stop',!!clip);
   txt('stop',clip?.recording?'Stop and save':clip?.ours?'Cancel request':'Decline');
 }
 function end(s,msg='',notify=true){
   if(!s||s!==session)return;
   session=null;stopRecording(s);stopMedia(s);if(notify)farewell(s);
   $('report').close();show('room',false);show('setup');message('error',msg);
   $('find').disabled=false;show('warning',false);show('resume',false);
   s.cipher=null;s.keys=null;
 }
 function status(title,detail){txt('status',title);txt('detail',detail)}
 function muteLabel(s){
   $('mute').innerHTML=icon(s.muted?'off':'mic')+(s.muted?'Unmute':'Mute');$('mute').setAttribute('aria-pressed',String(s.muted));
 }
 function connected(s){
   if(s.live||!s.remote||!s.heard||!s.playing||s.ctx.state!=='running')return;
   s.live=true;s.liveAt=Date.now();
   status('You’re connected!',s.otherMuted?'Your stranger is muted.':'You’re talking to '+def(s.other)[1]+'. Say hi!');
   show('liveTools');$('flag').disabled=false;
 }
 async function incoming(s,d){
   if(s!==session||s.stopped)return;
   if(d.state==='ended'){end(s,s.live?'The other person left. You can find someone new.':'The other person went offline. Try another match.');return}
   if(d.state==='waiting'){
     if(s.pairing)return;
     status('Finding a stranger…','Waiting for another adult in Bangladesh. Keep this page open.');
     return;
   }
   if(!s.pairing){
     s.pairAt=Date.now();s.other=d.voice;
     $('them').innerHTML=sticker(s.other);$('them').style.setProperty('--color',def(s.other)[3]);
     status('Found someone!','Checking that sound reaches both of you…');
     s.pairing=s.keys.pair(d.pub);
   }
   const cipher=await s.pairing;
   if(s!==session)return;
   s.cipher=cipher;
   if(d.server>=s.latest){
     s.latest=d.server;s.heard=d.heard;
     if(s.otherMuted!==d.muted&&s.live)txt('detail',d.muted?'Your stranger is muted.':'You’re talking to '+def(s.other)[1]+'. Say hi!');
     s.otherMuted=d.muted;
     if(d.cue){message('cue',prompts[d.cue-1]);s.lastCue=d.cue}
     setClip(s,d.clip,d.enabled);
   }
   for(const pkt of d.frames.sort((a,b)=>a.n-b.n)){
     if(pkt.n<=s.ack)continue;
     const audio=await cipher.open(pkt.data,pkt.n);
     if(s!==session)return;
     s.ack=pkt.n;s.lastAudio=Date.now();s.remote=true;
     s.node.port.postMessage({audio});
   }
   connected(s);
 }
 async function ping(s,audio){
   if(s!==session||s.flight>=4||(s.pairing&&!s.cipher))return;
   s.flight++;
   try{
     const seq=audio?++s.seq:0,frame=audio?await s.cipher.seal(audio,seq):undefined;
     if(s!==session)return;
     const cue=s.nextCue||0;s.nextCue=0;
     const response=await api('pulse',{id:s.id,seq,frame,ack:s.ack,cue,muted:s.muted,heard:!!s.remote},4800);
     if(s!==session)return;
     s.contact=Date.now();if(s.networkWarn){show('warning',false);s.networkWarn=false}
     s.chain=s.chain.then(()=>incoming(s,response)).catch(()=>end(s,'The audio could not be verified. Please start a fresh call.'));
     await s.chain;
   }catch(e){
     if(s!==session)return;
     if(e.status>=400&&e.status<500)end(s,friendly(e));
     else if(Date.now()-s.contact>1800){message('warning','Restoring the connection…');s.networkWarn=true}
   }finally{s.flight--}
 }
 function watch(s){
   if(session!==s)return;
   const now=Date.now(),age=now-(s.liveAt||s.created);
   txt('timer',String(Math.floor(age/60000)).padStart(2,'0')+':'+String(Math.floor(age/1000)%60).padStart(2,'0'));
   if(!s.joined)return;
   if(now-s.contact>10500){end(s,'Connection lost. Check your network and try again.');return}
   if(s.recording&&(now-s.contact>1700||now-s.lastAudio>2100||now>s.recordUntil))clipCommand('stop');
   show('resume',s.ctx.state!=='running');
   if(s.live&&now-s.lastAudio>9000){end(s,'Audio stopped arriving. Try another call.');return}
   if(s.pairing&&!s.live&&now-s.pairAt>13500){end(s,'Sound could not reach both devices. Reopen the link in Safari or Chrome and try again.');return}
   if(!s.pairing){
     if(age>120000){end(s,'Nobody else is waiting right now. Share the link and try again.');return}
     if(now-s.lastPing>1100&&!s.flight){s.lastPing=now;ping(s)}
   }
 }
 bind('find',async()=>{
   if(session)return;
   if(!$('age').checked){message('error','Confirm you’re at least 18 and agree to the rules first.');$('age').focus();return}
   if(conf&&!conf.region&&conf.known){message('error','Calls are for people in Bangladesh. If you are there, switch off any VPN or try mobile data.');return}
   cancelPreview();
   const s=session={created:Date.now(),latest:0,contact:Date.now(),chain:Promise.resolve(),flight:0,lastPing:0,muted:false,seq:0,ack:0,ignored:new Set()};
   show('setup',false);show('room');show('liveTools',false);show('cue',false);show('error',false);
   txt('timer','00:00');txt('myChoice',def(v)[1]);$('me').innerHTML=sticker(v);$('me').style.setProperty('--color',def(v)[3]);txt('them','?');$('them').style.removeProperty('--color');
   $('flag').disabled=true;$('mute').disabled=true;muteLabel(s);status('Checking your microphone…','Allow microphone access to continue.');
   s.timeout=setTimeout(()=>end(s,'Microphone access timed out. Allow the mic and try again.'),25000);
   try{
     if(!conf)refresh();
     const [,,prefs]=await Promise.all([media(s,v),keys().then(k=>s.keys=k),ready]);
     if(s.stopped)return;
     if(!prefs)throw Error('Could not reach the call service. Please try again.');
     clearTimeout(s.timeout);
     $('mute').disabled=false;
     s.stream.getAudioTracks()[0].onended=()=>end(s,'Microphone disconnected. Check the mic and start again.');
     s.node.onprocessorerror=()=>end(s,'Voice effect stopped. Your mic has been closed.');
     s.node.port.onmessage=({data})=>{
       if(session!==s)return;
       if(s.remote&&!s.playing&&data.rendered){s.playing=true;connected(s)}
       const level=Math.max(data.peak,data.remote);
       all('#meter i').forEach((x,i)=>x.style.transform='scaleY('+Math.min(1.15,.22+level*(2+i%3))+')');
       if(s.recording&&Date.now()>s.recordAt&&!s.recOn){s.node.port.postMessage({record:true});s.recOn=true}
       if(!s.recording)s.recOn=false;
       if(s.recording&&data.rec&&Date.now()<s.recordUntil&&Date.now()-s.contact<1700&&s.blocks.length<450)s.blocks.push(data.rec);
       if(s.cipher&&s.joined)ping(s,s.muted?new Uint8Array(2400).fill(128):data.audio);
     };
     status('Finding a stranger…','Your voice effect is ready.');
     s.id=crypto.randomUUID();
     const d=await api('join',{id:s.id,pub:s.keys.pub,voice:v,adult:true});
     if(s.stopped){farewell(s);return}
     s.joined=true;s.contact=s.lastPing=Date.now();
     await incoming(s,d);if(!s.stopped)s.clock=setInterval(()=>watch(s),300);
   }catch(e){end(s,friendly(e))}
 });
 bind('resume',async()=>{const s=session;if(s){await s.ctx.resume();connected(s)}});
 bind('mute',()=>{const s=session;if(!s?.node)return;s.muted=!s.muted;s.stream.getTracks().forEach(t=>t.enabled=!s.muted);s.node.port.postMessage({mute:s.muted});muteLabel(s)});
 bind('leave',()=>end(session));
 bind('shuffle',()=>{if(!session?.live)return;let n;do{n=1+Math.floor(Math.random()*prompts.length)}while(n===session.lastCue);session.nextCue=n});
 bind('flag',()=>$('report').showModal());
 all('.reason').forEach(el=>el.onclick=async()=>{
   const s=session;if(!s)return;
   const task=api('flag',{id:s.id,reason:reasons[+el.dataset.reason]},6500,true);end(s,'',false);
   try{await task;toast('Reported and blocked. You left the call.')}catch{farewell(s);message('error','You left the call. The report could not be sent.')}
 });
 async function clipCommand(what){
   const s=session;if(!s?.live)return;
   const token=s.clip?.token;
   if(what==='stop'&&token){s.ignored.add(token);setClip(s,null,true)}
   try{
     const d=await api('clip',{what,token,id:s.id});
     if(session!==s)return;
     s.chain=s.chain.then(()=>incoming(s,d));await s.chain;
   }catch(e){if(what==='stop')end(s,'Recording stopped. Call ended because the network did not confirm the stop.');else toast(friendly(e))}
 }
 bind('ask',()=>clipCommand('ask'));bind('agree',()=>clipCommand('agree'));bind('stop',()=>clipCommand('stop'));
 window.addEventListener('pagehide',()=>{cancelPreview();end(session)});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&session?.recording)clipCommand('stop')});
})([["bird","Chatter Bird","Bright & squeaky","#d7f593"],["demon","Demon","Low & spooky","#ffcec9"],["gorilla","Gorilla","Deep & growly","#dccff9"],["robot","Robot","Buzzy & metallic","#c2e4fc"],["alien","Alien","Wobbly & strange","#b9eedf"],["squirrel","Squirrel","Tiny & speedy","#ffdfa2"]],["Sell me a single fuchka for 5,000 taka. You have 20 seconds.","Give a dramatic weather report from inside a rice cooker.","You are a mosquito. Apologize to Dhaka.","Sing your breakfast order like a love song.","Argue about which is better, biryani or kacchi. Switch sides halfway.","Explain a traffic jam to an alien in five words.","You both run a tea stall on the moon. Name it.","Narrate a cricket match between two pigeons.","Audition for the role of a very angry mango."],["Harassment or threats","Sexual behaviour","May be under 18","Asked for personal details","Spam or another issue"],function icon(key){
 const d={
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/>',
 off:'<path d="m2 2 20 20M9 9v3a3 3 0 0 0 5 2m1-5V5a3 3 0 0 0-5-2M5 10v2a7 7 0 0 0 12 5m2-4v-3m-7 9v3"/>',
 phone:'<path d="m4 3 3-1q2 0 3 6l-2 3q2 4 6 5l2-2q6 0 6 3l-1 3c-2 6-23-7-17-17Z"/>',
 leave:'<path d="M3 17c-5-2 0-9 9-9s14 7 9 9l-4-1-1-4q-4-1-8 0l-1 4Z"/>',
 wave:'<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
 play:'<path d="M6 4v16l14-8Z" fill="currentColor"/>',
 question:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9c0-4 6-4 6 0q0 1.6-2 2.5-1 .4-1 2M12 17h.01"/>',
 share:'<circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><circle cx="5" cy="12" r="3"/><path d="m8 10 7-4m-7 8 7 4"/>',
 check:'<path d="m5 12 5 5 9-10"/>',
 shield:'<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5Z"/><path d="m8 12 3 3 5-6"/>',
 flag:'<path d="M5 22V4c6-5 8 4 15-1v11c-7 5-10-4-15 1"/>',
 clip:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
 fun:'<path d="M3 4h3q3 0 6 8t6 8h3m-4-4 4 4-4 3M3 20h3q2 0 4-4m4-8q2-4 4-4h3m-4-3 4 3-4 4"/>',
 close:'<path d="m5 5 14 14M19 5 5 19"/>',
 lock:'<path d="M7 10V7a5 5 0 1 1 10 0v3m-5 5v2"/><rect x="4" y="10" width="16" height="12" rx="3"/>'
 };
 return '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+d[key]+'</svg>';
},function sticker(which,hero=false){
 const eye=(x,y,r=4.7)=>'<circle fill="#122820" stroke="none" cx="'+x+'" cy="'+y+'" r="'+r+'"/><circle fill="#fff" stroke="none" cx="'+(x+1.2)+'" cy="'+(y-1.7)+'" r="1.45"/>';
 const cheeks='<g fill="#ff8f80" opacity=".9" stroke="none"><ellipse cx="30" cy="74" rx="7" ry="3.6"/><ellipse cx="90" cy="74" rx="7" ry="3.6"/></g>';
 const mouth='<path d="M51 80q9 10 18 0" fill="none"/>';
 const faces={
 bird:`<path fill="#5cbcb7" d="M31 88Q9 98 9 78l10-5q-14-9-9-17l20 3"/><path fill="#64d5bb" d="M49 29Q29 6 41 7q12 1 18 13Q58 0 69 6q7 5-2 18Q104 25 104 67q11 18-3 30Q86 108 55 105 13 101 17 69q1-31 32-40Z"/><path fill="#e7ffdc" stroke="none" d="M27 87Q36 63 67 69q33-1 31 24-11 12-48 9-18-3-23-15"/><path fill="#30ad9b" d="M31 71Q40 73 45 88q-9 8-21-5"/><path d="M52 100l-4 7m30-7 6 7" stroke="#18362c"/><path d="M35 52q3-6 11-6m32 0q6 0 9 5" stroke-width="3" fill="none"/>${eye(45,61)}${eye(83,61)}<path fill="#ffb723" d="M52 72q12-13 24-1-6 15-14 14-7-3-10-13"/><path d="M54 73q10 2 21-2" fill="none" stroke-width="2.8"/>${cheeks}`,
 demon:`<path fill="#fa625e" d="M21 43Q7 31 20 7q4 19 19 18 22-8 42 0Q96 25 100 7q12 23-1 36l3 11 12-4q1 22-13 24Q95 105 60 105T19 74Q5 71 6 50l12 4Z"/><path fill="#ffdf8a" d="M21 43Q7 31 20 7q4 19 19 18Z M99 43q13-12 1-36-4 19-19 18Z"/><path d="m28 47 20 9m44-9-20 9" fill="none" stroke-width="6"/>${eye(41,64)}${eye(79,64)}<path fill="#3b2229" d="M34 75q24 7 52 0-4 21-26 21T34 75"/><path fill="white" d="m39 77 5 11 6-10m20 0 6 10 5-11"/><path d="M53 91q7-5 15 0" stroke="#fc9a9f" stroke-width="4"/>`,
 gorilla:`<g fill="#55546a"><circle cx="16" cy="65" r="12"/><circle cx="104" cy="65" r="12"/><path d="M13 69q1-45 35-50l-2-9 14 6 8-9 3 12q32 4 36 50l-8 23q-39 29-78 0Z"/></g><path fill="#abaac0" d="M37 75Q20 52 35 44q11-6 25 1 16-7 25-1 15 8-2 31 11 26-23 28-34-2-23-28"/><path d="M28 46q13-7 24 4m16 0q11-11 24-4" stroke-width="7" fill="none"/>${eye(42,58)}${eye(78,58)}<path fill="#292637" d="M46 72q14-19 28 0l-9 7H55Z"/><path fill="none" d="M49 89q12-1 22 0"/>`,
 robot:`<path d="M60 32V15"/><circle cx="60" cy="13" r="8" fill="#ff8077"/><rect x="4" y="47" width="112" height="34" rx="9" fill="#f6c454"/><rect x="14" y="27" width="92" height="74" rx="21" fill="#91c0f7"/><rect x="18" y="30" width="84" height="64" rx="19" stroke="none" fill="#e2f2fd"/><rect x="25" y="43" width="70" height="34" rx="13" fill="#183443"/><path d="M43 55v10m34-10v10" stroke="#85f7ee" stroke-width="8"/><path d="M49 87h22M60 83v7" stroke-width="3"/>`,
 alien:`<path d="m39 31-7-13m49 13 7-13"/><circle fill="#b4ed78" cx="31" cy="15" r="7"/><circle fill="#b4ed78" cx="89" cy="15" r="7"/><path fill="#a9e674" d="M60 23C6 23 3 60 25 83q23 26 35 26t35-26c22-23 19-60-35-60"/><path fill="#13372a" d="M48 75Q23 74 25 51q24 3 23 24Zm24 0q25-1 23-24-24 3-23 24Z"/><path stroke="#fff" stroke-width="3" d="m32 58 4 3m52-3-4 3"/>${mouth}<path stroke="none" fill="#dcffb3" d="M38 38q6-12 25-8-3 6-25 8"/>`,
 squirrel:`<path fill="#ea923f" d="M21 51Q5 17 18 9q19 0 27 18l12-1-7-12q12 0 18 12l7 1Q83 8 102 9q12 9-3 42 25 33-6 47-32 16-66 0Q-4 84 21 51Z"/><path fill="#fec9a1" d="M27 38Q16 6 36 29m57 9Q104 6 84 29"/><path fill="#fff2ce" stroke="none" d="M15 77q12-23 45-6 34-17 45 6-3 26-45 26-44-2-45-26"/>${eye(38,57,6)}${eye(82,57,6)}<path d="M52 68q8-3 16 0l-8 7Z" fill="#6b3a27"/><path d="M53 84v11h14V84" fill="white"/><path fill="none" d="M39 79q7 11 21 1 14 10 21-1m-21-4v5"/>`
 };
 const headset=hero?'<path d="M14 62C3 1 107-1 105 61" fill="none" stroke-width="10"/><path d="M14 62C3 1 107-1 105 61" fill="none" stroke="#555d65" stroke-width="4"/><g fill="#34464a"><rect x="6" y="50" width="20" height="33" rx="8" transform="rotate(-10 16 67)"/><rect x="99" y="47" width="14" height="32" rx="7" transform="rotate(10 106 63)"/></g><path d="M13 59l2 12" stroke="#dbff8b" stroke-width="3.4"/><path fill="none" d="M109 74q-2 21-23 17" stroke-width="3"/><rect fill="#34464a" x="78" y="87" width="11" height="7" rx="3"/>':'';
 return '<svg viewBox="0 0 120 120" aria-hidden="true" class="sticker" fill="none" stroke="#152b24" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'+faces[which]+headset+'</svg>';
},function transport(){
 const encode=u=>btoa(String.fromCharCode(...u));
 const decode=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
 const keySpec={name:'ECDH',namedCurve:'P-256'};
 async function keys(){
   const keys=await crypto.subtle.generateKey(keySpec,false,['deriveKey']);
   const pub=encode(new Uint8Array(await crypto.subtle.exportKey('raw',keys.publicKey)));
   return {pub,async pair(theirPub){
     if(theirPub===pub)throw Error('Could not establish a private call.');
     const other=await crypto.subtle.importKey('raw',decode(theirPub),keySpec,false,[]);
     const key=await crypto.subtle.deriveKey({name:'ECDH',public:other},keys.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
     const params=(iv,n,sender)=>({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(sender+':'+n)});
     return {
       async seal(bytes,n){
         const iv=crypto.getRandomValues(new Uint8Array(12));
         const data=await crypto.subtle.encrypt(params(iv,n,pub),key,bytes);
         return encode(new Uint8Array([...iv,...new Uint8Array(data)]));
       },
       async open(data,n){
         const raw=decode(data);
         const a=await crypto.subtle.decrypt(params(raw.slice(0,12),n,theirPub),key,raw.slice(12));
         if(a.byteLength!==2400)throw Error('Invalid audio frame.');
         return new Uint8Array(a);
       }
     }
   }};
 }
 function wave(blocks){
   const data=new ArrayBuffer(44+blocks.length*4800),v=new DataView(data);
   const label=(offset,x)=>[...x].forEach((c,i)=>v.setUint8(offset+i,c.charCodeAt(0)));
   label(0,'RIFF');v.setUint32(4,data.byteLength-8,true);label(8,'WAVEfmt ');
   v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
   v.setUint32(24,12000,true);v.setUint32(28,24000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
   label(36,'data');v.setUint32(40,data.byteLength-44,true);
   let pos=44;
   for(const block of blocks)for(const sample of block){v.setInt16(pos,sample,true);pos+=2}
   return new Blob([data],{type:'audio/wav'});
 }
 return {keys,wave};
});