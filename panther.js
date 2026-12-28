/* DART Meadow Studio: the Blue Panther (v3 — 120k seamless solid-shell volumetric particle cloud).
   Fetches the pre-sculpted 3D volumetric particle cloud (forms/panther.bin?v=11) with seamless
   continuous solid-shell bone weights and skins it on the GPU to a 34-bone hierarchical quadruped rig:
   pelvis, spine, neck, head, jaw, twin ears, 4 IK legs with paws/toes, and a 7-joint S-curve tail.
   Includes Web Audio API big-cat growl/snarl/chuff vocal synthesis synced to interactive click reactions.
   Strictly isolated on its own #panther WebGL2 canvas; #stage and bird.js are untouched. */
(function(){
'use strict';
if(window.__dmPanther)return;window.__dmPanther=true;

var REDUCED=matchMedia('(prefers-reduced-motion:reduce)').matches;
var cv=document.createElement('canvas');
cv.id='panther';cv.setAttribute('aria-hidden','true');
cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:block';
document.body.appendChild(cv);

var gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:true,powerPreference:'high-performance'});
if(!gl){cv.remove();return}

/* ---------------- skeleton ---------------- */
var B={
  pelvis:0,lumbar:1,rib:2,chest:3,neck:4,head:5,jaw:6,earN:7,earF:8,
  tail0:9,tail1:10,tail2:11,tail3:12,tail4:13,tail5:14,tail6:15,
  FNs:16,FNu:17,FNf:18,FNp:19,
  FFs:20,FFu:21,FFf:22,FFp:23,
  RNh:24,RNt:25,RNs:26,RNk:27,RNp:28,
  RFh:29,RFt:30,RFs:31,RFk:32,RFp:33
};
var NB=34;
var parent=[-1,0,1,2,3,4,5,5,5, 0,9,10,11,12,13,14, 3,16,17,18, 3,20,21,22, 0,24,25,26,27, 0,29,30,31,32];
var rest=new Float32Array(NB*3);

var LEGS=[
  {ids:[B.FNs,B.FNu,B.FNf,B.FNp],front:true,near:true,phase:0.0,cx:0.60,stride:0.38,liftH:0.13},
  {ids:[B.FFs,B.FFu,B.FFf,B.FFp],front:true,near:false,phase:0.5,cx:0.52,stride:0.36,liftH:0.13},
  {ids:[B.RNh,B.RNt,B.RNs,B.RNk,B.RNp],front:false,near:true,phase:0.25,cx:-0.86,stride:0.36,liftH:0.12},
  {ids:[B.RFh,B.RFt,B.RFs,B.RFk,B.RFp],front:false,near:false,phase:0.75,cx:-0.78,stride:0.35,liftH:0.12}
];

var lq=new Float32Array(NB*4);
var wq=new Float32Array(NB*4);
var wp=new Float32Array(NB*3);
function qid(i){lq[i*4]=0;lq[i*4+1]=0;lq[i*4+2]=0;lq[i*4+3]=1}
function qsetEuler(i,yaw,pitch){
  var hy=yaw*0.5,hp=pitch*0.5;
  var cy=Math.cos(hy),sy=Math.sin(hy),cp=Math.cos(hp),sp=Math.sin(hp);
  lq[i*4]=sy*sp;
  lq[i*4+1]=sy*cp;
  lq[i*4+2]=cy*sp;
  lq[i*4+3]=cy*cp;
}
function qmul(ax,ay,az,aw,bx,by,bz,bw,o,oi){
  o[oi]=aw*bx+ax*bw+ay*bz-az*by;
  o[oi+1]=aw*by-ax*bz+ay*bw+az*bx;
  o[oi+2]=aw*bz+ax*by-ay*bx+az*bw;
  o[oi+3]=aw*bw-ax*bx-ay*by-az*bz;
}
function qrot(q,qi,x,y,z,o){
  var qx=q[qi],qy=q[qi+1],qz=q[qi+2],qw=q[qi+3];
  var tx=2*(qy*z-qz*y),ty=2*(qz*x-qx*z),tz=2*(qx*y-qy*x);
  o[0]=x+qw*tx+(qy*tz-qz*ty);
  o[1]=y+qw*ty+(qz*tx-qx*tz);
  o[2]=z+qw*tz+(qx*ty-qy*tx);
}
var tmpv=[0,0,0];
function fk(rootX,rootY,rootZ){
  for(var i=0;i<NB;i++){
    var p=parent[i];
    if(p<0){
      wq[i*4]=lq[i*4];wq[i*4+1]=lq[i*4+1];wq[i*4+2]=lq[i*4+2];wq[i*4+3]=lq[i*4+3];
      wp[i*3]=rootX;wp[i*3+1]=rootY;wp[i*3+2]=rootZ;
    }else{
      qmul(wq[p*4],wq[p*4+1],wq[p*4+2],wq[p*4+3],lq[i*4],lq[i*4+1],lq[i*4+2],lq[i*4+3],wq,i*4);
      var dx=rest[i*3]-rest[p*3],dy=rest[i*3+1]-rest[p*3+1],dz=rest[i*3+2]-rest[p*3+2];
      qrot(wq,p*4,dx,dy,dz,tmpv);
      wp[i*3]=wp[p*3]+tmpv[0];wp[i*3+1]=wp[p*3+1]+tmpv[1];wp[i*3+2]=wp[p*3+2]+tmpv[2];
    }
  }
}
var skin=new Float32Array(NB*16);
function buildSkin(){
  for(var i=0;i<NB;i++){
    var x=wq[i*4],y=wq[i*4+1],z=wq[i*4+2],w=wq[i*4+3];
    var xx=x*x,yy=y*y,zz=z*z,xy=x*y,xz=x*z,yz=y*z,wx=w*x,wy=w*y,wz=w*z;
    var m00=1-2*(yy+zz),m01=2*(xy-wz),m02=2*(xz+wy);
    var m10=2*(xy+wz),m11=1-2*(xx+zz),m12=2*(yz-wx);
    var m20=2*(xz-wy),m21=2*(yz+wx),m22=1-2*(xx+yy);
    var rx=rest[i*3],ry=rest[i*3+1],rz=rest[i*3+2];
    var tx=wp[i*3]-(m00*rx+m01*ry+m02*rz);
    var ty=wp[i*3+1]-(m10*rx+m11*ry+m12*rz);
    var tz=wp[i*3+2]-(m20*rx+m21*ry+m22*rz);
    var o=i*16;
    skin[o]=m00;skin[o+1]=m10;skin[o+2]=m20;skin[o+3]=0;
    skin[o+4]=m01;skin[o+5]=m11;skin[o+6]=m21;skin[o+7]=0;
    skin[o+8]=m02;skin[o+9]=m12;skin[o+10]=m22;skin[o+11]=0;
    skin[o+12]=tx;skin[o+13]=ty;skin[o+14]=tz;skin[o+15]=1;
  }
}

/* ---------------- shaders ---------------- */
var VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec3 aC;
layout(location=3) in vec2 aB;
layout(location=4) in float aW;
layout(location=5) in float aS;
uniform mat4 uBone[34];
uniform float uScaleP;
uniform vec2 uView;
uniform vec2 uOrg;
uniform float uScale;
uniform float uFace;
uniform float uYaw;
uniform float uPx;
uniform float uTime;
uniform float uFlare;
uniform float uAlpha;
out vec3 vC;out float vA;
void main(){
  vec3 pos=aP*uScaleP;
  int b0=int(aB.x+0.5),b1=int(aB.y+0.5);
  vec3 p0=(uBone[b0]*vec4(pos,1.)).xyz;
  vec3 p1=(uBone[b1]*vec4(pos,1.)).xyz;
  vec3 p=mix(p1,p0,aW);
  vec3 n0=mat3(uBone[b0])*aN;
  vec3 n1=mat3(uBone[b1])*aN;
  vec3 n=normalize(mix(n1,n0,aW)+1e-4);
  float cy=cos(uYaw),sy=sin(uYaw);
  float x2=p.x*cy+p.z*sy;
  float z2=-p.x*sy+p.z*cy;
  float nx=n.x*cy+n.z*sy;
  float nz=-n.x*sy+n.z*cy;
  float sx=uOrg.x+uFace*x2*uScale;
  float syy=uOrg.y-p.y*uScale;
  float ndcZ=clamp(-z2*0.42,-0.95,0.95);
  gl_Position=vec4(sx/uView.x*2.-1.,1.-syy/uView.y*2.,ndcZ,1.);
  float rim=pow(1.-abs(nz),2.4);
  float lit=clamp(nx*-0.20+n.y*0.52+nz*0.58,0.,1.);
  float luma=dot(aC,vec3(0.21,0.72,0.07));
  vec3 col=aC*(0.78+0.42*lit)+vec3(0.14,0.68,1.0)*rim*0.24*smoothstep(0.06,0.35,luma);
  float seed=fract(sin(dot(pos.xy,vec2(127.1,311.7)))*43758.5453);
  float tw=1.+0.07*sin(uTime*(1.8+2.4*seed)+seed*50.);
  col*=tw;
  col+=vec3(0.18,0.65,1.0)*uFlare*(0.30+0.70*rim);
  float depthFade=mix(0.76,1.0,smoothstep(-0.32,0.18,z2));
  vC=col;
  vA=uAlpha*depthFade;
  gl_PointSize=clamp(uPx*(0.62+0.88*aS)*(1.0+0.18*rim),1.0,uPx*2.15);
}`;

var FS=`#version 300 es
precision mediump float;in vec3 vC;in float vA;out vec4 o;
void main(){
  vec2 d=gl_PointCoord-.5;float r=length(d);
  float a=vA*smoothstep(.5,.18,r);
  if(a<0.08)discard;
  o=vec4(vC*a,a*0.92);
}`;

function compile(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o}
var prog=gl.createProgram();
try{
  gl.attachShader(prog,compile(gl.VERTEX_SHADER,VS));
  gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,FS));
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
}catch(e){console.warn('panther',e);cv.remove();return}

var U={};
var nu=gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);
for(var ui=0;ui<nu;ui++){var un=gl.getActiveUniform(prog,ui).name.replace('[0]','');U[un]=gl.getUniformLocation(prog,un)}

var vao=gl.createVertexArray();
var ready=false,TOTAL=0,COUNT=0,SCALE_P=2.0;
var mobile=innerWidth<=820;

var W=1,H=1,dpr=1;
function resize(){
  mobile=innerWidth<=820;
  dpr=Math.min(devicePixelRatio||1,mobile?1.5:2);
  W=innerWidth;H=innerHeight;
  cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  gl.viewport(0,0,cv.width,cv.height);
  if(TOTAL)COUNT=mobile?Math.min(TOTAL,52000):TOTAL;
  perchesDirty=true;
}
addEventListener('resize',resize);
addEventListener('scroll',function(){perchesDirty=true;},{passive:true});
resize();

gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);

/* Fetch binary cloud (v11: seamless solid-shell weights) */
var binUrl='/forms/panther.bin?v=11';
fetch(binUrl).then(function(r){if(!r.ok)throw new Error('panther.bin '+r.status);return r.arrayBuffer()}).then(function(buf){
  var dv=new DataView(buf);
  var magic=dv.getUint32(0,true);
  if(magic!==0x504E5448)throw new Error('bad panther magic');
  TOTAL=dv.getUint32(4,true);
  SCALE_P=dv.getFloat32(8,true);
  var restOff=16;
  for(var i=0;i<NB*3;i++)rest[i]=dv.getFloat32(restOff+i*4,true);
  var dataOff=restOff+NB*3*4;
  var vertBytes=new Uint8Array(buf,dataOff,TOTAL*16);

  gl.bindVertexArray(vao);
  var vbo=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,vertBytes,gl.STATIC_DRAW);
  var S=16;
  gl.vertexAttribPointer(0,3,gl.SHORT,true,S,0);gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(1,3,gl.BYTE,true,S,6);gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(2,3,gl.UNSIGNED_BYTE,true,S,9);gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(3,2,gl.UNSIGNED_BYTE,false,S,12);gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(4,1,gl.UNSIGNED_BYTE,true,S,14);gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(5,1,gl.UNSIGNED_BYTE,true,S,15);gl.enableVertexAttribArray(5);
  gl.bindVertexArray(null);

  COUNT=mobile?Math.min(TOTAL,52000):TOTAL;
  ready=true;
  if(!run)run=requestAnimationFrame(frame);
}).catch(function(e){console.warn('panther load',e);cv.remove()});

/* ---------------- Web Audio API big-cat vocal synthesizer ---------------- */
var audioCtx=null,noiseBuf=null,satCurve=null;
var lastSound={kind:null,count:0,ctxState:'uninitialized'};

function ensureAudio(){
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  if(!audioCtx){
    audioCtx=new AC();
    var sr=audioCtx.sampleRate;
    var len=sr*2;
    noiseBuf=audioCtx.createBuffer(1,len,sr);
    var ch=noiseBuf.getChannelData(0);
    var b0=0,b1=0,b2=0;
    for(var i=0;i<len;i++){
      var w=Math.random()*2-1;
      /* Pink-tilted organic breath noise */
      b0=0.997*b0+w*0.029;
      b1=0.985*b1+w*0.032;
      b2=0.950*b2+w*0.048;
      ch[i]=clamp((b0+b1+b2+w*0.18)*1.6,-1,1);
    }
    satCurve=new Float32Array(1024);
    for(var k=0;k<1024;k++){
      var x=k/512-1;
      satCurve[k]=Math.tanh(2.4*x);
    }
  }
  if(audioCtx.state==='suspended'){
    try{audioCtx.resume().catch(function(){});}catch(e){}
  }
  return audioCtx;
}

function playVocal(kind){
  try{
    var ctx=ensureAudio();
    if(!ctx)return;
    var now=ctx.currentTime+0.01;
    var master=ctx.createGain();
    var comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-14;comp.knee.value=12;comp.ratio.value=6;comp.attack.value=0.005;comp.release.value=0.14;
    var shaper=ctx.createWaveShaper();
    shaper.curve=satCurve;shaper.oversample='2x';
    master.gain.value=0.40;
    shaper.connect(comp);comp.connect(master);master.connect(ctx.destination);

    if(kind==='growl'){
      /* 1. Deep chesty guttural panther growl/rumble (55-95Hz glottal pulse + 28-34Hz flutter AM + 180/480/1100Hz formants + chest breath) */
      var dur=1.42;
      var env=ctx.createGain();
      env.gain.setValueAtTime(0.001,now);
      env.gain.linearRampToValueAtTime(0.95,now+0.14);
      env.gain.setValueAtTime(0.90,now+0.55);
      env.gain.exponentialRampToValueAtTime(0.001,now+dur);

      /* Vocal-fold flutter AM (28-33 Hz) */
      var flutterGain=ctx.createGain();
      flutterGain.gain.value=0.68;
      var lfo=ctx.createOscillator();
      lfo.type='sine';
      lfo.frequency.setValueAtTime(32,now);
      lfo.frequency.linearRampToValueAtTime(24,now+dur);
      var lfoAmt=ctx.createGain();
      lfoAmt.gain.value=0.34;
      lfo.connect(lfoAmt);lfoAmt.connect(flutterGain.gain);

      /* Dual detuned glottal sawtooth + sub chest fundamental */
      var o1=ctx.createOscillator();o1.type='sawtooth';
      o1.frequency.setValueAtTime(84,now);
      o1.frequency.exponentialRampToValueAtTime(62,now+0.55);
      o1.frequency.exponentialRampToValueAtTime(52,now+dur);

      var o2=ctx.createOscillator();o2.type='sawtooth';
      o2.frequency.setValueAtTime(87.5,now);
      o2.frequency.exponentialRampToValueAtTime(64.5,now+0.55);
      o2.frequency.exponentialRampToValueAtTime(54,now+dur);

      var sub=ctx.createOscillator();sub.type='triangle';
      sub.frequency.setValueAtTime(42,now);
      sub.frequency.exponentialRampToValueAtTime(28,now+dur);
      var subG=ctx.createGain();subG.gain.value=0.45;
      sub.connect(subG);subG.connect(flutterGain);

      var glotMix=ctx.createGain();glotMix.gain.value=0.55;
      o1.connect(glotMix);o2.connect(glotMix);glotMix.connect(flutterGain);

      /* 3 resonant throat formant bandpass filters */
      var formants=[[180,3.2,0.85],[480,4.0,0.60],[1100,3.5,0.32]];
      for(var fi=0;fi<formants.length;fi++){
        var bp=ctx.createBiquadFilter();
        bp.type='bandpass';
        bp.frequency.setValueAtTime(formants[fi][0]*1.08,now);
        bp.frequency.exponentialRampToValueAtTime(formants[fi][0]*0.86,now+dur);
        bp.Q.value=formants[fi][1];
        var fg=ctx.createGain();fg.gain.value=formants[fi][2];
        flutterGain.connect(bp);bp.connect(fg);fg.connect(env);
      }

      /* Breathy chest air noise */
      var ns=ctx.createBufferSource();ns.buffer=noiseBuf;ns.loop=true;
      var nbp=ctx.createBiquadFilter();nbp.type='bandpass';
      nbp.frequency.setValueAtTime(620,now);nbp.frequency.exponentialRampToValueAtTime(290,now+dur);
      nbp.Q.value=1.8;
      var ng=ctx.createGain();ng.gain.value=0.42;
      ns.connect(nbp);nbp.connect(ng);ng.connect(env);

      env.connect(shaper);
      o1.start(now);o2.start(now);sub.start(now);lfo.start(now);ns.start(now);
      o1.stop(now+dur+0.05);o2.stop(now+dur+0.05);sub.stop(now+dur+0.05);lfo.stop(now+dur+0.05);ns.stop(now+dur+0.05);
    }else if(kind==='snarl'){
      /* 2. Sharp aggressive big-cat snarl/hiss timed to canine flash */
      var durS=1.08;
      var envS=ctx.createGain();
      envS.gain.setValueAtTime(0.001,now);
      envS.gain.linearRampToValueAtTime(1.0,now+0.06);
      envS.gain.exponentialRampToValueAtTime(0.45,now+0.42);
      envS.gain.exponentialRampToValueAtTime(0.001,now+durS);

      /* Raspy breath burst through upper formants 950-2400Hz with 36Hz rasp AM */
      var nsS=ctx.createBufferSource();nsS.buffer=noiseBuf;nsS.loop=true;
      var raspG=ctx.createGain();raspG.gain.value=0.72;
      var raspLfo=ctx.createOscillator();raspLfo.type='sawtooth';raspLfo.frequency.value=36;
      var raspAmt=ctx.createGain();raspAmt.gain.value=0.28;
      raspLfo.connect(raspAmt);raspAmt.connect(raspG.gain);
      nsS.connect(raspG);

      var uForm=[[1100,2.8,0.72],[2350,2.4,0.52]];
      for(var ui=0;ui<uForm.length;ui++){
        var ubp=ctx.createBiquadFilter();ubp.type='bandpass';
        ubp.frequency.setValueAtTime(uForm[ui][0],now);
        ubp.frequency.exponentialRampToValueAtTime(uForm[ui][0]*0.75,now+durS);
        ubp.Q.value=uForm[ui][1];
        var ug=ctx.createGain();ug.gain.value=uForm[ui][2];
        raspG.connect(ubp);ubp.connect(ug);ug.connect(envS);
      }

      /* Gritty low growl undertone */
      var lo=ctx.createOscillator();lo.type='sawtooth';
      lo.frequency.setValueAtTime(98,now);
      lo.frequency.exponentialRampToValueAtTime(58,now+durS);
      var lbp=ctx.createBiquadFilter();lbp.type='bandpass';lbp.frequency.value=340;lbp.Q.value=2.4;
      var lg=ctx.createGain();lg.gain.value=0.58;
      lo.connect(lbp);lbp.connect(lg);lg.connect(envS);

      envS.connect(shaper);
      nsS.start(now);raspLfo.start(now);lo.start(now);
      nsS.stop(now+durS+0.05);raspLfo.stop(now+durS+0.05);lo.stop(now+durS+0.05);
    }else{
      /* 3. Low playful big-cat huff / chuff (two-pulse prusten) */
      for(var p=0;p<2;p++){
        var t0=now+p*0.21;
        var pDur=0.22;
        var pe=ctx.createGain();
        pe.gain.setValueAtTime(0.001,t0);
        pe.gain.linearRampToValueAtTime(0.75,t0+0.035);
        pe.gain.exponentialRampToValueAtTime(0.001,t0+pDur);

        var pn=ctx.createBufferSource();pn.buffer=noiseBuf;pn.loop=true;
        var pbp=ctx.createBiquadFilter();pbp.type='bandpass';
        pbp.frequency.setValueAtTime(520-p*80,t0);
        pbp.frequency.exponentialRampToValueAtTime(210,t0+pDur);
        pbp.Q.value=2.0;
        var po=ctx.createOscillator();po.type='triangle';
        po.frequency.setValueAtTime(102-p*14,t0);
        po.frequency.exponentialRampToValueAtTime(62,t0+pDur);
        var pog=ctx.createGain();pog.gain.value=0.40;

        pn.connect(pbp);pbp.connect(pe);
        po.connect(pog);pog.connect(pe);
        pe.connect(shaper);
        pn.start(t0);po.start(t0);
        pn.stop(t0+pDur+0.04);po.stop(t0+pDur+0.04);
      }
    }
    lastSound={kind:kind,count:lastSound.count+1,ctxState:ctx.state};
  }catch(e){
    /* Never break animation or log noisy errors if audio is unavailable */
  }
}

/* ---------------- helpers ---------------- */
function clamp(v,a,b){return v<a?a:(v>b?b:v)}
function lerp(a,b,t){return a+(b-a)*t}
function smoothstep(t){t=clamp(t,0,1);return t*t*(3-2*t)}

/* ---------------- pose / IK ---------------- */
var BASE_YAW=0.24;
var pose={
  rootY:0.77,pitch:0,spineArch:0,spineCurve:0,
  lie:0,sit:0,rear:0,
  headYaw:0,headPitch:0,jaw:0,ear:0,
  tailAmp:0.10,tailSpd:1.6,tailCurl:0,tailLift:0,whip:0,
  yaw:BASE_YAW
};
var feet=[
  {x:0.88,y:0.04,lift:0},
  {x:0.26,y:0.05,lift:0},
  {x:-1.05,y:0.05,lift:0},
  {x:-0.68,y:0.05,lift:0}
];
var allowLowFeet=false;

function fabrik(pts,target,front){
  var n=pts.length-1;
  var lens=[];
  for(var i=0;i<n;i++)lens.push(Math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]));
  var root=[pts[0][0],pts[0][1]];
  if(n>=2){
    if(front){pts[1][0]-=0.025;}
    else{pts[1][0]+=0.03;if(n>=3)pts[2][0]-=0.03;}
  }
  for(var it=0;it<8;it++){
    pts[n][0]=target[0];pts[n][1]=target[1];
    for(var i=n-1;i>=0;i--){
      var dx=pts[i][0]-pts[i+1][0],dy=pts[i][1]-pts[i+1][1],d=Math.hypot(dx,dy)||1e-5;
      pts[i][0]=pts[i+1][0]+dx/d*lens[i];
      pts[i][1]=pts[i+1][1]+dy/d*lens[i];
    }
    pts[0][0]=root[0];pts[0][1]=root[1];
    for(var j=0;j<n;j++){
      var ex=pts[j+1][0]-pts[j][0],ey=pts[j+1][1]-pts[j][1],e=Math.hypot(ex,ey)||1e-5;
      pts[j+1][0]=pts[j][0]+ex/e*lens[j];
      pts[j+1][1]=pts[j][1]+ey/e*lens[j];
    }
  }
}

function solveLegs(){
  var minJointY=allowLowFeet?-0.85:0.045;
  var minFootY=allowLowFeet?-0.90:0.025;
  var maxY=pose.lie>0.3?(wp[B.pelvis*3+1]+0.08):(pose.rear>0.1?2.65:2.1);
  for(var L=0;L<4;L++){
    var leg=LEGS[L];
    var ids=leg.ids;
    var pts=ids.map(function(id){return [wp[id*3],wp[id*3+1]]});
    var tgt=[feet[L].x,feet[L].y+feet[L].lift];
    fabrik(pts,tgt,leg.front);
    for(var c=1;c<pts.length-1;c++){
      if(pts[c][1]<minJointY)pts[c][1]=minJointY;
      if(pts[c][1]>maxY)pts[c][1]=maxY;
    }
    if(pts[pts.length-1][1]<minFootY)pts[pts.length-1][1]=minFootY;
    for(var k=0;k<ids.length-1;k++){
      var par=parent[ids[k]];
      var pAng=2*Math.atan2(wq[par*4+2],wq[par*4+3]);
      var rx=rest[ids[k+1]*3]-rest[ids[k]*3],ry=rest[ids[k+1]*3+1]-rest[ids[k]*3+1];
      var want=Math.atan2(pts[k+1][1]-pts[k][1],pts[k+1][0]-pts[k][0])-Math.atan2(ry,rx);
      var diff=want-pAng;
      while(diff>Math.PI)diff-=Math.PI*2;
      while(diff<-Math.PI)diff+=Math.PI*2;
      qsetEuler(ids[k],0,diff);
      fk(wp[0],wp[1],wp[2]);
    }
    qid(ids[ids.length-1]);
  }
}

var time=0;
var manualPose=false;
function applyPose(){
  for(var i=0;i<NB;i++)qid(i);
  var lie=pose.lie,sit=pose.sit,rear=pose.rear;
  var arch=pose.spineArch,curve=pose.spineCurve;
  qsetEuler(B.pelvis,curve*0.14,pose.pitch-lie*0.05+sit*0.44+rear*0.86);
  qsetEuler(B.lumbar,curve*0.24,lie*0.03-sit*0.08+rear*0.16+arch*0.55+Math.sin(time*1.5)*0.010);
  qsetEuler(B.rib,curve*0.26,lie*0.03-sit*0.08+rear*0.14+arch*0.45);
  qsetEuler(B.chest,curve*0.22,lie*0.07-sit*0.10+rear*0.08-arch*0.25);
  qsetEuler(B.neck,curve*0.20,pose.headPitch*0.34+lie*0.10-sit*0.10-rear*0.22);
  qsetEuler(B.head,pose.headYaw+curve*0.18,pose.headPitch*0.72-rear*0.18);
  qsetEuler(B.jaw,0,-pose.jaw*0.50);
  qsetEuler(B.earN,0,-pose.ear*0.45+Math.sin(time*2.3)*0.03);
  qsetEuler(B.earF,0,-pose.ear*0.45+Math.sin(time*2.1+1)*0.03);
  for(var t=0;t<7;t++){
    var ph=time*pose.tailSpd-t*0.65;
    var amp=pose.tailAmp*(0.35+t*0.10);
    var flick=t>4?Math.sin(time*3.2+t)*0.06:0;
    var whip=pose.whip*Math.sin(time*14-t*0.85)*(0.12+t*0.07);
    var lift=pose.tailLift*(t<3?0.20:0.08);
    var rearBal=rear*(t<3?-0.22:-0.05);
    var a=Math.sin(ph)*amp+flick+whip+pose.tailCurl*(t<3?-0.08:0.11)+lift+rearBal;
    var tyaw=Math.sin(ph*0.5)*0.06-curve*(0.16+t*0.04);
    qsetEuler(B.tail0+t,tyaw,a);
  }
  var rootX=rest[B.pelvis*3];
  var breathe=Math.sin(time*1.5)*0.006*(1-lie)*(1-rear*0.7);
  var rootY=pose.rootY+breathe;
  fk(rootX,rootY,0);
  solveLegs();
  fk(rootX,rootY,0);
  buildSkin();
}

/* ---------------- gait & posture foot targets ---------------- */
var walkPhase=0;
function lerpFeet(targets,rate,lifts){
  for(var L=0;L<4;L++){
    feet[L].x+=(targets[L][0]-feet[L].x)*rate;
    feet[L].y+=(targets[L][1]-feet[L].y)*rate;
    if(lifts){
      feet[L].lift+=(lifts[L]-feet[L].lift)*rate;
    }else{
      feet[L].lift*=(1-rate*0.85);
    }
  }
}

function gait(dt,moving,speedMul){
  speedMul=speedMul||1;
  if(moving){
    walkPhase=(walkPhase+dt*0.96*speedMul)%1;
    pose.rootY+=(0.77+Math.sin(walkPhase*Math.PI*4)*0.018-pose.rootY)*Math.min(1,dt*10);
    pose.pitch+=(Math.sin(walkPhase*Math.PI*2)*0.022-pose.pitch)*Math.min(1,dt*10);
    for(var L=0;L<4;L++){
      var leg=LEGS[L];
      var ph=(walkPhase+leg.phase)%1;
      if(ph<0.42){
        var s=ph/0.42;
        var e=s*s*(3-2*s);
        feet[L].x=leg.cx-leg.stride+e*leg.stride*2;
        feet[L].y=0.04;
        feet[L].lift=Math.sin(s*Math.PI)*leg.liftH;
      }else{
        var st=(ph-0.42)/0.58;
        feet[L].x=leg.cx+leg.stride-st*leg.stride*2;
        feet[L].y=0.04;
        feet[L].lift=0;
      }
    }
  }else{
    setFeetStand(0.18);
  }
}

function setFeetStand(rate){
  lerpFeet([[0.86,0.04],[0.28,0.05],[-1.02,0.05],[-0.66,0.05]],rate||0.16);
}
function setFeetLie(k){
  lerpFeet([[1.22,0.030],[0.44,0.032],[-1.08,0.035],[-0.68,0.035]],0.12+0.12*k);
}
function setFeetSit(){
  lerpFeet([[0.68,0.04],[0.46,0.04],[-0.56,0.04],[-0.40,0.04]],0.16);
}
function setFeetStretch(){
  lerpFeet([[1.24,0.032],[1.02,0.035],[-1.02,0.04],[-0.72,0.04]],0.16);
}
function setFeetHindReach(t){
  var flexA=Math.sin(t*4.5)*0.07;
  var flexB=Math.sin(t*4.5+2.1)*0.07;
  lerpFeet([
    [0.36+Math.sin(t*2.4)*0.05, 1.56+flexA],
    [0.18+Math.cos(t*2.4)*0.05, 1.48+flexB],
    [-0.50, 0.04],
    [-0.32, 0.04]
  ],0.22,[0,0,0,0]);
}
function setFeetCoil(){
  lerpFeet([[0.68,0.04],[0.48,0.04],[-0.70,0.04],[-0.56,0.04]],0.22);
}
function setFeetLeap(u){
  var reach=smoothstep(u);
  var fx1=lerp(1.06, 0.96, reach);
  var fy1=lerp(0.28, -0.04, reach);
  var fx2=lerp(0.76, 0.68, reach);
  var fy2=lerp(0.20, -0.02, reach);
  var rx1=lerp(-1.26, -0.82, Math.max(0,(u-0.55)/0.45));
  var ry1=lerp(0.22, 0.02, Math.max(0,(u-0.55)/0.45));
  var rx2=lerp(-1.08, -0.64, Math.max(0,(u-0.55)/0.45));
  var ry2=lerp(0.16, 0.03, Math.max(0,(u-0.55)/0.45));
  lerpFeet([[fx1,fy1],[fx2,fy2],[rx1,ry1],[rx2,ry2]],0.30,[0,0,0,0]);
}
function setFeetPivot(t){
  var s1=Math.max(0,Math.sin(t*7.5))*0.09;
  var s2=Math.max(0,Math.sin(t*7.5+Math.PI))*0.09;
  lerpFeet([[0.76,0.04],[0.38,0.04],[-0.86,0.04],[-0.58,0.04]],0.20,[s1,s2,s2*0.7,s1*0.7]);
}

/* ---------------- exact word / line / UI surface detection ---------------- */
var perches=[];
var perchesDirty=true;
var lastPerchScan=0;

function elVisible(el){
  if(!el||!el.isConnected)return false;
  var r=el.getBoundingClientRect();
  if(r.width<24||r.height<14)return false;
  if(r.bottom<20||r.top>H-12)return false;
  if(r.right<10||r.left>W-10)return false;
  var st=getComputedStyle(el);
  if(st.visibility==='hidden'||st.display==='none'||parseFloat(st.opacity)===0)return false;
  return true;
}

function headingWordPerches(h,splitWords){
  var raw=[];
  var walker=document.createTreeWalker(h,NodeFilter.SHOW_TEXT);
  var node;
  var range=document.createRange();
  while((node=walker.nextNode())){
    var txt=node.nodeValue;
    if(!txt||!txt.trim())continue;
    var re=/[^\s]+/g,m;
    while((m=re.exec(txt))){
      range.setStart(node,m.index);
      range.setEnd(node,m.index+m[0].length);
      var rects=range.getClientRects();
      for(var i=0;i<rects.length;i++){
        var r=rects[i];
        if(r.width<6||r.height<10)continue;
        raw.push({
          text:m[0],
          left:r.left,right:r.right,top:r.top,bottom:r.bottom,
          width:r.width,height:r.height
        });
      }
    }
  }
  if(!raw.length)return [];
  var lines=[];
  for(var j=0;j<raw.length;j++){
    var w=raw[j];
    var placed=false;
    for(var k=0;k<lines.length;k++){
      var ln=lines[k];
      if(Math.abs(w.top-ln.top)<Math.max(12,ln.height*0.45)){
        ln.words.push(w);
        ln.left=Math.min(ln.left,w.left);
        ln.right=Math.max(ln.right,w.right);
        ln.top=Math.min(ln.top,w.top);
        ln.bottom=Math.max(ln.bottom,w.bottom);
        ln.width=ln.right-ln.left;
        ln.height=ln.bottom-ln.top;
        placed=true;
        break;
      }
    }
    if(!placed){
      lines.push({
        words:[w],
        left:w.left,right:w.right,top:w.top,bottom:w.bottom,
        width:w.width,height:w.height
      });
    }
  }
  lines.sort(function(a,b){return a.top-b.top});

  var out=[];
  for(var li=0;li<lines.length;li++){
    var line=lines[li];
    line.words.sort(function(a,b){return a.left-b.left});
    if(splitWords&&line.words.length>1){
      for(var wi=0;wi<line.words.length;wi++){
        var wd=line.words[wi];
        if(wd.width<36&&out.length&&out[out.length-1].lineIndex===li){
          var prev=out[out.length-1];
          prev.label+=' '+wd.text;
          prev.right=Math.max(prev.right,wd.right);
          prev.width=prev.right-prev.left;
          continue;
        }
        var cap=clamp(wd.height*0.09,2,14);
        out.push({
          label:wd.text,kind:'word',el:h,
          left:wd.left,right:wd.right,
          top:wd.top+cap,bottom:wd.bottom,
          width:wd.width,height:wd.height,
          stackGroup:h,lineIndex:li
        });
      }
    }else{
      var capL=clamp(line.height*0.09,2,14);
      out.push({
        label:line.words.map(function(x){return x.text}).join(' '),
        kind:'word',el:h,
        left:line.left,right:line.right,
        top:line.top+capL,bottom:line.bottom,
        width:line.width,height:line.height,
        stackGroup:h,lineIndex:li
      });
    }
  }
  return out;
}

function collectPerches(){
  var list=[];
  var menu=document.getElementById('menu');
  var menuOpen=!!(menu&&menu.open&&!menu.classList.contains('closing'));
  var isHome=(document.body.dataset.page==='home')&&!menuOpen;

  function pushUnique(p){
    if(p.width<44)return;
    if(p.top<36||p.top>H-14)return;
    if(p.right<24||p.left>W-24)return;
    var L=Math.max(8,p.left),R=Math.min(W-8,p.right);
    if(R-L<40)return;
    p.left=L;p.right=R;p.width=R-L;
    for(var i=0;i<list.length;i++){
      var q=list[i];
      if(Math.abs(q.top-p.top)<16&&Math.abs(q.left-p.left)<24&&Math.abs(q.right-p.right)<24)return;
    }
    p.id=p.kind+':'+list.length+':'+p.label.slice(0,24);
    list.push(p);
  }

  if(menuOpen){
    menu.querySelectorAll('.menu-nav a').forEach(function(a){
      if(!elVisible(a))return;
      var wpList=headingWordPerches(a,false);
      wpList.forEach(function(p){p.kind='nav';pushUnique(p)});
    });
    menu.querySelectorAll('.menu-out a').forEach(function(a){
      if(!elVisible(a))return;
      var r=a.getBoundingClientRect();
      pushUnique({label:(a.textContent||'Link').trim()||'Link',kind:'nav',el:a,left:r.left,right:r.right,top:r.top+3,bottom:r.bottom,width:r.width,height:r.height,stackGroup:null,lineIndex:0});
    });
  }else{
    document.querySelectorAll('main h1, main h2, main h3').forEach(function(h){
      if(!elVisible(h))return;
      var fs=parseFloat(getComputedStyle(h).fontSize)||24;
      var split=(h.tagName==='H1'&&isHome)||fs>=68;
      var wpList=headingWordPerches(h,split);
      wpList.forEach(pushUnique);
    });
    document.querySelectorAll('main .btn, main a.btn, main button').forEach(function(b){
      if(!elVisible(b))return;
      var r=b.getBoundingClientRect();
      pushUnique({
        label:(b.textContent||'Button').trim()||'Button',
        kind:'btn',el:b,
        left:r.left,right:r.right,top:r.top+2,bottom:r.bottom,
        width:r.width,height:r.height,stackGroup:null,lineIndex:0
      });
    });
    if(!isHome){
      document.querySelectorAll('main figure, main img, main .card, main li > a').forEach(function(el){
        if(!elVisible(el))return;
        var r=el.getBoundingClientRect();
        if(r.width<64||r.height<40)return;
        var lbl=(el.getAttribute('alt')||el.textContent||'Card').trim().replace(/\s+/g,' ').slice(0,28)||'Card';
        pushUnique({
          label:lbl,kind:el.tagName==='IMG'||el.tagName==='FIGURE'?'media':'card',el:el,
          left:r.left,right:r.right,top:r.top+2,bottom:r.bottom,
          width:r.width,height:r.height,stackGroup:null,lineIndex:0
        });
      });
    }
    var mb=document.querySelector('.menu-btn');
    if(mb&&elVisible(mb)){
      var mr=mb.getBoundingClientRect();
      if(mr.top>=40){
        pushUnique({
          label:'Menu',kind:'btn',el:mb,
          left:mr.left,right:mr.right,top:mr.top+2,bottom:mr.bottom,
          width:mr.width,height:mr.height,stackGroup:null,lineIndex:0
        });
      }
    }
  }

  var minHeadroom=Math.max(46,scale*0.62);
  var comfortable=list.filter(function(p){return p.top>=minHeadroom});
  if(comfortable.length)list=comfortable;

  perches=list;
  perchesDirty=false;
  lastPerchScan=performance.now();
  return perches;
}

function perchBounds(p){
  var half=Math.min(p.width*0.36, scale*0.38);
  var minX=p.left+half;
  var maxX=p.right-half;
  if(minX>maxX){var c=(p.left+p.right)*0.5;minX=c;maxX=c;}
  return {minX:minX,maxX:maxX,cx:(minX+maxX)*0.5};
}

function inStageSculptureZone(p){
  var cx=(p.left+p.right)*0.5;
  var cy=p.top;
  return cx>W*0.56&&cx<W*0.92&&cy>H*0.20&&cy<H*0.68;
}

function findPerchByQuery(q){
  if(!perches.length)collectPerches();
  if(typeof q==='number')return perches[clamp(q|0,0,perches.length-1)]||null;
  if(typeof q==='string'){
    var lo=q.toLowerCase();
    for(var i=0;i<perches.length;i++){
      if(perches[i].label.toLowerCase().indexOf(lo)!==-1)return perches[i];
    }
  }
  return null;
}

function syncCurrentPerch(){
  if(!curPerch||!perches.length)return;
  for(var i=0;i<perches.length;i++){
    var p=perches[i];
    if(p.el===curPerch.el&&p.label===curPerch.label){curPerch=p;return;}
  }
  curPerch=perches[0]||null;
}

/* ---------------- behavior state machine ---------------- */
var state='intro';
var stateT=0;
var face=1;
var px=-260,py=0;
var ground=0;
var scale=155;
var alpha=1;
var curPerch=null;
var introStep=0;
var pageKey=document.body.dataset.page||'';
var lastMenuOpen=false;

var action='prowl';
var actionDur=3.2;
var lastAction='';
var prowlTargetX=0;
var swivelDir=1;
var curveDir=1;
var visitsOnPerch=0;

var trans={
  kind:'leap',
  phase:'approach',
  t:0,dur:0.7,
  from:null,to:null,
  takeoffX:0,takeoffY:0,
  landX:0,landY:0,
  arcH:90
};

var REACTIONS=['growl','head_shake','rear_swat','stretch_react','alert_swivel'];
var reactName='growl';
var lastReactIdx=-1;
var clickX=0;

function enter(s){state=s;stateT=0;}

function placeScale(){
  var target=mobile?88:152;
  if(document.body.dataset.page==='home'){
    var h1=document.querySelector('.home h1');
    if(h1){
      var r=h1.getBoundingClientRect();
      if(r.width>40){
        target=clamp(r.width/(mobile?3.3:4.2), mobile?70:115, mobile?100:158);
      }
      if(perches.length&&perches[0].top<target*1.08){
        target=Math.max(mobile?64:96, perches[0].top/1.10);
      }
    }
  }else{
    target=mobile?82:136;
  }
  scale+=(target-scale)*0.08;
}

function pickNextPerch(){
  if(perchesDirty||performance.now()-lastPerchScan>600)collectPerches();
  if(!perches.length)return null;
  if(perches.length===1)return perches[0];
  var isHome=(document.body.dataset.page==='home')&&!(document.getElementById('menu')&&document.getElementById('menu').open);

  var scored=[];
  var totalW=0;
  for(var i=0;i<perches.length;i++){
    var p=perches[i];
    if(curPerch&&p.el===curPerch.el&&p.label===curPerch.label)continue;
    var w=1.0;
    if(curPerch&&p.stackGroup&&curPerch.stackGroup===p.stackGroup){
      var dLine=Math.abs(p.lineIndex-curPerch.lineIndex);
      if(dLine===1)w*=2.6;
    }
    if(p.kind==='btn')w*=1.7;
    if(p.kind==='word')w*=1.4;
    if(!isHome&&inStageSculptureZone(p))w*=0.18;
    scored.push({p:p,w:w});
    totalW+=w;
  }
  if(!scored.length)return perches[0];
  var r=Math.random()*totalW;
  for(var j=0;j<scored.length;j++){
    r-=scored[j].w;
    if(r<=0)return scored[j].p;
  }
  return scored[scored.length-1].p;
}

function classifyTransition(from,to,forceKind){
  if(forceKind)return forceKind;
  if(!from)return 'leap';
  var dy=to.top-from.top;
  var horizGap=0;
  if(to.left>from.right)horizGap=to.left-from.right;
  else if(from.left>to.right)horizGap=from.left-to.right;

  if(dy>20&&dy<scale*2.4&&horizGap<scale*0.95){
    return Math.random()<0.82?'step_down':'leap';
  }
  if(dy<-20&&dy>-scale*1.5&&horizGap<scale*0.85){
    return Math.random()<0.70?'step_up':'leap';
  }
  if(horizGap<scale*1.35&&Math.abs(dy)<scale*0.85){
    return Math.random()<0.55?'stride_across':'leap';
  }
  return 'leap';
}

function startTransition(to,forceKind){
  if(!to)return;
  var kind=classifyTransition(curPerch,to,forceKind);
  var toB=perchBounds(to);
  var fromB=curPerch?perchBounds(curPerch):{minX:px,maxX:px,cx:px};

  var takeoffX=clamp(px,fromB.minX,fromB.maxX);
  var landX=lerp(toB.minX,toB.maxX,0.28+Math.random()*0.44);

  if(kind==='step_down'||kind==='step_up'){
    var overlapL=Math.max(fromB.minX,toB.minX);
    var overlapR=Math.min(fromB.maxX,toB.maxX);
    if(overlapL<=overlapR){
      takeoffX=curPerch&&to.right>curPerch.right?fromB.maxX:lerp(overlapL,overlapR,0.65);
      landX=clamp(takeoffX+(to.right>=(curPerch?curPerch.right:0)?scale*0.28:-scale*0.18),toB.minX,toB.maxX);
    }else{
      takeoffX=toB.cx>fromB.cx?fromB.maxX:fromB.minX;
      landX=toB.cx>fromB.cx?toB.minX:toB.maxX;
    }
  }else if(kind==='stride_across'){
    takeoffX=toB.cx>fromB.cx?fromB.maxX:fromB.minX;
    landX=toB.cx>fromB.cx?lerp(toB.minX,toB.cx,0.5):lerp(toB.maxX,toB.cx,0.5);
  }else{
    takeoffX=curPerch?(toB.cx>fromB.cx?fromB.maxX:fromB.minX):px;
    landX=lerp(toB.minX,toB.maxX,0.3+Math.random()*0.4);
  }

  var dist=Math.hypot(landX-takeoffX,to.top-(curPerch?curPerch.top:py));
  trans.kind=kind;
  trans.from=curPerch;
  trans.to=to;
  trans.takeoffX=takeoffX;
  trans.takeoffY=curPerch?curPerch.top:py;
  trans.landX=landX;
  trans.landY=to.top;
  trans.arcH=clamp(dist*0.32,scale*0.58,scale*1.75);
  trans.t=0;

  if(curPerch&&Math.abs(px-takeoffX)>14){
    trans.phase=(kind==='leap'&&Math.abs(px-takeoffX)>scale*0.55)?'runup':'approach';
    trans.dur=Math.max(0.22,Math.abs(px-takeoffX)/(scale*(trans.phase==='runup'?1.55:1.05)));
  }else if(kind==='leap'){
    trans.phase='coil';
    trans.dur=0.34;
  }else{
    trans.phase='move';
    trans.dur=kind==='stride_across'?0.52:0.68;
  }
  enter('transition');
}

var PERCH_ACTIONS=['prowl','sit','lie','swivel360','curve','stretch','hind_reach','sniff'];
function pickPerchAction(forced){
  var chosen=forced;
  if(!chosen){
    var pool=PERCH_ACTIONS.filter(function(a){
      if(a===lastAction)return false;
      if(a==='prowl'&&curPerch&&curPerch.width<scale*0.95)return false;
      return true;
    });
    chosen=pool[(Math.random()*pool.length)|0]||'sit';
  }
  action=chosen;
  lastAction=chosen;
  stateT=0;
  visitsOnPerch++;

  if(action==='prowl'){
    var b=curPerch?perchBounds(curPerch):{minX:px-80,maxX:px+80,cx:px};
    prowlTargetX=(px<b.cx)?b.maxX:b.minX;
    actionDur=Math.max(1.4,Math.abs(prowlTargetX-px)/(scale*0.85)+0.4);
  }else if(action==='sit'){
    actionDur=2.8+Math.random()*1.6;
  }else if(action==='lie'){
    actionDur=3.4+Math.random()*1.8;
  }else if(action==='swivel360'){
    swivelDir=Math.random()<0.5?1:-1;
    actionDur=2.5;
  }else if(action==='curve'){
    curveDir=Math.random()<0.5?1:-1;
    actionDur=2.6;
  }else if(action==='stretch'){
    actionDur=2.9;
  }else if(action==='hind_reach'){
    actionDur=2.8;
  }else if(action==='sniff'){
    actionDur=2.2;
  }
  enter('perch');
}

function decayPose(dt){
  var k=Math.min(1,dt*5);
  pose.lie+=(0-pose.lie)*k;
  pose.sit+=(0-pose.sit)*k;
  pose.rear+=(0-pose.rear)*k;
  pose.spineArch+=(0-pose.spineArch)*k;
  pose.spineCurve+=(0-pose.spineCurve)*k;
  pose.pitch+=(0-pose.pitch)*k;
  pose.headYaw+=(0-pose.headYaw)*k;
  pose.headPitch+=(0-pose.headPitch)*k;
  pose.jaw+=(0-pose.jaw)*Math.min(1,dt*7);
  pose.ear+=(0-pose.ear)*Math.min(1,dt*4);
  pose.tailCurl+=(0-pose.tailCurl)*Math.min(1,dt*3);
  pose.tailLift+=(0-pose.tailLift)*Math.min(1,dt*3);
  pose.tailAmp+=(0.10-pose.tailAmp)*Math.min(1,dt*2.5);
  pose.tailSpd+=(1.6-pose.tailSpd)*Math.min(1,dt*2.5);
  pose.whip*=Math.max(0,1-dt*3.5);
  pose.yaw+=(BASE_YAW-pose.yaw)*Math.min(1,dt*5);
}

function updateBehavior(dt){
  if(manualPose)return;
  if(perchesDirty||performance.now()-lastPerchScan>900){
    collectPerches();
    syncCurrentPerch();
  }
  placeScale();
  stateT+=dt;
  allowLowFeet=false;

  /* ---------- REACT ---------- */
  if(state==='react'){
    var k=stateT;
    var toward=clickX<px?-1:1;
    pose.whip*=Math.max(0,1-dt*2.5);
    if(reactName==='growl'){
      pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;
      pose.rootY+=(0.68-pose.rootY)*Math.min(1,dt*8);
      pose.pitch+=(-0.09-pose.pitch)*Math.min(1,dt*8);
      pose.spineArch+=(0.14-pose.spineArch)*Math.min(1,dt*8);
      pose.headYaw+=(toward*0.42-pose.headYaw)*Math.min(1,dt*10);
      pose.headPitch+=(-0.08-pose.headPitch)*Math.min(1,dt*8);
      pose.jaw=Math.min(1,k*5.0)*(0.84+0.16*Math.sin(k*16));
      pose.ear=1.0;
      pose.whip=1.0;
      pose.tailAmp=0.28;pose.tailSpd=5.8;
      setFeetStand(0.22);
      if(k>1.75){pose.jaw=0;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('prowl');}
    }else if(reactName==='head_shake'){
      pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;
      pose.rootY+=(0.75-pose.rootY)*Math.min(1,dt*8);
      pose.headYaw=toward*0.20+Math.sin(k*25)*0.42;
      pose.headPitch=Math.sin(k*19)*0.12;
      pose.spineCurve=Math.sin(k*18)*0.22;
      pose.jaw=0.58+0.16*Math.sin(k*14);
      pose.ear=0.78;
      pose.whip=0.8;
      pose.tailAmp=0.24;pose.tailSpd=4.8;
      setFeetStand(0.22);
      if(k>1.65){pose.jaw=0;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('sit');}
    }else if(reactName==='rear_swat'){
      var rEnv=Math.sin(Math.min(1,k/1.8)*Math.PI);
      pose.lie*=0.8;pose.sit*=0.8;
      pose.rear=rEnv*0.88;
      pose.rootY=lerp(0.76,0.62,rEnv);
      pose.headYaw=toward*0.32;
      pose.headPitch=0.14*rEnv;
      pose.jaw=0.45*rEnv;
      pose.ear=-0.12;
      pose.tailAmp=0.22;pose.tailSpd=4.2;
      var swat=Math.sin(k*14)*0.18*rEnv;
      lerpFeet([
        [0.44+swat, 1.42*rEnv+0.04*(1-rEnv)],
        [0.24-swat*0.5, 1.28*rEnv+0.04*(1-rEnv)],
        [-0.54, 0.04],
        [-0.36, 0.04]
      ],0.26,[0,0,0,0]);
      if(k>1.85){pose.rear=0;pose.jaw=0;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('prowl');}
    }else if(reactName==='stretch_react'){
      var sEnv=Math.sin(Math.min(1,k/2.2)*Math.PI);
      pose.lie*=0.8;pose.sit*=0.8;pose.rear*=0.8;
      pose.rootY=lerp(0.77,0.84,sEnv);
      pose.pitch=-0.38*sEnv;
      pose.spineArch=0.22*sEnv;
      pose.tailLift=0.35*sEnv;
      pose.headPitch=0.26*sEnv;
      pose.ear=-0.10;
      setFeetStretch();
      if(k>2.25){enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('sit');}
    }else{
      var sw=smoothstep(k/1.85);
      pose.lie*=0.8;pose.sit*=0.8;pose.rear*=0.8;
      pose.rootY+=(0.77-pose.rootY)*Math.min(1,dt*8);
      pose.yaw=BASE_YAW+sw*Math.PI*2*(toward>=0?1:-1);
      pose.headYaw=Math.sin(sw*Math.PI)*0.42*toward;
      pose.spineCurve=Math.sin(sw*Math.PI)*0.32*toward;
      pose.ear=-0.16;
      pose.tailAmp=0.20;pose.tailSpd=3.6;
      setFeetPivot(k);
      if(k>1.9){pose.yaw=BASE_YAW;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('sniff');}
    }
    py=ground;
    return;
  }

  /* ---------- INTRO ---------- */
  if(state==='intro'){
    if(!perches.length)collectPerches();
    var p0=findPerchByQuery('dart')||perches[0];
    if(!p0){
      p0={label:'Hero',kind:'word',el:null,left:W*0.08,right:W*0.52,top:H*0.42,bottom:H*0.55,width:W*0.44,height:H*0.13,stackGroup:null,lineIndex:0};
    }
    var b0=perchBounds(p0);

    if(introStep===0){
      curPerch=p0;
      face=1;
      px=Math.max(-scale*1.3,p0.left-scale*1.1);
      ground=p0.top;
      py=ground;
      introStep=1;
      stateT=0;
    }else if(introStep===1){
      curPerch=p0;
      ground+=(p0.top-ground)*Math.min(1,dt*6);
      var stopX=lerp(b0.minX,b0.maxX,0.72);
      px+=dt*scale*1.02;
      gait(dt,true);
      decayPose(dt);
      if(px>=stopX){px=stopX;introStep=2;stateT=0;}
    }else if(introStep===2){
      ground+=(p0.top-ground)*Math.min(1,dt*6);
      setFeetStand(0.18);
      pose.rootY+=(0.74-pose.rootY)*Math.min(1,dt*6);
      pose.pitch+=(-0.08-pose.pitch)*Math.min(1,dt*6);
      pose.headPitch+=(-0.34+Math.sin(stateT*5)*0.05-pose.headPitch)*Math.min(1,dt*6);
      pose.headYaw+=(Math.sin(stateT*1.6)*0.20-pose.headYaw)*Math.min(1,dt*5);
      if(stateT>1.35){
        var meadow=findPerchByQuery('meadow')||(perches.length>1?perches[1]:null);
        if(meadow&&meadow!==p0){
          introStep=6;
          startTransition(meadow,'step_down');
          return;
        }else{
          introStep=3;stateT=0;
        }
      }
    }else if(introStep===3){
      pose.lie=Math.min(1,stateT/1.1);
      pose.rootY=0.77-pose.lie*0.49;
      setFeetLie(pose.lie);
      pose.tailCurl=pose.lie;
      pose.headYaw=Math.sin(stateT*0.85)*0.42;
      if(stateT>3.2){introStep=6;pickPerchAction('stretch');return;}
    }
    py=ground;
    return;
  }

  /* ---------- TRANSITION ---------- */
  if(state==='transition'){
    var to=trans.to;
    if(!to||(to.el&&!elVisible(to.el))){
      collectPerches();
      curPerch=perches[0]||null;
      if(curPerch){px=perchBounds(curPerch).cx;ground=curPerch.top;py=ground;}
      pickPerchAction('sit');
      return;
    }
    trans.t+=dt;
    var u=clamp(trans.t/Math.max(0.05,trans.dur),0,1);

    if(trans.phase==='approach'||trans.phase==='runup'){
      var isRun=trans.phase==='runup';
      var dx=trans.takeoffX-px;
      face=dx>=0?1:-1;
      var sp=scale*(isRun?1.58:1.02);
      px+=Math.sign(dx)*Math.min(Math.abs(dx),sp*dt);
      ground+=(trans.takeoffY-ground)*Math.min(1,dt*8);
      gait(dt,true,isRun?1.45:1.0);
      decayPose(dt);
      if(Math.abs(trans.takeoffX-px)<6||u>=1){
        px=trans.takeoffX;
        trans.t=0;
        if(trans.kind==='leap'){
          trans.phase='coil';
          trans.dur=0.34;
        }else{
          trans.phase='move';
          trans.dur=trans.kind==='stride_across'?0.52:0.68;
        }
      }
      py=ground;
      return;
    }

    if(trans.phase==='coil'){
      face=trans.landX>=trans.takeoffX?1:-1;
      var cu=smoothstep(u);
      pose.lie*=0.8;pose.sit*=0.8;pose.rear*=0.8;
      pose.rootY=lerp(0.77,0.48,cu);
      pose.pitch=lerp(0,0.14,cu);
      pose.spineArch=lerp(0,0.14,cu);
      pose.headPitch=lerp(0,0.16,cu);
      pose.ear=-0.16*cu;
      pose.tailAmp=0.22;pose.tailSpd=4.4;
      setFeetCoil();
      py=ground;
      if(u>=1){
        trans.phase='move';
        trans.t=0;
        var dist=Math.hypot(trans.landX-trans.takeoffX,trans.landY-trans.takeoffY);
        trans.dur=clamp(dist/(scale*3.6),0.52,0.82);
      }
      return;
    }

    if(trans.phase==='move'){
      face=trans.landX>=trans.takeoffX?1:-1;
      allowLowFeet=true;
      if(trans.kind==='step_down'||trans.kind==='step_up'){
        var su=smoothstep(u);
        px=lerp(trans.takeoffX,trans.landX,su);
        py=lerp(trans.takeoffY,trans.landY,su);
        ground=py;
        var goingDown=(trans.kind==='step_down');
        pose.pitch=Math.sin(u*Math.PI)*(goingDown?-0.38:0.32);
        pose.rootY=0.75-Math.sin(u*Math.PI)*0.06;
        pose.headPitch=Math.sin(u*Math.PI)*(goingDown?-0.22:0.18);
        pose.spineArch=Math.sin(u*Math.PI)*(goingDown?-0.08:0.10);
        pose.tailLift=Math.sin(u*Math.PI)*(goingDown?0.22:-0.15);

        var frontY=clamp((py-trans.landY)/scale+0.04,-0.75,0.45);
        var rearY=clamp((py-trans.takeoffY)/scale+0.04,-0.55,0.70);
        var fBlend=smoothstep(clamp(u*1.7,0,1));
        var rBlend=smoothstep(clamp((u-0.35)/0.65,0,1));
        var fyA=lerp(0.08,frontY,fBlend)+Math.sin(fBlend*Math.PI)*0.06;
        var ryA=lerp(rearY,0.04,rBlend)+Math.sin(rBlend*Math.PI)*0.08;
        lerpFeet([
          [lerp(0.92,0.88,u), fyA],
          [lerp(0.42,0.34,u), lerp(0.05,frontY,smoothstep(clamp((u-0.12)*1.5,0,1)))],
          [lerp(-0.98,-1.02,u), ryA],
          [lerp(-0.68,-0.66,u), lerp(rearY,0.05,smoothstep(clamp((u-0.45)/0.55,0,1)))]
        ],0.38,[0,0,0,0]);
      }else if(trans.kind==='stride_across'){
        var stu=smoothstep(u);
        px=lerp(trans.takeoffX,trans.landX,stu);
        py=lerp(trans.takeoffY,trans.landY,stu)-Math.sin(u*Math.PI)*Math.min(34,scale*0.24);
        ground=py;
        pose.pitch=Math.cos(u*Math.PI)*0.16;
        pose.rootY=0.76;
        pose.headPitch=0.06;
        lerpFeet([
          [lerp(1.12,0.86,u), 0.04+Math.sin(u*Math.PI)*0.14],
          [lerp(0.62,0.30,u), 0.04+Math.sin(u*Math.PI)*0.08],
          [lerp(-1.14,-1.02,u), 0.04+Math.sin(u*Math.PI)*0.10],
          [lerp(-0.82,-0.66,u), 0.04+Math.sin(u*Math.PI)*0.06]
        ],0.34,[0,0,0,0]);
      }else{
        px=lerp(trans.takeoffX,trans.landX,u);
        var baseY=lerp(trans.takeoffY,trans.landY,u);
        var arc=4*u*(1-u)*trans.arcH;
        py=baseY-arc;
        ground=py;
        var vx=Math.max(40,Math.abs(trans.landX-trans.takeoffX));
        var vy=(trans.landY-trans.takeoffY)-4*(1-2*u)*trans.arcH;
        pose.pitch=clamp(-Math.atan2(vy,vx)*0.72,-0.48,0.48);
        pose.rootY=0.74;
        pose.spineArch=Math.sin(u*Math.PI)*-0.12;
        pose.headPitch=-pose.pitch*0.35;
        pose.tailLift=-pose.pitch*0.30;
        pose.tailAmp=0.16;pose.tailSpd=3.2;
        setFeetLeap(u);
      }

      if(u>=1){
        curPerch=to;
        px=trans.landX;
        ground=to.top;
        py=ground;
        visitsOnPerch=0;
        if(trans.kind==='leap'){
          trans.phase='land';
          trans.t=0;
          trans.dur=0.30;
        }else{
          pickPerchAction();
        }
      }
      return;
    }

    if(trans.phase==='land'){
      var lu=clamp(u,0,1);
      var dip=Math.sin(lu*Math.PI);
      pose.rootY=0.77-dip*0.21;
      pose.pitch=-dip*0.14;
      pose.spineArch=dip*0.10;
      pose.tailLift=dip*0.22;
      pose.ear=0;
      setFeetStand(0.32);
      ground=trans.to.top;
      py=ground;
      if(lu>=1)pickPerchAction();
      return;
    }
  }

  /* ---------- PERCH BEHAVIORS ---------- */
  if(!curPerch||!perches.length){
    collectPerches();
    curPerch=perches[0]||null;
    if(curPerch){
      var fb=perchBounds(curPerch);
      px=clamp(px,fb.minX,fb.maxX);
      ground=curPerch.top;
    }
  }
  if(curPerch){
    var pb=perchBounds(curPerch);
    ground+=(curPerch.top-ground)*Math.min(1,dt*6);
    px=clamp(px,pb.minX,pb.maxX);
  }

  if(action==='prowl'){
    var b=curPerch?perchBounds(curPerch):{minX:px,maxX:px,cx:px};
    prowlTargetX=clamp(prowlTargetX,b.minX,b.maxX);
    var pdx=prowlTargetX-px;
    decayPose(dt);
    if(Math.abs(pdx)>5){
      face=pdx>0?1:-1;
      px+=Math.sign(pdx)*Math.min(Math.abs(pdx),scale*0.86*dt);
      gait(dt,true,0.92);
    }else{
      setFeetStand(0.20);
      pose.headYaw=Math.sin(stateT*1.6)*0.24;
    }
  }else if(action==='sit'){
    var sIn=smoothstep(Math.min(1,stateT/0.65));
    var sOut=stateT>actionDur-0.55?smoothstep((actionDur-stateT)/0.55):1;
    var sk=sIn*sOut;
    pose.sit=sk;
    pose.lie*=0.85;pose.rear*=0.85;
    pose.rootY=lerp(0.77,0.46,sk);
    pose.pitch*=0.85;
    pose.headYaw=Math.sin(stateT*0.95)*0.40*sk;
    pose.headPitch=Math.sin(stateT*1.3)*0.08*sk;
    pose.tailCurl=0.85*sk;
    pose.yaw+=(BASE_YAW-pose.yaw)*Math.min(1,dt*5);
    if(sk>0.25)setFeetSit();else setFeetStand(0.20);
  }else if(action==='lie'){
    var lIn=smoothstep(Math.min(1,stateT/0.85));
    var lOut=stateT>actionDur-0.65?smoothstep((actionDur-stateT)/0.65):1;
    var lk=lIn*lOut;
    pose.lie=lk;
    pose.sit*=0.85;pose.rear*=0.85;
    pose.rootY=lerp(0.77,0.28,lk);
    pose.pitch*=0.85;
    pose.headYaw=Math.sin(stateT*0.78)*0.46*lk;
    pose.headPitch=Math.sin(stateT*1.15)*0.09*lk;
    pose.tailCurl=0.9*lk;
    pose.tailAmp=0.14;
    pose.yaw+=(BASE_YAW-pose.yaw)*Math.min(1,dt*5);
    if(lk>0.2)setFeetLie(lk);else setFeetStand(0.20);
  }else if(action==='swivel360'){
    var sw=smoothstep(stateT/actionDur);
    pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;
    pose.rootY+=(0.77-pose.rootY)*Math.min(1,dt*6);
    pose.pitch*=0.85;
    pose.yaw=BASE_YAW+sw*Math.PI*2*swivelDir;
    pose.headYaw=Math.sin(sw*Math.PI)*0.38*swivelDir;
    pose.spineCurve=Math.sin(sw*Math.PI)*0.34*swivelDir;
    pose.tailAmp=0.18;pose.tailSpd=2.8;
    setFeetPivot(stateT);
  }else if(action==='curve'){
    var cu=stateT/actionDur;
    var env=Math.sin(cu*Math.PI);
    pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;
    pose.rootY+=(0.76-pose.rootY)*Math.min(1,dt*6);
    pose.pitch=Math.sin(cu*Math.PI*2)*0.06;
    pose.spineCurve=Math.sin(cu*Math.PI*2)*0.62*curveDir*env;
    pose.headYaw=pose.spineCurve*0.55;
    pose.tailAmp=0.22;pose.tailSpd=2.6;
    pose.yaw+=(BASE_YAW-pose.yaw)*Math.min(1,dt*5);
    setFeetStand(0.18);
  }else if(action==='stretch'){
    var stIn=smoothstep(Math.min(1,stateT/0.75));
    var stOut=stateT>actionDur-0.65?smoothstep((actionDur-stateT)/0.65):1;
    var stk=stIn*stOut;
    pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;
    pose.rootY=lerp(0.77,0.84,stk);
    pose.pitch=-0.38*stk;
    pose.spineArch=0.24*stk;
    pose.headPitch=0.28*stk;
    pose.headYaw=Math.sin(stateT*1.2)*0.10*stk;
    pose.tailLift=0.38*stk;
    pose.tailCurl=0.45*stk;
    pose.ear=-0.12*stk;
    pose.yaw+=(BASE_YAW-pose.yaw)*Math.min(1,dt*5);
    if(stk>0.2)setFeetStretch();else setFeetStand(0.20);
  }else if(action==='hind_reach'){
    var rIn=smoothstep(Math.min(1,stateT/0.62));
    var rOut=stateT>actionDur-0.58?smoothstep((actionDur-stateT)/0.58):1;
    var rk=rIn*rOut;
    pose.lie*=0.85;pose.sit*=0.85;
    pose.rear=rk;
    pose.rootY=lerp(0.77,0.62,rk);
    pose.pitch*=0.85;
    pose.headPitch=0.22*rk;
    pose.headYaw=Math.sin(stateT*1.8)*0.22*rk;
    pose.ear=-0.14*rk;
    pose.tailAmp=0.18;pose.tailSpd=2.8;
    pose.yaw+=(BASE_YAW-pose.yaw)*Math.min(1,dt*5);
    if(rk>0.18)setFeetHindReach(stateT);else setFeetStand(0.20);
  }else if(action==='sniff'){
    var snIn=smoothstep(Math.min(1,stateT/0.45));
    var snOut=stateT>actionDur-0.45?smoothstep((actionDur-stateT)/0.45):1;
    var snk=snIn*snOut;
    pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;
    pose.rootY=lerp(0.77,0.72,snk);
    pose.pitch=-0.12*snk;
    pose.headPitch=(-0.38+Math.sin(stateT*7.5)*0.06)*snk;
    pose.headYaw=Math.sin(stateT*2.2)*0.24*snk;
    pose.yaw+=(BASE_YAW-pose.yaw)*Math.min(1,dt*5);
    setFeetStand(0.20);
  }

  if(stateT>=actionDur){
    pose.yaw=BASE_YAW;
    if(perches.length>1&&(visitsOnPerch>=2||Math.random()<0.62)){
      var nextP=pickNextPerch();
      if(nextP&&nextP!==curPerch){
        startTransition(nextP);
        return;
      }
    }
    pickPerchAction();
  }
  py=ground;
}

/* ---------------- SPA navigation & menu observer ---------------- */
var lastPath=location.pathname;
function onPageOrMenuChange(){
  var menu=document.getElementById('menu');
  var menuOpen=!!(menu&&menu.open&&!menu.classList.contains('closing'));
  var curPage=document.body.dataset.page||'';
  if(location.pathname===lastPath&&curPage===pageKey&&menuOpen===lastMenuOpen)return;
  lastPath=location.pathname;
  pageKey=curPage;
  lastMenuOpen=menuOpen;
  perchesDirty=true;
  setTimeout(function(){
    collectPerches();
    if(!perches.length)return;
    var nextP=pickNextPerch()||perches[0];
    if(state==='intro')introStep=6;
    curPerch=null;
    pose.jaw=0;
    startTransition(nextP,'leap');
  },220);
}
var mo=new MutationObserver(onPageOrMenuChange);
mo.observe(document.body,{attributes:true,attributeFilter:['data-page']});
var mainEl=document.getElementById('main');
if(mainEl&&mainEl.parentNode)mo.observe(mainEl.parentNode,{childList:true});
var menuEl=document.getElementById('menu');
if(menuEl)mo.observe(menuEl,{attributes:true,attributeFilter:['open','class']});
addEventListener('popstate',function(){setTimeout(onPageOrMenuChange,260)});

/* ---------------- click / tap reaction + synced vocal audio ---------------- */
function hitPanther(x,y){
  var minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;
  var cy=Math.cos(pose.yaw),sy=Math.sin(pose.yaw);
  for(var i=0;i<NB;i++){
    var x2=wp[i*3]*cy+wp[i*3+2]*sy;
    var sx=px+face*x2*scale;
    var syy=py-wp[i*3+1]*scale;
    if(sx<minx)minx=sx;if(sx>maxx)maxx=sx;if(syy<miny)miny=syy;if(syy>maxy)maxy=syy;
  }
  var pad=scale*0.20;
  return x>=minx-pad&&x<=maxx+pad&&y>=miny-pad&&y<=maxy+pad;
}
function vocalForReaction(rName){
  if(rName==='growl')return Math.random()<0.55?'growl':'snarl';
  if(rName==='head_shake')return 'snarl';
  return 'chuff';
}
function triggerRandomReaction(cx,forcedName){
  clickX=cx!==undefined?cx:px+face*80;
  if(forcedName&&REACTIONS.indexOf(forcedName)!==-1){
    reactName=forcedName;
  }else{
    var idx=(Math.random()*REACTIONS.length)|0;
    if(idx===lastReactIdx)idx=(idx+1+((Math.random()*(REACTIONS.length-1))|0))%REACTIONS.length;
    lastReactIdx=idx;
    reactName=REACTIONS[idx];
  }
  enter('react');
  playVocal(vocalForReaction(reactName));
  return reactName;
}
addEventListener('pointerdown',function(e){
  if(e.button)return;
  var t=e.target;
  if(t&&t.closest&&t.closest('a,button,input,textarea,select,label,summary'))return;
  if(!hitPanther(e.clientX,e.clientY))return;
  ensureAudio();
  triggerRandomReaction(e.clientX);
},{passive:true});

/* ---------------- frame ---------------- */
var last=performance.now(),run=0;
function frame(now){
  run=0;
  if(document.hidden||!ready)return;
  var dt=Math.min(0.05,(now-last)/1000||0.016);last=now;
  if(!REDUCED&&!manualPose)time+=dt;
  updateBehavior(REDUCED?0:dt);
  if(REDUCED&&!manualPose&&state==='intro'&&introStep<3){
    collectPerches();
    var p0=perches[0];
    if(p0){curPerch=p0;px=perchBounds(p0).cx;ground=p0.top;py=ground;}
    pose.lie=1;pose.rootY=0.28;setFeetLie(1);introStep=3;
  }
  if(!manualPose){
    var topNeed=state==='transition'?scale*0.55:scale*0.85;
    if(py<topNeed)py=topNeed;
    if(py>H-4)py=H-4;
    px=Math.max(-scale*2.2,Math.min(W+scale*1.5,px));
  }
  applyPose();
  gl.clearColor(0,0,0,0);gl.clearDepth(1.0);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prog);gl.bindVertexArray(vao);
  gl.uniformMatrix4fv(U.uBone,false,skin);
  gl.uniform1f(U.uScaleP,SCALE_P);
  gl.uniform2f(U.uView,W,H);
  gl.uniform2f(U.uOrg,px,py);
  gl.uniform1f(U.uScale,scale);
  gl.uniform1f(U.uFace,face);
  gl.uniform1f(U.uYaw,pose.yaw);
  gl.uniform1f(U.uPx,Math.max(1.0,scale/140)*dpr);
  gl.uniform1f(U.uTime,time);
  gl.uniform1f(U.uFlare,state==='react'?Math.max(0,1-stateT/1.8):0);
  gl.uniform1f(U.uAlpha,alpha);
  gl.drawArrays(gl.POINTS,0,COUNT);
  run=requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',function(){last=performance.now();if(!run&&!document.hidden&&ready)run=requestAnimationFrame(frame)});

/* ---------------- debug & inspection API ---------------- */
var api={
  info:function(){
    return {
      ready:ready,state:state,introStep:introStep,action:action,
      transKind:trans.kind,transPhase:trans.phase,transU:trans.dur?clamp(trans.t/trans.dur,0,1):0,
      reactName:reactName,
      lastSound:lastSound,
      perchLabel:curPerch?curPerch.label:null,
      perchCount:perches.length,
      px:px,py:py,scale:scale,face:face,
      yaw:pose.yaw,pitch:pose.pitch,rootY:pose.rootY,
      lie:pose.lie,sit:pose.sit,rear:pose.rear,jaw:pose.jaw,
      spineArch:pose.spineArch,spineCurve:pose.spineCurve,
      count:COUNT,total:TOTAL,page:document.body.dataset.page
    };
  },
  perches:function(){
    collectPerches();
    return perches.map(function(p,i){
      return {index:i,id:p.id,label:p.label,kind:p.kind,left:Math.round(p.left),right:Math.round(p.right),top:Math.round(p.top),bottom:Math.round(p.bottom),width:Math.round(p.width),height:Math.round(p.height),lineIndex:p.lineIndex};
    });
  },
  triggerAction:function(name){
    collectPerches();
    if(!curPerch&&perches.length){
      curPerch=perches[0];
      var b=perchBounds(curPerch);
      px=b.cx;ground=curPerch.top;py=ground;
    }
    introStep=6;
    if(REACTIONS.indexOf(name)!==-1){
      return triggerRandomReaction(px+face*90,name);
    }
    if(PERCH_ACTIONS.indexOf(name)!==-1){
      pickPerchAction(name);return action;
    }
    return triggerRandomReaction();
  },
  triggerLeapTo:function(idxOrLabel){
    collectPerches();
    var target=findPerchByQuery(idxOrLabel);
    if(!target)return false;
    if(!curPerch&&perches.length){
      curPerch=perches[0];
      var b=perchBounds(curPerch);
      px=b.cx;ground=curPerch.top;py=ground;
    }
    introStep=6;
    startTransition(target,'leap');
    return true;
  },
  triggerStepTo:function(idxOrLabel,kind){
    collectPerches();
    var target=findPerchByQuery(idxOrLabel);
    if(!target)return false;
    if(!curPerch&&perches.length){
      curPerch=perches[0];
      var b=perchBounds(curPerch);
      px=b.cx;ground=curPerch.top;py=ground;
    }
    introStep=6;
    startTransition(target,kind||'step_down');
    return true;
  },
  placeOn:function(idxOrLabel,frac){
    collectPerches();
    var p=findPerchByQuery(idxOrLabel);
    if(!p)return false;
    curPerch=p;
    var b=perchBounds(p);
    px=lerp(b.minX,b.maxX,frac===undefined?0.5:frac);
    ground=p.top;py=ground;
    introStep=6;
    return true;
  },
  bones:function(){return Array.from(wp)},
  _set:function(o){
    if(o.manual!==undefined)manualPose=!!o.manual;
    if(o.px!==undefined)px=o.px;
    if(o.py!==undefined){py=o.py;ground=o.py;}
    if(o.scale!==undefined)scale=o.scale;
    if(o.face!==undefined)face=o.face;
    if(o.yaw!==undefined)pose.yaw=o.yaw;
    if(o.pitch!==undefined)pose.pitch=o.pitch;
    if(o.rootY!==undefined)pose.rootY=o.rootY;
    if(o.lie!==undefined){pose.lie=o.lie;if(o.lie>0.5)setFeetLie(1);}
    if(o.sit!==undefined)pose.sit=o.sit;
    if(o.rear!==undefined)pose.rear=o.rear;
    if(o.spineArch!==undefined)pose.spineArch=o.spineArch;
    if(o.spineCurve!==undefined)pose.spineCurve=o.spineCurve;
    if(o.jaw!==undefined)pose.jaw=o.jaw;
    if(o.ear!==undefined)pose.ear=o.ear;
    if(o.headYaw!==undefined)pose.headYaw=o.headYaw;
    if(o.headPitch!==undefined)pose.headPitch=o.headPitch;
    if(o.state!==undefined){state=o.state;stateT=o.stateT||0;}
  }
};
window.__panther=api;
window.Panther=api;
})();
