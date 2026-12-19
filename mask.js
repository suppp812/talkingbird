(function worklet(){
 const shapes={
    bird:[1.55,0.018,6],demon:[0.62,0.025,11],gorilla:[0.748,0.046,19],
    robot:[1.16,0,0],alien:[1.28,0.16,4.1],squirrel:[1.87,0.028,8]
 };
 const compress=x=>Math.round(Math.sign(x)*Math.log1p(Math.min(1,Math.abs(x))*255)*22.902784 +128);
 const expand=y=>Math.sign(y-128)*Math.expm1(Math.abs(y-128)/22.902784)/255;
 class Voice extends AudioWorkletProcessor{
  constructor(options){
   super(); this.voice=options.processorOptions.voice;
   this.shape=shapes[this.voice]; if(!this.shape) throw Error('Missing effect');
   this.ring=new Float32Array(16384);this.i=0;this.phase=0;this.window=Math.round(sampleRate*0.048);
   this.step=12000/sampleRate; this.rate=0; this.sum=0;this.count=0;this.n=0;
   this.pcm=new Uint8Array(2400);this.rec=new Int16Array(2400);this.record=false;
   this.q=[];this.at=0;this.play=false;this.mute=false;this.peak=0;this.remote=0;
   this.port.onmessage=({data:d})=>{
    if(d.audio&&d.audio.length===2400){
      const buf=new Float32Array(2401);
      for(let j=0;j<2400;j++)buf[j]=expand(d.audio[j]);
      buf[2400]=buf[2399];this.q.push(buf);
      if(this.q.length>5){this.q.splice(0,this.q.length-3);this.at=0}
      if(this.q.length>1||d.preview)this.play=true;
    }
    if('mute' in d){this.mute=d.mute;if(d.mute){this.ring.fill(0);this.pcm.fill(128);this.sum=0}}
    if('record' in d&&d.record!==this.record){this.record=d.record;this.rec.fill(0)}
    if(d.clear){this.q=[];this.play=false;this.at=0}
   };
  }
  read(p){
   const x=16384+(this.i&16383)-64-this.window*p, k=x|0, f=x-k;
   return this.ring[k&16383]*(1-f)+this.ring[(k+1)&16383]*f;
  }
  process(inputs,outputs){
    const input=inputs[0][0],out=outputs[0][0], shape=this.shape;
    for(let j=0;j<out.length;j++){
      const t=this.i/sampleRate,pi2=Math.PI*2;
      this.ring[this.i&16383]=this.mute?0:input?.[j]||0;
      const p=this.phase, alt=p<0.5?p+0.5:p-0.5, w=0.5-0.5*Math.cos(pi2*p);
      let y=w*this.read(p)+(1-w)*this.read(alt);
      this.phase=(p+(1-shape[0]-shape[1]*Math.sin(pi2*shape[2]*t))/this.window+1)%1;
      if(this.voice==='robot')y*=1.55*Math.sin(pi2*64*t);
      if(this.voice==='demon')y=Math.tanh(y*2.1)*(0.78+0.2*Math.cos(pi2*35*t));
      if(this.voice==='gorilla')y=Math.tanh(y*1.7)*(0.86+0.14*Math.sin(pi2*24*t));
      y=this.mute?0:Math.tanh(y*1.36);
      this.i++;this.peak=Math.max(this.peak,Math.abs(y));
      let z=0;
      if(this.play && this.q.length){
        const m=this.at|0,f=this.at-m, a=this.q[0];
        z=a[m]*(1-f)+a[m+1]*f;this.rendered=true;
        this.at+=this.step*(this.q.length>3?1.035:1);
        if(this.at>=2400){this.at-=2400;this.q.shift();if(!this.q.length)this.play=false}
      }
      // This is the only path to speakers. Microphone input is never monitored directly.
      out[j]=z;this.remote=Math.max(this.remote,Math.abs(z));
      this.sum+=y;this.count++; this.rate+=this.step;
      if(this.rate>=1){
        this.rate--; const v=this.sum/this.count;
        this.pcm[this.n]=compress(v);this.sum=0;this.count=0;
        if(this.record)this.rec[this.n]=Math.round(Math.max(-1,Math.min(1,(v+z)*0.65))*32767);
        if(++this.n===2400){
          let d={audio:this.pcm,peak:this.peak,remote:this.remote,rendered:!!this.rendered};
          if(this.record){d.rec=this.rec;this.rec=new Int16Array(2400)}
          this.port.postMessage(d);this.pcm=new Uint8Array(2400);this.n=0;this.peak=0;this.remote=0;
        }
      }
    }
    return true;
  }
 }
 registerProcessor('talking-bird',Voice);
})();