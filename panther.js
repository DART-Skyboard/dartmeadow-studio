/* DART Meadow Studio: the Blue Panther (v14 — full-breadth 3D muscular cloud,
   38-bone dense spine/ribcage rig, strict one-way anatomical quadruped leg IK,
   true 3D curl-and-step turnarounds with zero mirror flipping, expressive 3D
   mood-driven tail motion, and Web Audio big-cat vocals).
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

/* ---------------- 38-bone dense spine/ribcage quadruped skeleton ---------------- */
var B={
  pelvis:0,
  lumbar1:1,lumbar2:2,
  rib1:3,rib2:4,rib3:5,
  chest:6,
  neck1:7,neck2:8,
  head:9,jaw:10,earN:11,earF:12,
  tail0:13,tail1:14,tail2:15,tail3:16,tail4:17,tail5:18,tail6:19,
  FNs:20,FNu:21,FNf:22,FNp:23,
  FFs:24,FFu:25,FFf:26,FFp:27,
  RNh:28,RNt:29,RNs:30,RNk:31,RNp:32,
  RFh:33,RFt:34,RFs:35,RFk:36,RFp:37,
  ribCage1:38,ribCage2:39,ribCage3:40,sternum:41,ribNear:42,ribFar:43,
  tail7:44,tail8:45,tail9:46,tail10:47,tail11:48,tail12:49,tail13:50
};
var NB=51;
var TAIL_IDS=[13,14,15,16,17,18,19,44,45,46,47,48,49,50];
var parent=[
  -1, 0,1, 2,3,4, 5, 6,7, 8, 9,9,9,
  0,13,14,15,16,17,18,
  6,20,21,22,
  6,24,25,26,
  0,28,29,30,31,
  0,33,34,35,36,
  3,4,5,6,4,4,
  19,44,45,46,47,48,49
];
var rest=new Float32Array(NB*3);

/* 100% bilaterally symmetric 3D quadruped legs (FN=+Z left, FF=-Z right; RN=+Z left, RF=-Z right) */
var LEGS=[
  {ids:[B.FNs,B.FNu,B.FNf,B.FNp],front:true,near:true,phase:0.25,cx:0.42,stride:0.32,liftH:0.12},
  {ids:[B.FFs,B.FFu,B.FFf,B.FFp],front:true,near:false,phase:0.75,cx:0.42,stride:0.32,liftH:0.12},
  {ids:[B.RNh,B.RNt,B.RNs,B.RNk,B.RNp],front:false,near:true,phase:0.00,cx:-0.56,stride:0.32,liftH:0.11},
  {ids:[B.RFh,B.RFt,B.RFs,B.RFk,B.RFp],front:false,near:false,phase:0.50,cx:-0.56,stride:0.32,liftH:0.11}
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

/* ---------------- shaders (pure 3D yaw, zero mirror flip!) ---------------- */
/* Coral v25: 4-bone GPU skinning shader (adapted from dartsolarpunk/coral tools/bake-panther.py top-4 skinning) */
var VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec3 aC;
layout(location=3) in vec4 aB;
layout(location=4) in vec3 aW;
layout(location=5) in float aS;
uniform mat4 uBone[51];
uniform float uScaleP;
uniform vec2 uView;
uniform vec2 uOrg;
uniform float uScale;
uniform float uYaw;
uniform float uPx;
uniform float uTime;
uniform float uFlare;
uniform float uAlpha;
out vec3 vC;out float vA;
void main(){
  vec3 pos=aP*uScaleP;
  int b0=int(aB.x+0.5),b1=int(aB.y+0.5),b2=int(aB.z+0.5),b3=int(aB.w+0.5);
  float w0=aW.x,w1=aW.y,w2=aW.z,w3=max(0.,1.-w0-w1-w2);
  vec3 p=(uBone[b0]*vec4(pos,1.)).xyz*w0+(uBone[b1]*vec4(pos,1.)).xyz*w1+(uBone[b2]*vec4(pos,1.)).xyz*w2+(uBone[b3]*vec4(pos,1.)).xyz*w3;
  vec3 n=normalize((mat3(uBone[b0])*aN)*w0+(mat3(uBone[b1])*aN)*w1+(mat3(uBone[b2])*aN)*w2+(mat3(uBone[b3])*aN)*w3+1e-4);
  float cy=cos(uYaw),sy=sin(uYaw);
  float x2=p.x*cy+p.z*sy;
  float z2=-p.x*sy+p.z*cy;
  float nx=n.x*cy+n.z*sy;
  float nz=-n.x*sy+n.z*cy;
  float persp=1.0/(1.0-clamp(z2,-1.8,1.8)*0.10);
  float sx=uOrg.x+x2*uScale*persp;
  float syy=uOrg.y-(0.48+(p.y-0.48)*persp)*uScale;
  float ndcZ=clamp(-z2*0.36,-0.95,0.95);
  gl_Position=vec4(sx/uView.x*2.-1.,1.-syy/uView.y*2.,ndcZ,1.);
  float rim=pow(1.-abs(nz),2.3);
  float lit=clamp(nx*-0.18+n.y*0.50+nz*0.62,0.,1.);
  float luma=dot(aC,vec3(0.21,0.72,0.07));
  vec3 col=aC*(0.76+0.44*lit)+vec3(0.14,0.68,1.0)*rim*0.26*smoothstep(0.06,0.35,luma);
  float seed=fract(sin(dot(pos.xy,vec2(127.1,311.7)))*43758.5453);
  float tw=1.+0.07*sin(uTime*(1.8+2.4*seed)+seed*50.);
  col*=tw;
  col+=vec3(0.18,0.65,1.0)*uFlare*(0.30+0.70*rim);
  float depthFade=mix(0.76,1.0,smoothstep(-0.55,0.35,z2));
  vC=col;
  vA=uAlpha*depthFade;
  gl_PointSize=clamp(uPx*persp*(0.62+0.88*aS)*(1.0+0.18*rim),1.0,uPx*2.25);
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

/* Fetch binary cloud (v12: full 3D muscular breadth, 38-bone dense spine, seamless solid-shell & kink-free tail) */
var binUrl='/forms/panther.bin?v=27';
var binFormat='PNT4';
fetch(binUrl).then(function(r){if(!r.ok)throw new Error('panther.bin '+r.status);return r.arrayBuffer()}).then(function(buf){
  var dv=new DataView(buf);
  var magic=dv.getUint32(0,true);
  var is4=(magic===0x504E5434);
  if(!is4&&magic!==0x504E5448)throw new Error('bad panther magic');
  binFormat=is4?'PNT4':'PNTH';
  TOTAL=dv.getUint32(4,true);
  SCALE_P=dv.getFloat32(8,true);
  var restOff=16;
  for(var i=0;i<NB*3;i++)rest[i]=dv.getFloat32(restOff+i*4,true);

  var dataOff=restOff+NB*3*4;
  var S=is4?20:16;
  var vertBytes=new Uint8Array(buf,dataOff,TOTAL*S);

  gl.bindVertexArray(vao);
  var vbo=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,vertBytes,gl.STATIC_DRAW);
  gl.vertexAttribPointer(0,3,gl.SHORT,true,S,0);gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(1,3,gl.BYTE,true,S,6);gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(2,3,gl.UNSIGNED_BYTE,true,S,9);gl.enableVertexAttribArray(2);
  if(is4){
    gl.vertexAttribPointer(3,4,gl.UNSIGNED_BYTE,false,S,12);gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(4,3,gl.UNSIGNED_BYTE,true,S,16);gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(5,1,gl.UNSIGNED_BYTE,true,S,19);gl.enableVertexAttribArray(5);
  }else{
    gl.vertexAttribPointer(3,2,gl.UNSIGNED_BYTE,false,S,12);gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(4,1,gl.UNSIGNED_BYTE,true,S,14);gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(5,1,gl.UNSIGNED_BYTE,true,S,15);gl.enableVertexAttribArray(5);
  }
  gl.bindVertexArray(null);

  COUNT=mobile?Math.min(TOTAL,52000):TOTAL;
  ready=true;
  if(!run)run=requestAnimationFrame(frame);
}).catch(function(e){console.warn('panther load',e);cv.remove()});

/* ---------------- Real Big-Cat Audio Engine (preloaded real recordings via Web Audio + HTMLAudio fallback) ---------------- */
var SOUND_FILES={
  growl:['/sounds/panther_growl_1.mp3?v=27','/sounds/panther_growl_2.mp3?v=27'],
  snarl:['/sounds/panther_growl_2.mp3?v=27'],
  rumble:['/sounds/panther_growl_1.mp3?v=27']
};
var ALL_SOUND_URLS=['/sounds/panther_growl_1.mp3?v=27','/sounds/panther_growl_2.mp3?v=27'];
var audioCtx=null;
var rawAudio={};
var decodedAudio={};
var activeSrc=null;
var lastSound={kind:null,url:null,count:0,fetched:0,decoded:0,ctxState:'uninitialized'};

/* Eagerly preload compact MP3 buffers (85 KB total) so first click playback is instant */
ALL_SOUND_URLS.forEach(function(url){
  fetch(url).then(function(r){
    if(!r.ok)throw new Error('sound '+r.status);
    return r.arrayBuffer();
  }).then(function(buf){
    rawAudio[url]=buf;
    lastSound.fetched=Object.keys(rawAudio).length;
    if(audioCtx)decodeOne(url);
  }).catch(function(){});
});

function decodeOne(url){
  if(!audioCtx||!rawAudio[url]||decodedAudio[url])return Promise.resolve(decodedAudio[url]||null);
  return audioCtx.decodeAudioData(rawAudio[url].slice(0)).then(function(ab){
    decodedAudio[url]=ab;
    lastSound.decoded=Object.keys(decodedAudio).length;
    return ab;
  }).catch(function(){return null;});
}

function ensureAudio(){
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  if(!audioCtx){
    audioCtx=new AC();
    ALL_SOUND_URLS.forEach(function(u){if(rawAudio[u])decodeOne(u);});
  }
  if(audioCtx.state==='suspended'){
    try{audioCtx.resume().catch(function(){});}catch(e){}
  }
  lastSound.ctxState=audioCtx.state;
  return audioCtx;
}

function playDecoded(ctx,ab,kind,url){
  if(activeSrc){try{activeSrc.stop();}catch(e){} activeSrc=null;}
  var src=ctx.createBufferSource();
  src.buffer=ab;
  src.playbackRate.value=0.93+Math.random()*0.14;
  var gain=ctx.createGain();
  gain.gain.value=(kind==='rumble')?0.58:0.72;
  src.connect(gain);
  gain.connect(ctx.destination);
  src.start(0);
  activeSrc=src;
  src.onended=function(){if(activeSrc===src)activeSrc=null;};
  lastSound.kind=kind;
  lastSound.url=url;
  lastSound.count+=1;
  lastSound.ctxState=ctx.state;
}

function playFallbackAudio(url,kind){
  try{
    var el=new Audio(url);
    el.volume=(kind==='rumble')?0.58:0.72;
    el.playbackRate=0.94+Math.random()*0.12;
    var p=el.play();
    if(p&&p.catch)p.catch(function(){});
    lastSound.kind=kind;
    lastSound.url=url;
    lastSound.count+=1;
  }catch(e){}
}

function playVocal(kind){
  try{
    var list=SOUND_FILES[kind]||SOUND_FILES.growl;
    var url=list[(Math.random()*list.length)|0];
    var ctx=ensureAudio();
    if(ctx&&decodedAudio[url]){
      playDecoded(ctx,decodedAudio[url],kind,url);
      return;
    }
    if(ctx&&rawAudio[url]){
      decodeOne(url).then(function(ab){
        if(ab)playDecoded(ctx,ab,kind,url);
        else playFallbackAudio(url,kind);
      });
      return;
    }
    playFallbackAudio(url,kind);
  }catch(e){}
}

/* ---------------- helpers ---------------- */
function clamp(v,a,b){return v<a?a:(v>b?b:v)}
function lerp(a,b,t){return a+(b-a)*t}
function smoothstep(t){t=clamp(t,0,1);return t*t*(3-2*t)}
function wrapAng(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a}

/* ---------------- pose, heading & strict anatomical quadruped IK ---------------- */
var YAW_R=-0.22;              /* facing right (+X), slight heroic 3/4 toward viewer */
var YAW_L=-Math.PI+0.22;      /* facing left (-X), slight heroic 3/4 toward viewer */
var headingDir=1;             /* +1 = right, -1 = left; NEVER mirror-flipped! */
function headingYaw(d){return d>=0?YAW_R:YAW_L}

var pose={
  rootY:0.77,pitch:0,spineArch:0,spineCurve:0,walkSway:0,
  lie:0,sit:0,rear:0,
  headYaw:0,headPitch:0,jaw:0,ear:0,
  yaw:YAW_R
};
var feet=[
  {x:0.84,y:0.04,lift:0},
  {x:0.30,y:0.05,lift:0},
  {x:-0.98,y:0.05,lift:0},
  {x:-0.66,y:0.05,lift:0}
];
var allowLowFeet=false;
var depthZ=0; /* 0 = foreground UI plane, 0.85 = deep background 3D Meadow */
var shoulderLiftL=0,shoulderLiftR=0; /* alternating shoulder-blade glide while chest stays rock-solid */

/* ---------------- 35-Clip Mocap/Keyframe Library & Seamless Cross-Fade Blender ---------------- */
var CLIP_LIB=null;
fetch('/forms/panther_clips.json?v=27').then(function(r){if(!r.ok)throw new Error('clips '+r.status);return r.json()}).then(function(j){
  CLIP_LIB=j&&j.clips?j.clips:null;
}).catch(function(){});

var clipPlayer={
  active:false,
  name:null,t:0,dur:1,loop:false,
  prevName:null,prevT:0,fadeT:0,fadeDur:0.20,
  queue:[],onDone:null
};

function sampleClip(name,tSec){
  if(!CLIP_LIB||!CLIP_LIB[name])return null;
  var c=CLIP_LIB[name];
  var keys=c.keys;
  if(!keys||!keys.length)return null;
  var dur=Math.max(0.05,c.dur||1);
  var u=c.loop?((tSec/dur)%1):clamp(tSec/dur,0,1);
  if(u<0)u+=1;
  var k0=keys[0],k1=keys[keys.length-1];
  for(var i=0;i<keys.length-1;i++){
    if(u>=keys[i].t&&u<=keys[i+1].t){k0=keys[i];k1=keys[i+1];break;}
  }
  var span=Math.max(1e-4,k1.t-k0.t);
  var f=smoothstep((u-k0.t)/span);
  var ft=[];
  for(var L=0;L<4;L++){
    ft.push([
      lerp(k0.ft[L][0],k1.ft[L][0],f),
      lerp(k0.ft[L][1],k1.ft[L][1],f),
      lerp(k0.ft[L][2],k1.ft[L][2],f)
    ]);
  }
  return {
    rY:lerp(k0.rY,k1.rY,f),pi:lerp(k0.pi,k1.pi,f),ar:lerp(k0.ar,k1.ar,f),cu:lerp(k0.cu,k1.cu,f),
    hy:lerp(k0.hy,k1.hy,f),hp:lerp(k0.hp,k1.hp,f),jw:lerp(k0.jw,k1.jw,f),ea:lerp(k0.ea,k1.ea,f),
    sL:lerp(k0.sL,k1.sL,f),sR:lerp(k0.sR,k1.sR,f),ft:ft,tail:c.tail||'idle',low:!!c.low
  };
}

function blendSamples(a,b,f){
  if(!a)return b;if(!b)return a;
  var ft=[];
  for(var L=0;L<4;L++){
    ft.push([lerp(a.ft[L][0],b.ft[L][0],f),lerp(a.ft[L][1],b.ft[L][1],f),lerp(a.ft[L][2],b.ft[L][2],f)]);
  }
  return {
    rY:lerp(a.rY,b.rY,f),pi:lerp(a.pi,b.pi,f),ar:lerp(a.ar,b.ar,f),cu:lerp(a.cu,b.cu,f),
    hy:lerp(a.hy,b.hy,f),hp:lerp(a.hp,b.hp,f),jw:lerp(a.jw,b.jw,f),ea:lerp(a.ea,b.ea,f),
    sL:lerp(a.sL,b.sL,f),sR:lerp(a.sR,b.sR,f),ft:ft,tail:b.tail,low:a.low||b.low
  };
}

function startClip(name,fadeDur){
  if(!CLIP_LIB||!CLIP_LIB[name])return false;
  var c=CLIP_LIB[name];
  clipPlayer.prevName=clipPlayer.active?clipPlayer.name:null;
  clipPlayer.prevT=clipPlayer.t;
  clipPlayer.name=name;
  clipPlayer.t=0;
  clipPlayer.dur=c.dur||1;
  clipPlayer.loop=!!c.loop;
  clipPlayer.fadeT=0;
  clipPlayer.fadeDur=fadeDur===undefined?0.20:fadeDur;
  clipPlayer.active=true;
  return true;
}

function stepClipPlayer(dt){
  if(!clipPlayer.active||!CLIP_LIB||!CLIP_LIB[clipPlayer.name])return false;
  clipPlayer.t+=dt;
  clipPlayer.fadeT+=dt;
  var cur=sampleClip(clipPlayer.name,clipPlayer.t);
  var out=cur;
  if(clipPlayer.prevName&&clipPlayer.fadeT<clipPlayer.fadeDur){
    var prev=sampleClip(clipPlayer.prevName,clipPlayer.prevT+clipPlayer.fadeT);
    out=blendSamples(prev,cur,smoothstep(clipPlayer.fadeT/Math.max(0.01,clipPlayer.fadeDur)));
  }else{
    clipPlayer.prevName=null;
  }
  if(out){
    pose.rootY=out.rY;pose.pitch=out.pi;pose.spineArch=out.ar;pose.spineCurve=out.cu;
    pose.headYaw=out.hy;pose.headPitch=out.hp;pose.jaw=out.jw;pose.ear=out.ea;
    pose.lie=0;pose.sit=0;pose.rear=0;
    shoulderLiftL=out.sL;shoulderLiftR=out.sR;
    setTailMood(out.tail);
    allowLowFeet=out.low;
    for(var L=0;L<4;L++){
      feet[L].x=out.ft[L][0];feet[L].y=out.ft[L][1];feet[L].lift=out.ft[L][2];
    }
  }
  if(!clipPlayer.loop&&clipPlayer.t>=clipPlayer.dur){
    if(clipPlayer.queue.length){
      var nextName=clipPlayer.queue.shift();
      startClip(nextName,0.16);
    }else{
      clipPlayer.active=false;
      if(clipPlayer.onDone){var cb=clipPlayer.onDone;clipPlayer.onDone=null;cb();}
    }
  }
  return true;
}

/* Expressive 3D mood-driven & randomized FK tail controller */
var tailMood='idle'; /* 'stalk' | 'play' | 'alert' | 'idle' */
var tailMotif='swirl_cw';
var tailMotifT=0;
var TAIL_MOTIFS=['swirl_cw','swirl_ccw','figure8','lazy_curl','sweeping_wave'];
/* ---------------- LOD Tessellation Fine-Contact Resolver ----------------
   Adapted from dartsolarpunk/coral (src/core/touch.js — "Justin's Tessera projection idea"):
   - Builds a rest-space spatial hash grid over volumetric particle assets (tree.bin / meadow.bin)
     so live orbiting and swaying require zero rebuild.
   - Fits local tangent plane & surface normal per probe, estimates curvature bulge maxRise,
     and refines with curvature-adaptive LOD n = clamp(ceil(sqrt(maxRise / 0.0006)), 1, 12)
     (n = 1 on flat patches) backed by a 160-slot recycled patch cache.
   - Provides top-K deduplicated contact planes with rim-normal rounding (cos < 0.97)
     plus feel(asset, origin, dir, reach, depth) and HTML ledge fine-contact surfaces. */
/* ---------------- Dynamic Adaptive Tessera Projection Fine-Contact Engine ----------------
   Adapted from dartsolarpunk/coral (src/core/touch.js — Justin Venable's Tessera projection):
   - Rest-space spatial grid over volumetric point clouds (tree.bin / meadow.bin untouched!)
     so live orbiting and swaying require zero grid rebuilds.
   - Gaussian-weighted Moving Least Squares (MLS) tangent frame (C^1-continuous as probes move,
     zero discrete nearest-point neighborhood pops).
   - Dynamic local 2D octant fan triangulation in the local tangent frame (no pi constants).
   - Curvature & branch-feature complexity evaluation using dartsolarpunk/coral's exact curved
     height projection: h = max(0, 0.5 * sum(-w_k * ((x - P_k) . N_k) * (N_k . faceNormal))).
   - Automatically scales Tessera sub-patch resolution n in [2..16] (STRAY = 0.00035) on curved
     branches, trunk-branch forks, and bark intrusions, backed by a 192-slot recycled patch cache. */
var FineContact=(function(){
  var CELL=0.18,STRAY=0.00035,MAX_LOD=16,MIN_LOD=2,CACHE_SLOTS=192;
  var grids={};
  var patchCache=new Array(CACHE_SLOTS);
  var patchCursor=0;
  var lastStats={queries:0,maxLod:1,activeLod:1,cacheHits:0,triangulatedPatches:0,indexed:[]};

  function cellKey(ix,iy,iz){return (ix*73856093)^(iy*19349663)^(iz*83492791);}

  function ensureGrid(name){
    if(grids[name])return grids[name];
    var ad=window.__studioAssetData&&window.__studioAssetData[name];
    if(!ad||!ad.pos||!ad.count)return null;
    var pos=ad.pos,nrm=ad.nrm,cnt=ad.count;
    var map=new Map();
    for(var i=0;i<cnt;i++){
      var j=i*3;
      var ix=Math.floor(pos[j]/CELL),iy=Math.floor(pos[j+1]/CELL),iz=Math.floor(pos[j+2]/CELL);
      var k=cellKey(ix,iy,iz);
      var arr=map.get(k);
      if(!arr){arr=[];map.set(k,arr);}
      if(arr.length<36)arr.push(i);
    }
    var g={name:name,pos:pos,nrm:nrm,map:map,count:cnt};
    grids[name]=g;
    if(lastStats.indexed.indexOf(name)<0)lastStats.indexed.push(name);
    return g;
  }

  /* Measure local branch-fork & curvature complexity from TREE_CAPS so branch junctions
     and curved limbs automatically boost Tessera sub-patch resolution without touching tree.bin */
  function treeFeatureComplexity(qx,qy,qz){
    var tc=window.__studioTreeCaps;
    if(!tc)return 0;
    var boost=0;
    /* Trunk-to-branch fork region around top of trunk (0.11, -0.42, 0.04) */
    if(tc.trunk&&tc.trunk.length){
      var top=tc.trunk[tc.trunk.length-1];
      var df=Math.hypot(qx-top[0],qy-top[1],qz-top[2]);
      if(df<0.55)boost=Math.max(boost,(1-df/0.55)*0.055);
    }
    if(tc.branches){
      for(var bi=0;bi<tc.branches.length;bi++){
        var br=tc.branches[bi];
        for(var k=0;k<br.length;k++){
          var p=br[k];
          var d=Math.hypot(qx-p[0],qy-p[1],qz-p[2]);
          if(d<p[3]+0.38){
            var prox=1-d/(p[3]+0.38);
            /* High curvature at branch bends & tighter limb radii need finer Tessera resolution */
            var invR=clamp(0.18/Math.max(0.08,p[3]),0.5,1.8);
            boost=Math.max(boost,prox*0.042*invR);
          }
        }
      }
    }
    return boost;
  }

  /* Octant index 0..7 in local tangent plane (u, v) — zero pi constants */
  function octantIndex(u,v){
    var au=Math.abs(u),av=Math.abs(v);
    if(u>=0){
      if(v>=0)return au>=av?0:1;
      return au>=av?7:6;
    }else{
      if(v>=0)return av>=au?2:3;
      return au>=av?4:5;
    }
  }

  /* Curved Tessera height rise over flat triangle (A, B, C) from dartsolarpunk/coral src/core/touch.js:
     h = max(0, 0.5 * sum(-w_k * ((x - P_k) . N_k) * (N_k . faceNormal))) */
  function tesseraRise(u,v,w,x,y,z,ax,ay,az,anx,any,anz,bx,by,bz,bnx,bny,bnz,cx,cy,cz,cnx,cny,cnz,fx,fy,fz){
    var h=0;
    h-=u*((x-ax)*anx+(y-ay)*any+(z-az)*anz)*(anx*fx+any*fy+anz*fz);
    h-=v*((x-bx)*bnx+(y-by)*bny+(z-bz)*bnz)*(bnx*fx+bny*fy+bnz*fz);
    h-=w*((x-cx)*cnx+(y-cy)*cny+(z-cz)*cnz)*(cnx*fx+cny*fy+cnz*fz);
    return h>0?h*0.5:0;
  }

  function queryPatch(g,qx,qy,qz,rad){
    var r2=rad*rad;
    var inv2Sig2=1/(2*(rad*0.44)*(rad*0.44));
    var cx0=Math.floor((qx-rad)/CELL),cx1=Math.floor((qx+rad)/CELL);
    var cy0=Math.floor((qy-rad)/CELL),cy1=Math.floor((qy+rad)/CELL);
    var cz0=Math.floor((qz-rad)/CELL),cz1=Math.floor((qz+rad)/CELL);
    var cacheKey=g.count+'_'+(Math.round(qx*64))+'_'+(Math.round(qy*64))+'_'+(Math.round(qz*64));
    for(var c=0;c<CACHE_SLOTS;c++){
      var pe=patchCache[c];
      if(pe&&pe.key===cacheKey){lastStats.cacheHits++;lastStats.activeLod=pe.lodN;return pe;}
    }
    var pos=g.pos,nrm=g.nrm;
    var sumW=0,mx=0,my=0,mz=0,nx=0,ny=0,nz=0,nPts=0;
    var neigh=[];
    for(var ix=cx0;ix<=cx1;ix++){
      for(var iy=cy0;iy<=cy1;iy++){
        for(var iz=cz0;iz<=cz1;iz++){
          var arr=g.map.get(cellKey(ix,iy,iz));
          if(!arr)continue;
          for(var a=0;a<arr.length;a++){
            var j=arr[a]*3;
            var dx=pos[j]-qx,dy=pos[j+1]-qy,dz=pos[j+2]-qz;
            var d2=dx*dx+dy*dy+dz*dz;
            if(d2>r2)continue;
            /* Smooth Gaussian MLS weight: decays smoothly toward 0 at boundary -> zero pops */
            var w=Math.exp(-d2*inv2Sig2);
            sumW+=w;
            mx+=pos[j]*w;my+=pos[j+1]*w;mz+=pos[j+2]*w;
            nx+=nrm[j]*w;ny+=nrm[j+1]*w;nz+=nrm[j+2]*w;
            if(neigh.length<48)neigh.push(j,w);
            nPts++;
          }
        }
      }
    }
    if(nPts===0||sumW<=1e-8)return null;
    mx/=sumW;my/=sumW;mz/=sumW;
    var nl=Math.hypot(nx,ny,nz);
    if(nl>1e-4){nx/=nl;ny/=nl;nz/=nl;}else{nx=0;ny=1;nz=0;}

    /* Deterministic orthonormal tangent frame (T1, T2) around smooth MLS normal N0 */
    var axRef=Math.abs(ny)<0.9?0:1,ayRef=Math.abs(ny)<0.9?1:0,azRef=0;
    var t1x=ayRef*nz-azRef*ny,t1y=azRef*nx-axRef*nz,t1z=axRef*ny-ayRef*nx;
    var t1l=Math.hypot(t1x,t1y,t1z)||1;t1x/=t1l;t1y/=t1l;t1z/=t1l;
    var t2x=ny*t1z-nz*t1y,t2y=nz*t1x-nx*t1z,t2z=nx*t1y-ny*t1x;

    /* Dynamic local 2D octant fan triangulation around M in (T1, T2) */
    var octW=new Float32Array(8),octX=new Float32Array(8),octY=new Float32Array(8),octZ=new Float32Array(8);
    var octNx=new Float32Array(8),octNy=new Float32Array(8),octNz=new Float32Array(8);
    for(var ni=0;ni<neigh.length;ni+=2){
      var j2=neigh[ni],w2=neigh[ni+1];
      var rx0=pos[j2]-mx,ry0=pos[j2+1]-my,rz0=pos[j2+2]-mz;
      var u=rx0*t1x+ry0*t1y+rz0*t1z;
      var v=rx0*t2x+ry0*t2y+rz0*t2z;
      if(u*u+v*v<1e-6)continue;
      var oc=octantIndex(u,v);
      octW[oc]+=w2;
      octX[oc]+=pos[j2]*w2;octY[oc]+=pos[j2+1]*w2;octZ[oc]+=pos[j2+2]*w2;
      octNx[oc]+=nrm[j2]*w2;octNy[oc]+=nrm[j2+1]*w2;octNz[oc]+=nrm[j2+2]*w2;
    }
    var ring=[];
    for(var o=0;o<8;o++){
      if(octW[o]>1e-6){
        var iw=1/octW[o];
        var rnx=octNx[o]*iw,rny=octNy[o]*iw,rnz=octNz[o]*iw;
        var rnl=Math.hypot(rnx,rny,rnz)||1;
        ring.push({x:octX[o]*iw,y:octY[o]*iw,z:octZ[o]*iw,nx:rnx/rnl,ny:rny/rnl,nz:rnz/rnl});
      }
    }

    /* Evaluate curved Tessera height rise across all local fan triangles (M, P_k, P_{k+1})
       and project probe onto the highest-support triangulated sub-patch */
    var maxRise=0,triCount=0;
    var outX=mx,outY=my,outZ=mz,outNx=nx,outNy=ny,outNz=nz;
    var qu=(qx-mx)*t1x+(qy-my)*t1y+(qz-mz)*t1z;
    var qv=(qx-mx)*t2x+(qy-my)*t2y+(qz-mz)*t2z;
    var bestTri=null,bestTriD2=1e9;

    if(ring.length>=3){
      triCount=ring.length;
      for(var ti=0;ti<ring.length;ti++){
        var B=ring[ti],C=ring[(ti+1)%ring.length];
        var abx=B.x-mx,aby=B.y-my,abz=B.z-mz;
        var acx=C.x-mx,acy=C.y-my,acz=C.z-mz;
        var fx=aby*acz-abz*acy,fy=abz*acx-abx*acz,fz=abx*acy-aby*acx;
        var fl=Math.hypot(fx,fy,fz);
        if(fl<1e-6)continue;
        fx/=fl;fy/=fl;fz/=fl;
        if((nx+B.nx+C.nx)*fx+(ny+B.ny+C.ny)*fy+(nz+B.nz+C.nz)*fz<0){fx=-fx;fy=-fy;fz=-fz;}
        /* Evaluate Tessera rise at edge midpoints & centroid */
        var r1=tesseraRise(0.5,0.5,0, (mx+B.x)*0.5,(my+B.y)*0.5,(mz+B.z)*0.5, mx,my,mz,nx,ny,nz, B.x,B.y,B.z,B.nx,B.ny,B.nz, C.x,C.y,C.z,C.nx,C.ny,C.nz, fx,fy,fz);
        var r2=tesseraRise(0,0.5,0.5, (B.x+C.x)*0.5,(B.y+C.y)*0.5,(B.z+C.z)*0.5, mx,my,mz,nx,ny,nz, B.x,B.y,B.z,B.nx,B.ny,B.nz, C.x,C.y,C.z,C.nx,C.ny,C.nz, fx,fy,fz);
        var r3=tesseraRise(0.5,0,0.5, (mx+C.x)*0.5,(my+C.y)*0.5,(mz+C.z)*0.5, mx,my,mz,nx,ny,nz, B.x,B.y,B.z,B.nx,B.ny,B.nz, C.x,C.y,C.z,C.nx,C.ny,C.nz, fx,fy,fz);
        var r4=tesseraRise(1/3,1/3,1/3,(mx+B.x+C.x)/3,(my+B.y+C.y)/3,(mz+B.z+C.z)/3, mx,my,mz,nx,ny,nz, B.x,B.y,B.z,B.nx,B.ny,B.nz, C.x,C.y,C.z,C.nx,C.ny,C.nz, fx,fy,fz);
        var tr=Math.max(r1,r2,r3,r4);
        if(tr>maxRise)maxRise=tr;

        /* Project probe (qu, qv) onto 2D triangle ((0,0), (bu,bv), (cu,cv)) */
        var bu=abx*t1x+aby*t1y+abz*t1z,bv=abx*t2x+aby*t2y+abz*t2z;
        var cu=acx*t1x+acy*t1y+acz*t1z,cv=acx*t2x+acy*t2y+acz*t2z;
        var det=bu*cv-bv*cu;
        if(Math.abs(det)<1e-6)continue;
        var bvW=clamp((qu*cv-qv*cu)/det,0,1);
        var cwW=clamp((bu*qv-bv*qu)/det,0,1);
        if(bvW+cwW>1){var invS=1/(bvW+cwW);bvW*=invS;cwW*=invS;}
        var auW=1-bvW-cwW;
        var pu=bu*bvW+cu*cwW,pv=bv*bvW+cv*cwW;
        var pd2=(qu-pu)*(qu-pu)+(qv-pv)*(qv-pv);
        if(pd2<bestTriD2){
          bestTriD2=pd2;
          bestTri={B:B,C:C,fx:fx,fy:fy,fz:fz,u:auW,v:bvW,w:cwW};
        }
      }
      lastStats.triangulatedPatches++;
    }

    /* Automatic Tessera LOD scaling n in [2..16]: curvature rise + branch-fork complexity */
    var featBoost=g.name==='tree'?treeFeatureComplexity(qx,qy,qz):0;
    var effRise=maxRise+featBoost;
    var lodN=effRise>STRAY?clamp(Math.ceil(Math.sqrt(effRise/STRAY)),MIN_LOD,MAX_LOD):MIN_LOD;
    if(lodN>lastStats.maxLod)lastStats.maxLod=lodN;
    lastStats.activeLod=lodN;

    /* Evaluate curved Tessera sub-patch lattice cell at level lodN on best local fan triangle */
    if(bestTri){
      var B2=bestTri.B,C2=bestTri.C,fx2=bestTri.fx,fy2=bestTri.fy,fz2=bestTri.fz;
      var u0=bestTri.u,v0=bestTri.v,w0=bestTri.w;
      /* Sub-patch lattice barycentric interpolation at resolution lodN */
      var lx=Math.min(v0*lodN,lodN-1e-6),ly=Math.min(w0*lodN,lodN-1e-6);
      var li=Math.floor(lx),lj=Math.floor(ly);
      if(li+lj>lodN-1){if(li>0)li=lodN-1-lj;else lj=lodN-1;}
      var fp=lx-li,fq=ly-lj;
      var vA=li/lodN,wA=lj/lodN,uA=1-vA-wA;
      var vB=(li+1)/lodN,wB=lj/lodN,uB=Math.max(0,1-vB-wB);
      var vC=li/lodN,wC=(lj+1)/lodN,uC=Math.max(0,1-vC-wC);
      var w0s=clamp(1-fp-fq,0,1),w1s=clamp(fp,0,1),w2s=clamp(fq,0,1);
      var wSum=w0s+w1s+w2s||1;w0s/=wSum;w1s/=wSum;w2s/=wSum;
      var su=uA*w0s+uB*w1s+uC*w2s,sv=vA*w0s+vB*w1s+vC*w2s,sw=wA*w0s+wB*w1s+wC*w2s;
      var bx0=mx*su+B2.x*sv+C2.x*sw,by0=my*su+B2.y*sv+C2.y*sw,bz0=mz*su+B2.z*sv+C2.z*sw;
      var hTess=tesseraRise(su,sv,sw,bx0,by0,bz0, mx,my,mz,nx,ny,nz, B2.x,B2.y,B2.z,B2.nx,B2.ny,B2.nz, C2.x,C2.y,C2.z,C2.nx,C2.ny,C2.nz, fx2,fy2,fz2);
      /* Blend 65% Tessera curved triangle surface with 35% smooth MLS centroid for C^1 stability */
      outX=lerp(mx,bx0+fx2*hTess,0.65);
      outY=lerp(my,by0+fy2*hTess,0.65);
      outZ=lerp(mz,bz0+fz2*hTess,0.65);
      outNx=nx*su+B2.nx*sv+C2.nx*sw;
      outNy=ny*su+B2.ny*sv+C2.ny*sw;
      outNz=nz*su+B2.nz*sv+C2.nz*sw;
      var onl=Math.hypot(outNx,outNy,outNz)||1;outNx/=onl;outNy/=onl;outNz/=onl;
    }

    /* Rim-normal rounding when probe offset diverges from local surface normal (cos < 0.97) */
    var odx=qx-outX,ody=qy-outY,odz=qz-outZ,odl=Math.hypot(odx,ody,odz);
    if(odl>1e-4){
      var ux=odx/odl,uy=ody/odl,uz=odz/odl;
      var cosA=ux*outNx+uy*outNy+uz*outNz;
      if(cosA>0&&cosA<0.97){
        var blend=clamp((0.97-cosA)/0.35,0,0.42);
        outNx=lerp(outNx,ux,blend);outNy=lerp(outNy,uy,blend);outNz=lerp(outNz,uz,blend);
        var nl2=Math.hypot(outNx,outNy,outNz)||1;outNx/=nl2;outNy/=nl2;outNz/=nl2;
      }
    }
    var entry={key:cacheKey,x:outX,y:outY,z:outZ,nx:outNx,ny:outNy,nz:outNz,lodN:lodN,triCount:triCount,d:outX*outNx+outY*outNy+outZ*outNz,nPts:nPts};
    patchCache[patchCursor]=entry;
    patchCursor=(patchCursor+1)%CACHE_SLOTS;
    return entry;
  }

  /* Continuous Gaussian-weighted feel() along probe ray: zero discrete step-snapping! */
  function feel(name,ox,oy,oz,ux,uy,uz,reach,depth){
    lastStats.queries++;
    var g=ensureGrid(name);
    if(!g)return null;
    var steps=4,wTot=0,sx=0,sy=0,sz=0,snx=0,sny=0,snz=0,maxL=MIN_LOD,hitCount=0;
    for(var s=0;s<=steps;s++){
      var t=lerp(reach,-depth,s/steps);
      var qx=ox+ux*t,qy=oy+uy*t,qz=oz+uz*t;
      var pe=queryPatch(g,qx,qy,qz,0.28);
      if(!pe)continue;
      var along=(pe.x-ox)*ux+(pe.y-oy)*uy+(pe.z-oz)*uz;
      var dSurf=Math.hypot(pe.x-qx,pe.y-qy,pe.z-qz);
      var err=Math.abs(along-t)+dSurf*0.65;
      var w=Math.exp(-err*err*18.0);
      wTot+=w;
      sx+=pe.x*w;sy+=pe.y*w;sz+=pe.z*w;
      snx+=pe.nx*w;sny+=pe.ny*w;snz+=pe.nz*w;
      if(pe.lodN>maxL)maxL=pe.lodN;
      hitCount++;
    }
    if(hitCount===0||wTot<=1e-8)return null;
    sx/=wTot;sy/=wTot;sz/=wTot;
    var nl=Math.hypot(snx,sny,snz)||1;snx/=nl;sny/=nl;snz/=nl;
    var height=(sx-ox)*ux+(sy-oy)*uy+(sz-oz)*uz;
    return {hit:true,height:height,x:sx,y:sy,z:sz,nx:snx,ny:sny,nz:snz,lodN:maxL};
  }

  function contacts(name,qx,qy,qz,r,slack,maxK){
    lastStats.queries++;
    var g=ensureGrid(name);
    if(!g)return [];
    var pe=queryPatch(g,qx,qy,qz,r+(slack||0.13));
    if(!pe)return [];
    var gap=(qx*pe.nx+qy*pe.ny+qz*pe.nz)-pe.d-r;
    return [{nx:pe.nx,ny:pe.ny,nz:pe.nz,d:pe.d,gap:gap,lodN:pe.lodN}];
  }

  function feelHtml(sx,perch){
    if(!perch)return {y:ground,nx:0,ny:1,slope:0};
    var b=perchBounds(perch);
    var edgeR=18;
    var slope=0,nx=0,ny=1;
    if(sx<b.minX+edgeR){
      var u=clamp((b.minX+edgeR-sx)/edgeR,0,1);
      nx=-u*0.28;ny=Math.sqrt(Math.max(0.1,1-nx*nx));slope=Math.atan2(nx,ny);
    }else if(sx>b.maxX-edgeR){
      var u2=clamp((sx-(b.maxX-edgeR))/edgeR,0,1);
      nx=u2*0.28;ny=Math.sqrt(Math.max(0.1,1-nx*nx));slope=Math.atan2(nx,ny);
    }
    return {y:perch.top,nx:nx,ny:ny,slope:slope};
  }

  return {feel:feel,contacts:contacts,feelHtml:feelHtml,ensureGrid:ensureGrid,stats:function(){return lastStats;}};
})();

/* ---------------- 1/120s-Substepped Damped Direction-Spring Tail Chain ----------------
   Adapted from dartsolarpunk/coral (src/panther/anim-tail.js):
   - 14 straight bind-pose tail bones, fixed 1/120 s substeps (max 6 per frame)
   - Wave propagation from root to tip, gravity droop, root-acceleration inertia
   - Hind-leg/belly self-collision capsules + fine-contact surface planes */
var tailPitch=new Float32Array(14);
var tailYaw=new Float32Array(14);
var tailPV=new Float32Array(14);
var tailYV=new Float32Array(14);
var tailPrevPx=0,tailPrevPy=0,tailVx=0,tailVy=0,tailAx=0,tailAy=0,tailSubstepsLast=0;

function setTailMood(m){
  tailMood=m;
}
function updateTail(dt){
  var dtSafe=Math.max(1e-4,dt);
  if(dt>1e-4){
    var nvx=(px-tailPrevPx)/dtSafe/Math.max(80,scale);
    var nvy=(py-tailPrevPy)/dtSafe/Math.max(80,scale);
    var dax=clamp((nvx-tailVx)/dtSafe,-40,40);
    var day=clamp((nvy-tailVy)/dtSafe,-40,40);
    tailVx=nvx;tailVy=nvy;
    var ak=1-Math.exp(-12*dt);
    tailAx+=(dax-tailAx)*ak;tailAy+=(day-tailAy)*ak;
    tailPrevPx=px;tailPrevPy=py;
  }
  var nSub=dt>1e-5?clamp(Math.ceil(dt*120-0.01),1,6):1;
  var hSub=Math.min(dt/nSub,0.012);
  tailSubstepsLast=nSub;
  var targetP=new Float32Array(14),targetY=new Float32Array(14);
  tailMotifT-=dt;
  if(tailMotifT<=0){
    tailMotif=TAIL_MOTIFS[(Math.random()*TAIL_MOTIFS.length)|0];
    tailMotifT=3.2+Math.random()*3.4;
  }
  var damp=Math.min(1,dt*6.2);
  var curve=pose.spineCurve;
  var rear=pose.rear;
  var lie=pose.lie;
  var onBranch=(state==='tree'&&tree.phase==='lounge');
  var isFast=(state==='tree'&&(tree.phase==='sprint_to_tree'||tree.phase==='sprint_back'))||(state==='transition'&&trans.phase==='move');
  /* Pure zero-rest 14-bone FK: tail bind pose is 100% straight horizontal (-X),
     so +pitch bends DOWNWARD smoothly and -pitch curls UPWARD smoothly with zero kinks! */
  for(var t=0;t<14;t++){
    var u=t/13;
    var tp=0,ty=0;
    if(onBranch){
      /* Relaxed feline tail hanging & swaying gracefully DOWNWARD below the tree branch */
      var phB=time*1.30-t*0.26;
      tp=lerp(0.11,0.03,u)+Math.sin(phB)*(0.018+0.032*u);
      ty=Math.sin(phB*0.75)*(0.025+0.045*u)-curve*0.025;
    }else if(isFast){
      /* Laser-straight horizontal counterbalance tail during explosive sprints & leaps! */
      var phF=time*4.2-t*0.24;
      tp=Math.sin(phF)*(0.010+0.016*u);
      ty=Math.sin(phF*0.8)*(0.016+0.024*u)-curve*0.02;
    }else if(tailMood==='alert'){
      /* Taut straight horizontal root with sharp flicking upturned tip */
      var phA=time*10.5-t*0.30;
      tp=(t<8?0.005:-0.055*(u-0.55))+Math.sin(phA)*(t>=9?0.045:0.008);
      ty=Math.sin(phA*0.9)*(t>=9?0.065:0.012)-curve*0.02;
    }else if(tailMood==='stalk'){
      /* Sleek low downward-sweeping stalking tail with gentle upturned tip */
      var phS=time*1.8-t*0.28;
      tp=lerp(0.10,-0.08,u)+Math.sin(phS)*(0.018+0.028*u);
      ty=Math.sin(phS*0.95)*(0.024+0.046*u)+(t>=10?Math.sin(time*5.8+t*0.6)*0.035:0)-curve*0.025;
    }else if(tailMood==='play'){
      /* Playful smooth upward feline question-mark / single spiral loop + 3D swirl */
      var phP=time*2.4-t*0.27;
      var dirP=(tailMotif==='swirl_ccw'?-1:1);
      tp=-lerp(0.03,0.16,u)+Math.sin(phP)*(0.030+0.042*u);
      ty=Math.cos(phP*0.85)*dirP*(0.035+0.050*u)-curve*0.03;
    }else{
      var phI=time*1.65-t*0.26;
      if(lie>0.35){
        /* Relaxed curled resting tail drooping gently alongside/behind the body */
        tp=lerp(0.08,0.04,u)+Math.sin(phI*0.7)*(0.015+0.025*u);
        ty=(headingDir>=0?-1:1)*(0.035+0.055*u)+Math.sin(phI*0.6)*(0.02+0.03*u);
      }else if(tailMotif==='swirl_cw'||tailMotif==='swirl_ccw'){
        var sgn=tailMotif==='swirl_cw'?1:-1;
        tp=0.02+Math.sin(phI)*(0.045+0.065*u);
        ty=Math.cos(phI)*sgn*(0.040+0.060*u);
      }else if(tailMotif==='figure8'){
        tp=0.025+Math.sin(phI*2.0)*(0.038+0.052*u);
        ty=Math.sin(phI)*(0.042+0.058*u);
      }else if(tailMotif==='lazy_curl'){
        /* Classic smooth feline J-curve: droops gracefully then curls smoothly upward at the tip */
        tp=lerp(0.11,-0.12,u)+Math.sin(phI*0.75)*(0.020+0.028*u);
        ty=Math.sin(phI*0.6)*(0.024+0.038*u);
      }else{
        /* Relaxed straight-to-gentle trailing wave */
        tp=0.025*(1-u)+Math.sin(phI*1.1)*(0.028+0.040*u);
        ty=Math.sin(phI*0.7+0.8)*(0.030+0.046*u);
      }
      ty-=curve*0.025;
    }
    if(rear>0.05){
      /* Smooth downward counterbalance when rearing on hind legs */
      tp+=rear*lerp(0.09,0.03,u);
    }
    targetP[t]=clamp(tp,-0.34,0.34);
    targetY[t]=clamp(ty,-0.30,0.30);
  }
  /* Fixed 1/120s substeps: wave propagation, gravity & root-acceleration inertia, self-collision & surface planes */
  var omBase=isFast?16.5:(onBranch?9.5:12.5);
  var zeta=isFast?0.74:0.68;
  var gravDroop=onBranch?0.022:(pose.rear>0.2?0.020:0.010);
  for(var s=0;s<nSub;s++){
    var cumP=0;
    for(var t=0;t<14;t++){
      var u=t/13;
      var om=omBase*(1.05-0.38*u);
      var waveFollow=t>0?(0.34+0.26*u)*(tailPitch[t-1]-targetP[t-1])*0.22:0;
      var waveYaw=t>0?(0.34+0.26*u)*(tailYaw[t-1]-targetY[t-1])*0.22:0;
      var inertP=clamp(tailAy*(0.008+0.014*u),-0.08,0.08)+gravDroop*(0.4+0.6*u);
      var inertY=clamp(-tailAx*headingDir*(0.006+0.012*u),-0.07,0.07);
      var desP=clamp(targetP[t]+waveFollow+inertP,-0.34,0.34);
      var desY=clamp(targetY[t]+waveYaw+inertY,-0.30,0.30);
      var ap=om*om*(desP-tailPitch[t])-2*zeta*om*tailPV[t];
      var ay=om*om*(desY-tailYaw[t])-2*zeta*om*tailYV[t];
      tailPV[t]+=ap*hSub;tailPitch[t]+=tailPV[t]*hSub;
      tailYV[t]+=ay*hSub;tailYaw[t]+=tailYV[t]*hSub;
      cumP+=tailPitch[t];
      if(!onBranch&&pose.lie<0.4&&cumP>0.72){
        var push=(cumP-0.72)*0.45;
        tailPitch[t]-=push;
        if(tailPV[t]>0)tailPV[t]*=0.4;
        cumP-=push;
      }
      if(t<4&&Math.abs(tailYaw[t])>0.24){tailYaw[t]*=0.92;tailYV[t]*=0.5;}
      tailPitch[t]=clamp(tailPitch[t],-0.34,0.34);
      tailYaw[t]=clamp(tailYaw[t],-0.30,0.30);
    }
  }
}

/* Analytical quadruped leg IK with anti-pop stretch (1.045x beyond 0.985 reach),
   scapula rotation + load-driven upward slide, hind thigh/metatarsus parallel coupling,
   wrist angle clamp in swing, and dynamic paw-plane orientation flush to surface normal.
   Adapted from dartsolarpunk/coral (src/panther/anim-ik.js). */
/* Exact 3D parent pitch extraction (invariant to spine/pelvis yaw!) */
function bonePitch(idx){
  var qx=wq[idx*4],qy=wq[idx*4+1],qz=wq[idx*4+2],qw=wq[idx*4+3];
  return Math.atan2(2*(qw*qz+qx*qy),1-2*(qx*qx+qz*qz));
}

/* Exact analytical quadruped Fore & Hind Pantograph IK in 3D body-local (+X forward, +Y up) space.
   Adapted from dartsolarpunk/coral (src/panther/anim-ik.js: solveFore & solveHind).
   Guarantees:
   - Front elbows (FNu/FFu) ALWAYS bend backward (-X, toward ribs/tail) — never inverting forward.
   - Hind knees/stifles (RNt/RFt) ALWAYS bend forward (+X, toward belly).
   - Hind hocks/heels (RNs/RFs) ALWAYS bend backward (-X, away from body) — never spinning inward on lie/sit. */
function solveLegs(){
  var minFootY=allowLowFeet?-0.82:0.025;
  var lieW=clamp(pose.lie,0,1),sitW=clamp(pose.sit,0,1);
  for(var L=0;L<4;L++){
    var leg=LEGS[L];
    var ids=leg.ids;
    var n=ids.length;
    var lens=[];
    for(var s=0;s<n-1;s++){
      lens.push(Math.hypot(rest[ids[s+1]*3]-rest[ids[s]*3],rest[ids[s+1]*3+1]-rest[ids[s]*3+1]));
    }
    var rx0=wp[ids[0]*3],ry0=wp[ids[0]*3+1];
    var tx=feet[L].x,ty=Math.max(minFootY,feet[L].y+feet[L].lift);
    var lifted=(feet[L].lift>0.022)||allowLowFeet||(leg.front&&pose.rear>0.20);
    var pawSlope=feet[L].slope||0;
    var pts=[];

    if(leg.front){
      /* Fore leg: S (shoulder) -> E (elbow, ALWAYS -X) -> W (wrist) -> P (paw) */
      var L0=lens[0],L1=lens[1],L2=lens[2];
      var mu=lifted?-0.32:(0.62+lieW*0.48-pawSlope);
      var wxT=tx-L2*Math.sin(mu);
      var wyT=ty+L2*Math.cos(mu);
      /* Anti-flip wrist guard (dartsolarpunk/coral anim-ik.js): wrist never rises above shoulder or collapses into it */
      if(!allowLowFeet&&pose.rear<0.20){
        if(wyT>ry0-0.045)wyT=ry0-0.045;
      }
      var dxF=wxT-rx0,dyF=wyT-ry0;
      var dF=Math.hypot(dxF,dyF)||1e-5;
      if(dF<0.15&&!allowLowFeet){
        var pushF=0.15-dF;
        wyT-=pushF*0.85;wxT+=pushF*0.35;
        dxF=wxT-rx0;dyF=wyT-ry0;dF=Math.hypot(dxF,dyF)||1e-5;
      }
      var sumF=L0+L1;
      var softF=sumF*0.985;
      var kF=1.0;
      if(dF>softF)kF=Math.min(1.045,dF/softF);
      var minF=Math.max(Math.abs(L0-L1)+0.025,sumF*0.30);
      var dcF=clamp(dF/kF,minF,softF);
      var vhx=dxF/dF,vhy=dyF/dF;
      /* Sagittal forward perpendicular: when vh=(0,-1), pp=(+1,0) = +X forward */
      var ppx=-vhy,ppy=vhx;
      var eL0=L0*kF,eL1=L1*kF;
      var cosE=clamp((eL0*eL0+(dcF*kF)*(dcF*kF)-eL1*eL1)/(2*eL0*dcF*kF),-1,1);
      var angE=Math.acos(cosE);
      /* NEGATIVE angle -> elbow bends BACKWARD (-X) toward ribs/tail! */
      var caE=Math.cos(-angE),saE=Math.sin(-angE);
      var d1x=vhx*caE+ppx*saE,d1y=vhy*caE+ppy*saE;
      var ex=rx0+d1x*eL0,ey=ry0+d1y*eL0;
      var wx=rx0+vhx*(dcF*kF),wy=ry0+vhy*(dcF*kF);

      var pxOut=wx+L2*Math.sin(mu);
      var pyOut=lifted?(wy-L2*Math.cos(mu)):Math.max(minFootY,wy-L2*Math.cos(mu));
      pts=[[rx0,ry0],[ex,ey],[wx,wy],[pxOut,pyOut]];
    }else{
      /* Hind leg 3-bone analytical pantograph (dartsolarpunk/coral anim-ik.js: solveHind):
         H (hip) -> K (knee, ALWAYS +X forward) -> Hk (hock, ALWAYS -X backward) -> M (ankle) -> P (paw) */
      var H0=lens[0],H1=lens[1],H2=lens[2],H3=lens[3];
      var csH=Math.cos(pawSlope),snH=Math.sin(pawSlope);
      var mxT=lifted?(tx-H3*0.42):(tx-H3*0.88*csH-H3*0.14*snH);
      var myT=lifted?(ty+H3*0.88):(ty+H3*0.42*csH-H3*0.35*snH);
      if(!allowLowFeet&&myT>ry0-0.05)myT=ry0-0.05;
      var dxH=mxT-rx0,dyH=myT-ry0;
      var dH=Math.hypot(dxH,dyH)||1e-5;
      /* Rest pantograph offset D between femur (H0) and metatarsus (H2) */
      var rFemA=Math.atan2(rest[ids[1]*3]-rest[ids[0]*3],-(rest[ids[1]*3+1]-rest[ids[0]*3+1]));
      var rMetA=Math.atan2(rest[ids[3]*3]-rest[ids[2]*3],-(rest[ids[3]*3+1]-rest[ids[2]*3+1]));
      var D=(rFemA-rMetA)+lieW*0.18+sitW*0.14;
      var cD=Math.cos(D),sD=Math.sin(D);
      var La=Math.sqrt(H0*H0+H2*H2+2*H0*H2*cD);
      var eps=Math.atan2(H2*sD,H0+H2*cD);
      var maxH=La+H1;
      var minH=Math.max(Math.abs(La-H1)+0.025,0.18);
      var softH=maxH*0.985;
      var kH=1.0;
      if(dH>softH)kH=Math.min(1.045,dH/softH);
      var dcH=clamp(dH/kH,minH,softH);
      var hvhx=dxH/dH,hvhy=dyH/dH;
      var hppx=-hvhy,hppy=hvhx;
      var cosAf=clamp((La*La+dcH*dcH-H1*H1)/(2*La*dcH),-1,1);
      /* POSITIVE af -> femur tilts FORWARD (+X), knee ALWAYS forward; am=af-D -> hock ALWAYS backward (-X)! */
      var af=Math.acos(cosAf)+eps;
      var am=af-D;
      var d1hx=hvhx*Math.cos(af)+hppx*Math.sin(af);
      var d1hy=hvhy*Math.cos(af)+hppy*Math.sin(af);
      var d3hx=hvhx*Math.cos(am)+hppx*Math.sin(am);
      var d3hy=hvhy*Math.cos(am)+hppy*Math.sin(am);
      var kx=rx0+d1hx*(H0*kH),ky=ry0+d1hy*(H0*kH);
      var mx=rx0+hvhx*(dcH*kH),my=ry0+hvhy*(dcH*kH);
      var hkx=mx-d3hx*(H2*kH),hky=my-d3hy*(H2*kH);
      var pxR=lifted?(mx+H3*0.42):(mx+H3*0.88*csH);
      var pyR=lifted?(my-H3*0.88):Math.max(minFootY,my-H3*0.42*csH+H3*0.35*snH);
      pts=[[rx0,ry0],[kx,ky],[hkx,hky],[mx,my],[pxR,pyR]];
    }

    for(var k=0;k<n-1;k++){
      var par=parent[ids[k]];
      var pAng=bonePitch(par);
      var rdx=rest[ids[k+1]*3]-rest[ids[k]*3],rdy=rest[ids[k+1]*3+1]-rest[ids[k]*3+1];
      var want=Math.atan2(pts[k+1][1]-pts[k][1],pts[k+1][0]-pts[k][0])-Math.atan2(rdy,rdx);
      var diff=wrapAng(want-pAng);
      if(leg.front&&k===2&&lifted)diff=clamp(diff,-1.65,0.45);
      qsetEuler(ids[k],0,diff);
      fk(wp[0],wp[1],wp[2]);
    }
    var pawBone=ids[n-1];
    if(!lifted&&Math.abs(pawSlope)>0.005){
      var pPar=parent[pawBone];
      var pParAng=bonePitch(pPar);
      qsetEuler(pawBone,0,clamp(wrapAng(pawSlope-pParAng),-0.55,0.55));
    }else{
      qid(pawBone);
    }
  }
}

var time=0;
var turnWave={active:false,u:0,sign:1,amp:1};
/* Living micro-motion: independent ear twitches, subtle cursor awareness, damped landing follow-through & paw-wake atmospheric motes */
var earTwitchN=0,earTwitchF=0,earTimerN=2.4,earTimerF=4.1;
var ptrPos={x:-1,y:-1,active:false};
addEventListener('pointermove',function(e){ptrPos.x=e.clientX;ptrPos.y=e.clientY;ptrPos.active=true;},{passive:true});
var landSpring=0,landVel=0;
function triggerLandImpulse(strength){
  landVel-=clamp(strength,0.25,2.2)*1.35;
  staggerLand.active=true;staggerLand.t=0;
}
var wakeCv=document.createElement('canvas');
wakeCv.setAttribute('aria-hidden','true');
wakeCv.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;mix-blend-mode:screen;';
document.body.appendChild(wakeCv);
var wakeCtx=wakeCv.getContext('2d');
var wakeMotes=[];
function spawnPawWake(sx,sy,vx,vy,count,alphaMul){
  if(REDUCED||!wakeCtx)return;
  var n=count||6;
  for(var i=0;i<n;i++){
    if(wakeMotes.length>=48)wakeMotes.shift();
    var ang=Math.random()*Math.PI*2;
    var sp=14+Math.random()*38;
    wakeMotes.push({
      x:sx+(Math.random()-0.5)*22,
      y:sy-Math.random()*6,
      vx:(vx||0)*0.22+Math.cos(ang)*sp,
      vy:(vy||0)*0.12-Math.abs(Math.sin(ang))*sp*0.65-8,
      life:0,maxLife:0.55+Math.random()*0.45,
      r:1.2+Math.random()*1.8,
      hue:Math.random()<0.65?'rgba(62,212,255,':'rgba(116,138,255,',
      a:(alphaMul||0.55)*(0.6+Math.random()*0.4)
    });
  }
}
function stepWakeMotes(dt){
  if(!wakeCtx)return;
  if(wakeCv.width!==Math.round(W*dpr)||wakeCv.height!==Math.round(H*dpr)){
    wakeCv.width=Math.round(W*dpr);wakeCv.height=Math.round(H*dpr);
  }
  wakeCtx.clearRect(0,0,wakeCv.width,wakeCv.height);
  if(!wakeMotes.length)return;
  wakeCtx.save();
  wakeCtx.scale(dpr,dpr);
  for(var i=wakeMotes.length-1;i>=0;i--){
    var m=wakeMotes[i];
    m.life+=dt;
    if(m.life>=m.maxLife){wakeMotes.splice(i,1);continue;}
    var drag=Math.exp(-dt*2.8);
    m.vx*=drag;m.vy=m.vy*drag-10*dt; /* gentle upward atmospheric drift */
    m.x+=m.vx*dt;m.y+=m.vy*dt;
    var u=m.life/m.maxLife;
    var a=m.a*(1-u)*(1-u);
    wakeCtx.fillStyle=m.hue+a.toFixed(3)+')';
    wakeCtx.beginPath();
    wakeCtx.arc(m.x,m.y,m.r*(1+u*0.6),0,Math.PI*2);
    wakeCtx.fill();
  }
  wakeCtx.restore();
}
var prevPx=0,prevPy=0;
var manualPose=false;
function applyPose(){
  for(var i=0;i<NB;i++)qid(i);
  var lie=pose.lie,sit=pose.sit,rear=pose.rear;
  var arch=pose.spineArch,curve=pose.spineCurve,sway=pose.walkSway;
  var br=Math.sin(time*1.38)*0.009*(1-pose.rear*0.5)+landSpring*0.24;

  /* Sequential skeletal wave helper for true C/U-curve feline turnarounds (head leads, spine coils front-to-back, pelvis follows!) */
  var tw=turnWave;
  function twBone(lag,w){
    if(!tw.active)return 0;
    var bu=clamp((tw.u-lag)/0.56,0,1);
    return Math.sin(bu*Math.PI)*tw.sign*tw.amp*w;
  }

  /* Distribute pitch, arch, rear-up S-curve, sequential skeletal turn wave & walking sway smoothly across all 9 spine+neck bones! */
  qsetEuler(B.pelvis,  curve*0.08+sway*0.20+twBone(0.42,0.22),  pose.pitch-lie*0.05+sit*0.36+rear*0.52);
  qsetEuler(B.lumbar1, curve*0.14+sway*0.32+twBone(0.36,0.34),  lie*0.02-sit*0.05+rear*0.14+arch*0.24+br);
  qsetEuler(B.lumbar2, curve*0.16+sway*0.36+twBone(0.30,0.38),  lie*0.02-sit*0.05+rear*0.14+arch*0.26);
  qsetEuler(B.rib1,    curve*0.16+sway*0.28+twBone(0.24,0.38),  lie*0.02-sit*0.04+rear*0.10+arch*0.22);
  qsetEuler(B.rib2,    curve*0.16+sway*0.14+twBone(0.19,0.36),  lie*0.02-sit*0.04+rear*0.08+arch*0.18);
  qsetEuler(B.rib3,    curve*0.15-sway*0.14+twBone(0.14,0.34),  lie*0.03-sit*0.04+rear*0.06+arch*0.10);
  qsetEuler(B.chest,   curve*0.14-sway*0.28+twBone(0.10,0.32),  lie*0.05-sit*0.05+rear*0.04-arch*0.16);
  qsetEuler(B.neck1,   curve*0.13-sway*0.18+twBone(0.06,0.34),  pose.headPitch*0.24+lie*0.06-sit*0.06-rear*0.14-arch*0.10);
  qsetEuler(B.neck2,   curve*0.13-sway*0.10+twBone(0.03,0.36),  pose.headPitch*0.28+lie*0.05-sit*0.05-rear*0.14);
  qsetEuler(B.head,    pose.headYaw+curve*0.14+twBone(0.00,0.44), pose.headPitch*0.55-rear*0.12);
  qsetEuler(B.jaw,     0, -pose.jaw*0.50);
  qsetEuler(B.earN,    earTwitchN*0.35, -pose.ear*0.45+Math.sin(time*2.3)*0.03+earTwitchN*0.28);
  qsetEuler(B.earF,   -earTwitchF*0.35, -pose.ear*0.45+Math.sin(time*2.1+1)*0.03+earTwitchF*0.28);
  /* 6 anatomical ribcage + sternum bones: locked to thoracic spine with subtle living breath & gentle arm-flex */
  var ribBr=Math.sin(time*1.38)*0.022*(1-rear*0.4);
  var armFlex=(shoulderLiftL+shoulderLiftR)*0.65;
  qsetEuler(B.ribCage1, 0,  ribBr*0.85+arch*0.04);
  qsetEuler(B.ribCage2, 0,  ribBr*1.10+arch*0.05);
  qsetEuler(B.ribCage3, 0,  ribBr*1.15+armFlex*0.5);
  qsetEuler(B.sternum,  0,  ribBr*0.90+armFlex*0.75);
  qsetEuler(B.ribNear,  shoulderLiftL*0.45, ribBr*1.05);
  qsetEuler(B.ribFar,  -shoulderLiftR*0.45, ribBr*1.05);

  /* Smooth 14-bone zero-rest FK mood-driven 3D tail */
  for(var t=0;t<14;t++){
    qsetEuler(TAIL_IDS[t],tailYaw[t],tailPitch[t]);
  }

  var rootX=rest[B.pelvis*3];
  var breathe=Math.sin(time*1.5)*0.006*(1-lie)*(1-rear*0.7);
  var rootY=pose.rootY+breathe+landSpring*0.14;
  fk(rootX,rootY,0);
  /* Alternating shoulder-blade glide: shift FNs/FFs vertically by shoulderLiftL/R while central chest stays rock-solid! */
  wp[B.FNs*3+1]+=shoulderLiftL;
  wp[B.FFs*3+1]+=shoulderLiftR;
  solveLegs();
  fk(rootX,rootY,0);
  wp[B.FNs*3+1]+=shoulderLiftL;
  wp[B.FFs*3+1]+=shoulderLiftR;
  buildSkin();
}

/* ---------------- Speed-Driven Gait Table, World-Locked Stance Feet & Hermite Swings ----------------
   Adapted from dartsolarpunk/coral (src/panther/anim-gait.js & src/panther/animator.js) */
var GAIT_K=[[0.0,0.50,0.74,0.045,-0.008],[0.4,0.60,0.72,0.05,-0.012],[0.8,0.86,0.67,0.058,-0.018],[1.4,1.20,0.625,0.07,-0.024],[2.2,1.62,0.54,0.09,-0.026],[3.0,1.98,0.455,0.12,-0.02],[4.2,2.26,0.37,0.16,-0.024],[5.5,2.42,0.32,0.20,-0.03],[7.5,2.68,0.262,0.24,-0.038],[10.0,3.05,0.212,0.27,-0.048]];
var GAIT_OFFSETS={walk:[0.25,0.75,0.0,0.5],trot:[0.5,0.0,0.0,0.5],gallop:[0.57,0.45,0.0,0.11]};
var gaitMode='walk';
var walkPhase=0;
var gaitFeetLock=[{wx:0,wy:0,locked:false,sw0x:0,sw1x:0},{wx:0,wy:0,locked:false,sw0x:0,sw1x:0},{wx:0,wy:0,locked:false,sw0x:0,sw1x:0},{wx:0,wy:0,locked:false,sw0x:0,sw1x:0}];
var standCorrectLeg=-1,standCorrectT=0;
var staggerLand={active:false,t:0,hindDelay:[0.09,0.12]};
function easeK(k,dt){return 1-Math.exp(-k*dt);}

function sampleGaitTable(vMs){
  var i=0;
  while(i<GAIT_K.length-2&&vMs>GAIT_K[i+1][0])i++;
  var a=GAIT_K[i],b=GAIT_K[i+1];
  var t=clamp((vMs-a[0])/Math.max(1e-4,b[0]-a[0]),0,1);
  return {freq:lerp(a[1],b[1],t),duty:lerp(a[2],b[2],t),lift:lerp(a[3],b[3],t),h:lerp(a[4],b[4],t)};
}

function updateGaitMode(vMs){
  if(gaitMode==='walk'&&vMs>2.15)gaitMode='trot';
  else if(gaitMode==='trot'&&vMs<1.85)gaitMode='walk';
  else if(gaitMode==='trot'&&vMs>4.2)gaitMode='gallop';
  else if(gaitMode==='gallop'&&vMs<3.6)gaitMode='trot';
}

function unlockFeet(){
  for(var L=0;L<4;L++)gaitFeetLock[L].locked=false;
}

function lerpFeet(targets,rate,lifts,slopes){
  for(var L=0;L<4;L++){
    feet[L].x+=(targets[L][0]-feet[L].x)*rate;
    feet[L].y+=(targets[L][1]-feet[L].y)*rate;
    if(lifts){
      feet[L].lift+=(lifts[L]-feet[L].lift)*rate;
    }else{
      feet[L].lift*=(1-rate*0.85);
    }
    var sl=slopes?slopes[L]:0;
    feet[L].slope=((feet[L].slope||0)+(sl-(feet[L].slope||0))*rate);
  }
}

function gait(dt,moving,speedMul){
  speedMul=speedMul||1;
  var effS=Math.max(30,scale/(1+depthZ*1.15));
  /* True 3D forward projection cos(pose.yaw) — zero 2D/camera-side hacks! */
  var fwdX=Math.cos(pose.yaw);
  var canLock=Math.abs(fwdX)>0.35;
  if(moving){
    var vMs=clamp(speedMul*1.55,0.4,8.5);
    updateGaitMode(vMs);
    var gt=sampleGaitTable(vMs);
    var isGallop=(gaitMode==='gallop'||speedMul>1.35);
    walkPhase=(walkPhase+dt*gt.freq*0.82)%1;
    var ek=easeK(10,dt);
    var baseY=0.775+gt.h;
    var bobAmp=isGallop?0.028:0.012;
    /* 2x frequency vertical bob is 100% symmetric between left and right footfalls! */
    pose.rootY+=(baseY+Math.sin(walkPhase*12.566370614359172)*bobAmp-pose.rootY)*ek;
    pose.pitch+=(Math.sin(walkPhase*12.566370614359172)*(isGallop?0.044:0.012)-pose.pitch)*ek;
    if(isGallop){
      pose.spineArch+=(Math.sin(walkPhase*6.283185307179586)*0.14-pose.spineArch)*ek;
    }
    pose.walkSway+=(Math.sin(walkPhase*6.283185307179586)*(isGallop?0.06:0.10)-pose.walkSway)*ek;
    var offs=GAIT_OFFSETS[gaitMode];
    var duty=gt.duty;
    var swingFrac=Math.max(0.18,1-duty);
    var loadL=0,loadR=0;
    if(isGallop&&Math.random()<dt*7.5)spawnPawWake(px,py,-fwdX*60,0,2,0.34);

    for(var L=0;L<4;L++){
      var leg=LEGS[L];
      var fl=gaitFeetLock[L];
      var ph=(walkPhase+offs[L])%1;
      var inSwing=(ph>=duty);
      var footWorldX=px+feet[L].x*fwdX*effS;
      var htmlFeel=(state==='perch'||state==='intro'||state==='transition')?FineContact.feelHtml(footWorldX,curPerch):{slope:0};
      if(inSwing){
        var s=clamp((ph-duty)/swingFrac,0,1);
        var ampS=leg.stride*(isGallop?1.08:0.95);
        if(fl.locked){
          fl.locked=false;
          fl.sw0x=feet[L].x;
          fl.sw1x=leg.cx+ampS;
        }
        var h3=s*s*(3-2*s);
        var x0=fl.sw0x!==undefined?fl.sw0x:(leg.cx-ampS);
        var x1=fl.sw1x!==undefined?fl.sw1x:(leg.cx+ampS);
        var swingTargetX=lerp(x0,x1,h3);
        feet[L].x+=(swingTargetX-feet[L].x)*easeK(22,dt);
        feet[L].y=0.04;
        var arc=3.05*Math.pow(Math.max(1e-4,s),0.85)*Math.pow(Math.max(1e-4,1-s),1.35);
        feet[L].lift=arc*Math.max(leg.liftH,gt.lift*0.72);
        feet[L].slope=(feet[L].slope||0)*(1-ek);
      }else{
        var stFrac=ph/Math.max(0.1,duty);
        var idealX=lerp(leg.cx+leg.stride*(isGallop?1.08:0.95),leg.cx-leg.stride*(isGallop?1.08:0.95),stFrac);
        if(canLock){
          if(!fl.locked){
            fl.locked=true;
            fl.wx=px+feet[L].x*fwdX*effS;
            fl.wy=py;
          }
          var bodyX=(fl.wx-px)/(fwdX*effS);
          /* Blend smoothly toward ideal symmetric stance trajectory so world-lock stays 100% limp-free */
          var lockRate=Math.abs(px-prevPx)<0.4?16.0:5.5;
          bodyX=lerp(bodyX,idealX,easeK(lockRate,dt));
          var minR=leg.cx-leg.stride*1.12,maxR=leg.cx+leg.stride*1.12;
          bodyX=clamp(bodyX,minR,maxR);
          fl.wx=px+bodyX*fwdX*effS;
          feet[L].x+=(bodyX-feet[L].x)*easeK(24,dt);
        }else{
          fl.locked=false;
          feet[L].x+=(idealX-feet[L].x)*easeK(16,dt);
        }
        feet[L].y=0.04;
        feet[L].lift=0;
        feet[L].slope=(feet[L].slope||0)+((htmlFeel.slope||0)-(feet[L].slope||0))*ek;
        var load=Math.sin(stFrac*3.141592653589793);
        if(L===0)loadL=load;
        if(L===1)loadR=load;
      }
    }
    var scapAmp=isGallop?0.022:0.030;
    shoulderLiftL+=(loadL*scapAmp-shoulderLiftL)*ek;
    shoulderLiftR+=(loadR*scapAmp-shoulderLiftR)*ek;
  }else{
    pose.walkSway*=Math.exp(-dt*6);
    shoulderLiftL*=Math.exp(-dt*8);
    shoulderLiftR*=Math.exp(-dt*8);
    var standTargets=[[0.46,0.04],[0.40,0.04],[-0.55,0.04],[-0.51,0.04]];
    if(staggerLand.active){
      staggerLand.t+=dt;
      for(var L=0;L<2;L++){
        feet[L].x+=(standTargets[L][0]-feet[L].x)*easeK(18,dt);
        feet[L].y=0.04;feet[L].lift=0;
      }
      for(var L=2;L<4;L++){
        var dly=staggerLand.hindDelay[L-2];
        var hs=clamp((staggerLand.t-dly)/0.14,0,1);
        feet[L].x+=(standTargets[L][0]-feet[L].x)*easeK(14,dt);
        feet[L].y=0.04;
        feet[L].lift=hs>0&&hs<1?3.05*Math.pow(hs,0.85)*Math.pow(1-hs,1.35)*0.09:0;
      }
      if(staggerLand.t>0.28)staggerLand.active=false;
      return;
    }
    if(standCorrectLeg<0){
      var worst=-1,worstErr=0.16;
      for(var L=0;L<4;L++){
        var err=Math.abs(feet[L].x-standTargets[L][0]);
        if(err>worstErr){worstErr=err;worst=L;}
      }
      if(worst>=0){standCorrectLeg=worst;standCorrectT=0;}
    }
    if(standCorrectLeg>=0){
      standCorrectT+=dt;
      var cs=clamp(standCorrectT/0.22,0,1);
      var kC=easeK(14,dt);
      feet[standCorrectLeg].x+=(standTargets[standCorrectLeg][0]-feet[standCorrectLeg].x)*kC;
      feet[standCorrectLeg].y=0.04;
      feet[standCorrectLeg].lift=3.05*Math.pow(Math.max(1e-4,cs),0.85)*Math.pow(Math.max(1e-4,1-cs),1.35)*0.085;
      if(cs>=1){feet[standCorrectLeg].lift=0;standCorrectLeg=-1;}
    }else{
      setFeetStand(easeK(10,dt));
    }
  }
}

function setFeetStand(rate){
  unlockFeet();
  lerpFeet([[0.46,0.04],[0.40,0.04],[-0.55,0.04],[-0.51,0.04]],rate||0.16);
}
function setFeetLie(k){
  unlockFeet();
  /* Sleek sphinx lie-down: front paws extended forward, elbows resting behind wrists; hind hocks folded cleanly backward */
  lerpFeet([[0.82,0.04],[0.76,0.04],[-0.56,0.04],[-0.60,0.04]],0.14+0.12*k);
}
function setFeetSit(){
  unlockFeet();
  lerpFeet([[0.52,0.04],[0.48,0.04],[-0.46,0.04],[-0.42,0.04]],0.16);
}
function setFeetStretch(){
  unlockFeet();
  lerpFeet([[0.86,0.04],[0.80,0.04],[-0.64,0.04],[-0.58,0.04]],0.16);
}
function setFeetHindReach(t){
  unlockFeet();
  var flexA=Math.sin(t*4.2)*0.07;
  var flexB=Math.sin(t*4.2+2.0)*0.07;
  lerpFeet([
    [0.74+Math.sin(t*2.4)*0.06, 1.12+flexA],
    [0.64+Math.cos(t*2.4)*0.06, 1.04+flexB],
    [-0.52, 0.04],
    [-0.44, 0.04]
  ],0.22,[0,0,0,0]);
}
function setFeetCoil(){
  unlockFeet();
  lerpFeet([[0.46,0.04],[0.42,0.04],[-0.52,0.04],[-0.48,0.04]],0.22);
}
function setFeetLeap(u){
  unlockFeet();
  var upW=smoothstep(clamp(1-u*2.6,0,1));
  var dnW=smoothstep(clamp((u-0.54)/0.44,0,1));
  var tuckW=clamp(1-upW-dnW,0,1);
  var wantFlex=-0.36*upW+0.42*tuckW-0.08*dnW;
  pose.spineArch+=(wantFlex-pose.spineArch)*0.24;
  var r1=smoothstep(clamp(u*1.15,0,1));
  var r2=smoothstep(clamp((u-0.08)*1.12,0,1));
  var rH=smoothstep(clamp((u-0.62)/0.38,0,1));
  var fx1=lerp(0.68, 0.56, r1)-tuckW*0.14;
  var fy1=lerp(0.18, 0.02, r1)+tuckW*0.12;
  var fx2=lerp(0.60, 0.50, r2)-tuckW*0.14;
  var fy2=lerp(0.16, 0.02, r2)+tuckW*0.10;
  var rx1=lerp(-0.82, -0.62, rH)+tuckW*0.16;
  var ry1=lerp(0.16, 0.03, rH)+tuckW*0.14;
  var rx2=lerp(-0.74, -0.56, rH)+tuckW*0.16;
  var ry2=lerp(0.14, 0.04, rH)+tuckW*0.12;
  lerpFeet([[fx1,fy1],[fx2,fy2],[rx1,ry1],[rx2,ry2]],0.34,[0,0,0,0]);
}
function setFeetPivot(t,tight){
  var stepAmp=tight?0.08:0.12;
  var s1=Math.max(0,Math.sin(t*8.0))*0.10;
  var s2=Math.max(0,Math.sin(t*8.0+Math.PI))*0.10;
  var ox=Math.sin(t*8.0)*stepAmp;
  lerpFeet([
    [0.44+ox,0.04],
    [0.40-ox,0.04],
    [-0.56-ox*0.8,0.04],
    [-0.52+ox*0.8,0.04]
  ],0.22,[s1,s2,s2*0.75,s1*0.75]);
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

/* ---------------- behavior state machine & 3D curl-and-step turnaround ---------------- */
var state='intro';
var stateT=0;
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

/* Real 3D curl-and-step U-turn state (eliminates ALL instant mirror flips!) */
var turnCooldown=0;
var turn={
  active:false,
  t:0,dur:1.10,
  fromYaw:YAW_R,toYaw:YAW_L,
  targetDir:-1,
  turnSign:-1,
  tight:false,
  resumeState:'perch'
};

function startTurnAround(newDir,resumeState,force){
  if(!force&&turnCooldown>0&&resumeState==='perch'){return false;}
  var targetDir=newDir>=0?1:-1;
  var fromYaw=pose.yaw;
  var toYaw=headingYaw(targetDir);
  /* Always sweep face TOWARD viewer (-Math.PI/2) during 180° U-turns! */
  var delta=wrapAng(toYaw-fromYaw);
  if(targetDir!==headingDir){
    /* From right (-0.22) to left (-2.92): negative delta (-2.70) goes through -PI/2 (front-facing!) */
    /* From left (-2.92) to right (-0.22): positive delta (+2.70) goes through -PI/2 (front-facing!) */
    delta=(targetDir<0)?-(Math.PI-0.44):+(Math.PI-0.44);
    toYaw=fromYaw+delta;
  }
  turn.active=true;
  turn.t=0;
  turn.tight=!!(curPerch&&curPerch.width<scale*1.55);
  turn.dur=turn.tight?0.96:1.12;
  turn.fromYaw=fromYaw;
  turn.toYaw=toYaw;
  turn.targetDir=targetDir;
  turn.turnSign=delta>=0?1:-1;
  turn.resumeState=resumeState||'perch';
  enter('turn');
}

var meadow={phase:'drop',t:0,dur:0.8,x0:0,y0:0,x1:0,y1:0,fromYaw:0,toYaw:0,anchored:false,lx:0,ly:-0.90,lz:0.95,lx0:0,lz0:0.95,lx1:0.25,lz1:-1.15,localYaw:Math.PI*0.5,loungeLie:true};
function syncMeadowAnchor(){
  if(!meadow.anchored)return false;
  var fcM=FineContact.feel('meadow',meadow.lx,-0.90,meadow.lz,0,1,0,0.55,0.45);
  if(fcM&&fcM.hit){
    var targetLy=clamp(fcM.y,-1.08,-0.68);
    meadow.ly+=(targetLy-meadow.ly)*0.22;
    var slopeM=clamp(Math.atan2(-fcM.nx*Math.cos(meadow.localYaw)+fcM.nz*Math.sin(meadow.localYaw),Math.max(0.25,fcM.ny)),-0.36,0.36);
    for(var L=0;L<4;L++)feet[L].slope=slopeM;
  }
  var mp=window.__meadowProject&&window.__meadowProject(meadow.lx,meadow.ly,meadow.lz);
  if(!mp)return false;
  px=mp.x;py=mp.y;ground=py;
  depthZ=mp.depth;
  pose.yaw=meadow.localYaw+(mp.dragYaw||0)+(mp.swayYaw||0);
  return true;
}
function startMeadowRoam(){
  introStep=6;
  meadow.phase='drop';
  meadow.anchored=false;
  meadow.t=0;meadow.dur=0.72;
  meadow.x0=px;meadow.y0=py;
  var mpStart=window.__meadowProject&&window.__meadowProject(-0.15,-0.90,-0.45);
  meadow.x1=mpStart?mpStart.x:clamp(W*0.46,scale,W-scale);
  meadow.y1=mpStart?mpStart.y:H*0.80;
  meadow.lx0=-0.15;meadow.lz0=-0.45;
  meadow.lx1=0.25;meadow.lz1=-1.75;
  meadow.loungeLie=Math.random()<0.6;
  enter('meadow');
}
var tree={phase:'drop',t:0,dur:0.7,x0:0,y0:0,baseX:0,baseY:0,forkX:0,forkY:0,branchX:0,branchY:0,branchIdx:0,loungeSit:true,trunkPts:null,branchPts:null};
var treeTimer=18+Math.random()*8;
function sampleTreePoly(pts,u){
  if(!pts||!pts.length)return {sx:W*0.73,sy:H*0.65,rPx:20};
  var f=clamp(u,0,1)*(pts.length-1),i=Math.min(pts.length-2,Math.floor(f)),t=f-i;
  return {sx:lerp(pts[i].sx,pts[i+1].sx,t),sy:lerp(pts[i].sy,pts[i+1].sy,t),rPx:lerp(pts[i].rPx,pts[i+1].rPx,t)};
}
function startTreeClimb(forcedBranch){
  if(document.body.dataset.page!=='studio')return false;
  var tp=window.__studioTreeProject&&window.__studioTreeProject();
  var mob=W<=820;
  var bi=(forcedBranch!==undefined)?(forcedBranch%3):((Math.random()*3)|0);
  introStep=6;
  tree.phase='drop';
  tree.t=0;tree.dur=0.68;
  tree.x0=px;tree.y0=py;
  if(tp&&tp.trunk&&tp.trunk.length>=2){
    tree.trunkPts=tp.trunk;
    tree.branchPts=tp.branches[bi]||tp.branches[0];
    tree.baseX=tp.trunk[0].sx;tree.baseY=tp.trunk[0].sy;
    var fPt=tp.trunk[tp.trunk.length-1];
    tree.forkX=fPt.sx;tree.forkY=fPt.sy;
    var bPt=tree.branchPts[tree.branchPts.length-1];
    tree.branchX=bPt.sx;tree.branchY=bPt.sy;
  }else{
    tree.trunkPts=null;tree.branchPts=null;
    tree.baseX=mob?W*0.50:W*0.73;tree.baseY=mob?H*0.56:H*0.86;
    tree.forkX=mob?W*0.50:W*0.735;tree.forkY=mob?H*0.39:H*0.50;
    tree.branchX=mob?W*0.38:W*0.65;tree.branchY=mob?H*0.29:H*0.36;
  }
  tree.branchIdx=bi;
  tree.loungeSit=Math.random()<0.55;
  treeTimer=20+Math.random()*10;
  enter('tree');
  return true;
}
var trans={
  kind:'leap',
  phase:'approach',
  t:0,dur:0.7,
  from:null,to:null,
  takeoffX:0,takeoffY:0,
  landX:0,landY:0,
  arcH:90,
  nextPhase:'coil'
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
    var needDir=(takeoffX-px)>=0?1:-1;
    trans.phase=(kind==='leap'&&Math.abs(px-takeoffX)>scale*0.55)?'runup':'approach';
    trans.dur=Math.max(0.22,Math.abs(px-takeoffX)/(scale*(trans.phase==='runup'?1.55:1.05)));
    if(needDir!==headingDir){
      startTurnAround(needDir,'transition');
      return;
    }
  }else{
    var launchDir=Math.abs(landX-takeoffX)>10?((landX-takeoffX)>=0?1:-1):headingDir;
    trans.phase=(kind==='leap')?'coil':'move';
    trans.dur=(kind==='leap')?0.34:(kind==='stride_across'?0.52:0.68);
    if(launchDir!==headingDir){
      startTurnAround(launchDir,'transition');
      return;
    }
  }
  enter('transition');
}

var PERCH_ACTIONS=['prowl','sit','lie','stalk_turn','curve','stretch','hind_reach','sniff'];
function pickPerchAction(forced){
  var chosen=forced;
  if(!chosen){
    var pool=PERCH_ACTIONS.filter(function(a){
      if(a===lastAction)return false;
      if(a==='stalk_turn'&&turnCooldown>0)return false;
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
    var pDir=(prowlTargetX-px)>=0?1:-1;
    if(Math.abs(prowlTargetX-px)>10&&pDir!==headingDir){
      startTurnAround(pDir,'perch');
      return;
    }
  }else if(action==='sit'){
    actionDur=2.8+Math.random()*1.6;
  }else if(action==='lie'){
    actionDur=3.4+Math.random()*1.8;
  }else if(action==='stalk_turn'){
    action='sniff';
    actionDur=2.2;
    if(startTurnAround(-headingDir,'perch',true)!==false)return;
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
  var tyaw=headingYaw(headingDir);
  pose.yaw+=wrapAng(tyaw-pose.yaw)*Math.min(1,dt*5);
}

function updateBehavior(dt){
  if(manualPose)return;
  if(perchesDirty||performance.now()-lastPerchScan>900){
    collectPerches();
    syncCurrentPerch();
  }
  placeScale();
  stateT+=dt;
  if(turnCooldown>0)turnCooldown=Math.max(0,turnCooldown-dt);
  allowLowFeet=false;
  if(state!=='turn'&&state!=='react')turnWave.active=false;

  /* ---------- CLIP SEQUENCE PLAYBACK (mocap micro-transitions / direct control) ---------- */
  if(state==='clip'){
    if(!stepClipPlayer(dt)){
      enter('perch');
      pickPerchAction('sit');
    }
    py=ground;
    return;
  }

  /* ---------- /contact/ 3D MEADOW LIVE ANCHORED ROAMING & ORBIT PARENTING ---------- */
  if(state==='meadow'){
    meadow.t+=dt;
    var mu=clamp(meadow.t/Math.max(0.1,meadow.dur),0,1);
    if(meadow.phase==='drop'){
      setTailMood('play');
      allowLowFeet=true;
      pose.rear*=Math.max(0,1-dt*14);pose.sit*=Math.max(0,1-dt*14);pose.lie*=Math.max(0,1-dt*14);
      var sdu=smoothstep(mu);
      /* Track live landing target in case Meadow is already moving/orbiting while jumping down! */
      var mpLand=window.__meadowProject&&window.__meadowProject(meadow.lx0,meadow.ly,meadow.lz0);
      var lxT=mpLand?mpLand.x:meadow.x1,lyT=mpLand?mpLand.y:meadow.y1;
      px=lerp(meadow.x0,lxT,sdu);
      py=lerp(meadow.y0,lyT,sdu)-Math.sin(mu*Math.PI)*38;
      ground=py;
      depthZ=lerp(0.0,mpLand?mpLand.depth:0.18,sdu);
      pose.pitch=Math.sin(mu*Math.PI)*-0.28;
      pose.spineArch=Math.sin(mu*Math.PI)*0.18;
      setFeetLeap(mu);
      if(mu>=1){
        /* Place live 3D Meadow anchor right at touchdown! */
        meadow.anchored=true;
        meadow.lx=meadow.lx0;meadow.lz=meadow.lz0;
        var mp0=window.__meadowProject&&window.__meadowProject(meadow.lx,meadow.ly,meadow.lz);
        var curOrbit=(mp0?((mp0.dragYaw||0)+(mp0.swayYaw||0)):0);
        meadow.fromYaw=wrapAng(pose.yaw-curOrbit);
        meadow.toYaw=Math.PI*0.5;
        meadow.localYaw=meadow.fromYaw;
        meadow.phase='turn_in';meadow.t=0;meadow.dur=0.90;
        triggerLandImpulse(0.75);
        spawnPawWake(px,py,0,0,7,0.45);
      }
      return;
    }
    if(meadow.phase==='turn_in'){
      setTailMood('play');
      pose.rear*=Math.max(0,1-dt*12);pose.sit*=Math.max(0,1-dt*12);pose.lie*=Math.max(0,1-dt*12);
      var tu=smoothstep(mu);
      meadow.localYaw=lerp(meadow.fromYaw,meadow.toYaw,tu);
      pose.pitch*=Math.max(0,1-dt*10);
      pose.spineCurve=Math.sin(mu*Math.PI)*0.88*(meadow.toYaw>=meadow.fromYaw?1:-1);
      pose.headYaw=Math.sin(mu*Math.PI)*0.45*(meadow.toYaw>=meadow.fromYaw?1:-1);
      setFeetPivot(meadow.t,false);
      syncMeadowAnchor();
      if(mu>=1){meadow.phase='walk_deep';meadow.t=0;meadow.dur=3.0;pose.spineCurve=0;pose.headYaw=0;}
      return;
    }
    if(meadow.phase==='walk_deep'){
      setTailMood('stalk');
      pose.rear*=Math.max(0,1-dt*12);pose.sit*=Math.max(0,1-dt*12);pose.lie*=Math.max(0,1-dt*12);
      var wu=smoothstep(mu);
      meadow.lx=lerp(meadow.lx0,meadow.lx1,wu)+Math.sin(wu*Math.PI)*0.22;
      meadow.lz=lerp(meadow.lz0,meadow.lz1,wu);
      meadow.localYaw=Math.PI*0.5+Math.sin(meadow.t*1.2)*0.12;
      gait(dt,true,0.88);
      syncMeadowAnchor();
      if(mu>=1){meadow.phase='lounge_meadow';meadow.t=0;meadow.dur=3.8;meadow.fromYaw=meadow.localYaw;}
      return;
    }
    if(meadow.phase==='lounge_meadow'){
      /* Relaxed feline lounge / survey cycle anchored in the Meadow — stays locked on its spot if orbited! */
      setTailMood('idle');
      var lk=smoothstep(Math.min(1,meadow.t/0.75))*(meadow.t>meadow.dur-0.60?smoothstep((meadow.dur-meadow.t)/0.60):1);
      meadow.localYaw=lerp(meadow.fromYaw,YAW_R,smoothstep(Math.min(1,meadow.t/0.85)));
      pose.pitch*=0.85;pose.walkSway*=0.85;
      if(meadow.loungeLie){
        pose.lie=lk;pose.sit*=0.85;
        pose.rootY=lerp(0.77,0.48,lk);
        pose.spineCurve+=(0.36*lk-pose.spineCurve)*Math.min(1,dt*5);
        pose.spineArch+=(-0.08*lk-pose.spineArch)*Math.min(1,dt*5);
        if(lk>0.2)setFeetLie(lk);else setFeetStand(0.20);
      }else{
        pose.sit=lk;pose.lie*=0.85;
        pose.rootY=lerp(0.77,0.50,lk);
        if(lk>0.2)setFeetSit();else setFeetStand(0.20);
      }
      pose.headYaw=Math.sin(meadow.t*1.05)*0.36*lk;
      pose.headPitch=Math.sin(meadow.t*0.8)*0.08*lk;
      syncMeadowAnchor();
      if(mu>=1){meadow.phase='turn_out';meadow.t=0;meadow.dur=1.05;meadow.fromYaw=meadow.localYaw;meadow.toYaw=-Math.PI*0.5;}
      return;
    }
    if(meadow.phase==='turn_out'){
      setTailMood('play');
      pose.lie*=Math.max(0,1-dt*10);pose.sit*=Math.max(0,1-dt*10);
      var ou=smoothstep(mu);
      meadow.localYaw=lerp(meadow.fromYaw,meadow.toYaw,ou);
      pose.spineCurve=-Math.sin(mu*Math.PI)*0.94;
      pose.headYaw=-Math.sin(mu*Math.PI)*0.48;
      setFeetPivot(meadow.t,false);
      syncMeadowAnchor();
      if(mu>=1){meadow.phase='sprint_back';meadow.t=0;meadow.dur=1.40;pose.spineCurve=0;pose.headYaw=0;}
      return;
    }
    if(meadow.phase==='sprint_back'){
      setTailMood('play');
      pose.lie*=Math.max(0,1-dt*12);pose.sit*=Math.max(0,1-dt*12);pose.rear*=Math.max(0,1-dt*12);
      var bu=smoothstep(mu);
      meadow.lx=lerp(meadow.lx1,meadow.lx0-0.12,bu);
      meadow.lz=lerp(meadow.lz1,meadow.lz0+0.12,bu);
      meadow.localYaw=-Math.PI*0.5+Math.sin(meadow.t*2.4)*0.10;
      gait(dt,true,1.88);
      syncMeadowAnchor();
      if(mu>=1){
        /* Disconnect Meadow 3D anchor cleanly at live projected (px,py) and leap back to foreground HTML perches! */
        meadow.anchored=false;
        depthZ=0;
        headingDir=1;
        pose.yaw=YAW_R;
        collectPerches();
        var backP=perches[0]||null;
        if(backP){curPerch=null;startTransition(backP,'leap');}
        else{enter('perch');pickPerchAction('sit');}
      }
      return;
    }
  }

  /* Helper: sample live 3D tree capsule polyline with exact local tangent slope angle */
  function sampleTreePolySlope(pts,u){
    var p0=sampleTreePoly(pts,clamp(u-0.06,0,1));
    var p1=sampleTreePoly(pts,clamp(u+0.06,0,1));
    var pc=sampleTreePoly(pts,u);
    var dx=p1.sx-p0.sx,dy=p1.sy-p0.sy;
    pc.angle=Math.atan2(dy,dx);
    pc.dx=dx;pc.dy=dy;
    return pc;
  }

  /* ---------- /studio/ 3D VOLUMETRIC TREE CLIMBING & RIGGED BRANCH PARENTING ---------- */
  if(state==='tree'){
    tree.t+=dt;
    var tu=clamp(tree.t/Math.max(0.1,tree.dur),0,1);
    var su=smoothstep(tu);
    if(tree.phase==='drop'){
      setTailMood('play');
      allowLowFeet=true;
      pose.rear*=Math.max(0,1-dt*14);pose.sit*=Math.max(0,1-dt*14);pose.lie*=Math.max(0,1-dt*14);
      var dropX=lerp(tree.x0,clamp(tree.x0+(tree.baseX-tree.x0)*0.25,scale*0.6,W-scale*0.6),su);
      px=dropX;
      py=lerp(tree.y0,tree.baseY,su)-Math.sin(tu*Math.PI)*34;
      ground=py;
      depthZ=lerp(0.0,0.12,su);
      headingDir=tree.baseX>=px?1:-1;
      pose.yaw=headingYaw(headingDir);
      pose.pitch=Math.sin(tu*Math.PI)*-0.26;
      setFeetLeap(tu);
      if(tu>=1){tree.phase='sprint_to_tree';tree.t=0;tree.dur=1.20;tree.x0=px;tree.y0=py;}
      return;
    }
    if(tree.phase==='sprint_to_tree'){
      setTailMood('play');
      pose.rear*=Math.max(0,1-dt*14);pose.sit*=Math.max(0,1-dt*14);pose.lie*=Math.max(0,1-dt*14);
      px=lerp(tree.x0,tree.baseX,su);
      py=lerp(tree.y0,tree.baseY,su);
      ground=py;
      depthZ=lerp(0.15,1.48,su);
      pose.pitch+=(0-pose.pitch)*Math.min(1,dt*10);
      headingDir=tree.baseX>=tree.x0?1:-1;
      pose.yaw=headingYaw(headingDir);
      gait(dt,true,1.80);
      if(tu>=1){
        tree.phase='climb_trunk';tree.t=0;tree.dur=1.65;
        tree.x0=px;tree.y0=py;tree.enterPitch=pose.pitch;tree.enterYaw=pose.yaw;tree.enterDepth=depthZ;
        tree.smInit=false;tree.smBelly=0;tree.trunkAngle=0.0;tree.prevOrbitT=undefined;
        tree.pawHolds=[
          {h:0.06,stance:true,slope:0,x0:feet[0].x,y0:feet[0].y,tx:0.86,ty:0.24},
          {h:0.02,stance:true,slope:0,x0:feet[1].x,y0:feet[1].y,tx:0.74,ty:0.24},
          {h:-0.04,stance:true,slope:0,x0:feet[2].x,y0:feet[2].y,tx:-0.72,ty:0.14},
          {h:-0.08,stance:true,slope:0,x0:feet[3].x,y0:feet[3].y,tx:-0.58,ty:0.14}
        ];
      }
      return;
    }
    /* Helper: sample 3D local capsule polyline from stage.js TREE_CAPS */
    function sampleLocalCaps(arr,uVal){
      var f=clamp(uVal,0,1)*(arr.length-1),i=Math.min(arr.length-2,Math.floor(f)),t=f-i;
      var a=arr[i],b=arr[i+1];
      return {x:lerp(a[0],b[0],t),y:lerp(a[1],b[1],t),z:lerp(a[2],b[2],t),r:lerp(a[3],b[3],t),dx:b[0]-a[0],dy:b[1]-a[1],dz:b[2]-a[2]};
    }
    /* Helper: smooth 5-sample belly/chest/hip contour along trunk using dynamic Tessera FineContact */
    function sampleTrunkContour(lc,ox,oz){
      var offsets=[-0.28,-0.14,0.0,0.14,0.28];
      var hArr=[],nValid=0,centerHit=null;
      for(var k=0;k<offsets.length;k++){
        var fc=FineContact.feel('tree',lc.x+ox*lc.r,lc.y+offsets[k],lc.z+oz*lc.r,ox,0,oz,0.24,0.24);
        if(fc&&fc.hit){
          hArr.push(fc.height);
          nValid++;
          if(k===2)centerHit=fc;
        }else{
          hArr.push(0);
        }
      }
      var topH=(hArr[3]+hArr[4])*0.5,botH=(hArr[0]+hArr[1])*0.5;
      var bellyAdj=nValid>=3?clamp(Math.atan2(botH-topH,0.42),-0.22,0.22):0;
      return {center:centerHit,bellyAdj:bellyAdj};
    }
    if(tree.phase==='climb_trunk'){
      /* Adapted from dartsolarpunk/coral (src/core/touch.js & src/panther/anim-climb.js):
         - Rest-space Tessera-projected trunk anchor with C^1 MLS smoothing BEFORE live orbit
           projection (eliminates bark micro-jitter while preserving full 1.0x instant orbit tracking).
         - 5-sample belly contour + exponentially smoothed pitch/yaw + seamless entry blend.
         - True planted-claw diagonal climb footing [0.5, 0.0, 0.06, 0.56] with Tessera footholds. */
      setTailMood('alert');
      allowLowFeet=true;
      tree.trunkH=su;
      if(tree.trunkAngle===undefined)tree.trunkAngle=0.0;
      var blendIn=smoothstep(clamp(tu/0.24,0,1));
      var tCaps=window.__studioTreeCaps;
      var tpLive=window.__studioTreeProject&&window.__studioTreeProject();
      var targetPitch=lerp(0.36,1.18,smoothstep(clamp(tu/0.30,0,1)))*(tu>0.82?lerp(1,0.52,smoothstep((tu-0.82)/0.18)):1);
      if(tCaps&&tCaps.trunk&&window.__studioTreeProjectPoint){
        var lc=sampleLocalCaps(tCaps.trunk,tree.trunkH);
        var radOut=lc.r;
        var ox=Math.sin(tree.trunkAngle),oz=Math.cos(tree.trunkAngle);
        var cont=sampleTrunkContour(lc,ox,oz);
        var rawX=cont.center?cont.center.x:(lc.x+ox*radOut);
        var rawY=lc.y;
        var rawZ=cont.center?cont.center.z:(lc.z+oz*radOut);
        if(!tree.smInit){
          tree.smLx=rawX;tree.smLy=rawY;tree.smLz=rawZ;tree.smBelly=cont.bellyAdj;tree.smInit=true;
        }else{
          /* Fast push-out from bark, smooth settle-in (zero 1-frame spikes) */
          var kPos=easeK(10,dt);
          tree.smLx+=(rawX-tree.smLx)*kPos;
          tree.smLy+=(rawY-tree.smLy)*easeK(14,dt);
          tree.smLz+=(rawZ-tree.smLz)*kPos;
          tree.smBelly+=(cont.bellyAdj-tree.smBelly)*easeK(7,dt);
        }
        tree.lastLx=tree.smLx;tree.lastLy=tree.smLy;tree.lastLz=tree.smLz;
        var projT=window.__studioTreeProjectPoint(tree.smLx,tree.smLy,tree.smLz);
        if(projT){
          px=lerp(tree.x0,projT.sx,blendIn);
          py=lerp(tree.y0,projT.sy,blendIn);
          ground=py;
          depthZ=lerp(tree.enterDepth||1.48,clamp(projT.depth,1.15,1.68),blendIn);
          var liveOrbitT=(projT.dragYaw||0)+(projT.swayYaw||0);
          if(tree.prevOrbitT!==undefined){
            /* Apply live user orbit delta at 1.0x immediately, smooth only base climb heading */
            pose.yaw+=wrapAng(liveOrbitT-tree.prevOrbitT);
          }
          tree.prevOrbitT=liveOrbitT;
          var desiredYaw=Math.atan2(1,0)+tree.trunkAngle+liveOrbitT;
          var yawStep=clamp(wrapAng(desiredYaw-pose.yaw)*easeK(9,dt),-0.14,0.14);
          pose.yaw+=yawStep;
        }
        targetPitch+=tree.smBelly*blendIn;
      }else{
        var trPts=(tpLive&&tpLive.trunk)?tpLive.trunk:tree.trunkPts;
        var cPt=sampleTreePoly(trPts,su);
        px=lerp(tree.x0,cPt.sx-cPt.rPx*0.12,blendIn);
        py=lerp(tree.y0,cPt.sy,blendIn);
        ground=py;
        depthZ=lerp(tree.enterDepth||1.48,lerp(1.48,1.58,su),blendIn);
        var liveOrbitFB=(tpLive?((tpLive.dragYaw||0)+(tpLive.swayYaw||0)):0);
        var desiredYawFB=Math.atan2(1,0)+liveOrbitFB;
        pose.yaw+=wrapAng(desiredYawFB-pose.yaw)*easeK(9,dt);
      }
      pose.pitch+=(targetPitch-pose.pitch)*easeK(8,dt);
      pose.lie*=Math.exp(-dt*10);pose.sit*=Math.exp(-dt*10);pose.rear*=Math.exp(-dt*10);
      pose.rootY+=(0.73-pose.rootY)*easeK(9,dt);
      var archT=0.08+Math.sin(tree.t*6.5)*0.05;
      var curveT=Math.sin(tree.t*5.8)*0.11;
      pose.spineArch+=(archT-pose.spineArch)*easeK(10,dt);
      pose.spineCurve+=(curveT-pose.spineCurve)*easeK(10,dt);
      pose.headPitch+=(-0.26-pose.headPitch)*easeK(8,dt);

      /* True planted-claw diagonal climb footing (adapted from dartsolarpunk/coral anim-climb.js) */
      var cOff=[0.5,0.0,0.06,0.56];
      var cBase=(tree.t*1.18)%1;
      var cTargets=[],cLifts=[];
      for(var L=0;L<4;L++){
        var hold=tree.pawHolds[L];
        var cp=(cBase+cOff[L])%1;
        var isF=L<2;
        var bx=isF?(L===0?0.84:0.72):(L===2?-0.72:-0.58);
        var byBase=isF?0.24:0.13;
        if(cp<0.66){
          /* Stance: claw planted at rest-space trunk height hold.h -> smoothly tracks backward as body climbs */
          if(!hold.stance){
            hold.stance=true;
            hold.h=tree.trunkH+0.11;
          }
          var relH=clamp((hold.h-tree.trunkH)*1.35,-0.16,0.18);
          cTargets.push([bx+relH,byBase]);
          cLifts.push(0);
          feet[L].slope+=(hold.slope-feet[L].slope)*easeK(10,dt);
        }else{
          /* Swing: lift cleanly off bark with smooth Hermite arc & probe Tessera foothold ahead */
          var sw=(cp-0.66)/0.34;
          if(hold.stance){
            hold.stance=false;
            hold.x0=feet[L].x;hold.y0=feet[L].y;
            hold.tx=bx+0.16;hold.ty=byBase;
            if(tCaps&&tCaps.trunk){
              var lcNext=sampleLocalCaps(tCaps.trunk,clamp(tree.trunkH+0.13,0,1));
              var sideOff=(L%2===0?-0.08:0.08);
              var fcPaw=FineContact.feel('tree',lcNext.x+Math.sin(tree.trunkAngle)*lcNext.r+sideOff,lcNext.y,lcNext.z+Math.cos(tree.trunkAngle)*lcNext.r,Math.sin(tree.trunkAngle),0,Math.cos(tree.trunkAngle),0.22,0.22);
              if(fcPaw&&fcPaw.hit){
                hold.slope=clamp(Math.atan2(fcPaw.ny,Math.hypot(fcPaw.nx,fcPaw.nz))*0.35,-0.25,0.25);
              }
            }
          }
          var esw=smoothstep(sw);
          var liftC=3.05*Math.pow(Math.max(1e-4,sw),0.85)*Math.pow(Math.max(1e-4,1-sw),1.35)*0.11;
          cTargets.push([lerp(hold.x0,hold.tx,esw),lerp(hold.y0,hold.ty,esw)]);
          cLifts.push(liftC);
        }
      }
      lerpFeet(cTargets,easeK(14,dt),cLifts);
      if(tu>=1){
        tree.phase='climb_branch';tree.t=0;tree.dur=1.25;
        tree.x0=px;tree.y0=py;tree.enterPitch=pose.pitch;tree.enterYaw=pose.yaw;tree.enterDepth=depthZ;
        tree.smBrInit=false;tree.prevOrbitB=tree.prevOrbitT;
        tree.brHolds=[
          {u:0.05,stance:true,slope:0,x0:feet[0].x,y0:feet[0].y,tx:0.84,ty:0.04},
          {u:0.02,stance:true,slope:0,x0:feet[1].x,y0:feet[1].y,tx:0.74,ty:0.04},
          {u:-0.04,stance:true,slope:0,x0:feet[2].x,y0:feet[2].y,tx:-0.72,ty:0.02},
          {u:-0.08,stance:true,slope:0,x0:feet[3].x,y0:feet[3].y,tx:-0.58,ty:0.02}
        ];
      }
      return;
    }
    if(tree.phase==='climb_branch'){
      /* Smooth transition from trunk top onto curved branch with dynamic high-LOD Tessera
         foothold probing (auto-scales to n=12..16 at trunk-branch fork & curved limbs). */
      setTailMood('stalk');
      var targetU=0.78;
      tree.branchU=su*targetU;
      var brBlend=smoothstep(clamp(tu/0.26,0,1));
      var tCapsB=window.__studioTreeCaps;
      var tpLiveB=window.__studioTreeProject&&window.__studioTreeProject();
      var brPts=(tpLiveB&&tpLiveB.branches)?tpLiveB.branches[tree.branchIdx]:tree.branchPts;
      var bPt=sampleTreePolySlope(brPts,tree.branchU);
      if(tCapsB&&tCapsB.branches&&tCapsB.branches[tree.branchIdx]&&window.__studioTreeProjectPoint){
        var lcb=sampleLocalCaps(tCapsB.branches[tree.branchIdx],tree.branchU);
        var fcB=FineContact.feel('tree',lcb.x,lcb.y+lcb.r*0.55,lcb.z,0,1,0,0.24,0.24);
        var rawBx=lcb.x,rawBy=fcB&&fcB.hit?fcB.y:(lcb.y+lcb.r*0.48),rawBz=lcb.z;
        if(!tree.smBrInit){
          tree.smLx=tree.lastLx!==undefined?tree.lastLx:rawBx;
          tree.smLy=tree.lastLy!==undefined?tree.lastLy:rawBy;
          tree.smLz=tree.lastLz!==undefined?tree.lastLz:rawBz;
          tree.smBrInit=true;
        }
        var kB=easeK(10,dt);
        tree.smLx+=(rawBx-tree.smLx)*kB;
        tree.smLy+=(rawBy-tree.smLy)*kB;
        tree.smLz+=(rawBz-tree.smLz)*kB;
        var projB=window.__studioTreeProjectPoint(tree.smLx,tree.smLy,tree.smLz);
        if(projB){
          px=lerp(tree.x0,projB.sx,brBlend);
          py=lerp(tree.y0,projB.sy,brBlend);
          ground=py;
          depthZ=lerp(tree.enterDepth||1.52,clamp(projB.depth,1.15,1.68),brBlend);
          var liveOrbitB=(projB.dragYaw||0)+(projB.swayYaw||0);
          if(tree.prevOrbitB!==undefined){
            pose.yaw+=wrapAng(liveOrbitB-tree.prevOrbitB);
          }
          tree.prevOrbitB=liveOrbitB;
        }
      }else{
        px=lerp(tree.x0,bPt.sx,brBlend);
        py=lerp(tree.y0,bPt.sy-bPt.rPx*0.30,brBlend);
        ground=py;
        depthZ=lerp(tree.enterDepth||1.52,lerp(1.58,1.45,su),brBlend);
      }
      headingDir=bPt.dx<0?-1:1;
      var treeYawOff=(tpLiveB?((tpLiveB.dragYaw||0)+(tpLiveB.swayYaw||0)):0);
      var yawStepB=clamp(wrapAng(headingYaw(headingDir)+treeYawOff-pose.yaw)*easeK(9,dt),-0.14,0.14);
      pose.yaw+=yawStepB;
      var slopeP=clamp(headingDir>=0?-bPt.angle:wrapAng(bPt.angle+Math.atan2(0,-1)),-0.56,0.56);
      pose.pitch+=(slopeP-pose.pitch)*easeK(8,dt);
      pose.rootY+=(0.77-pose.rootY)*easeK(8,dt);
      pose.spineCurve*=Math.exp(-dt*7);
      pose.spineArch+=(-0.03-pose.spineArch)*easeK(8,dt);

      /* Smooth planted-paw branch stride with Tessera foothold probing along curved branch */
      var bOff=[0.25,0.75,0.0,0.5];
      var bBase=(tree.t*1.12)%1;
      var bTargets=[],bLifts=[];
      for(var L=0;L<4;L++){
        var bh=tree.brHolds[L];
        var bp=(bBase+bOff[L])%1;
        var isF2=L<2;
        var bx2=isF2?(L===0?0.84:0.72):(L===2?-0.72:-0.58);
        if(bp<0.68){
          if(!bh.stance){bh.stance=true;bh.u=tree.branchU+0.09;}
          var relU=clamp((bh.u-tree.branchU)*1.55,-0.17,0.18);
          bTargets.push([bx2+relU,0.0]);
          bLifts.push(0);
          feet[L].slope+=(slopeP*0.65-feet[L].slope)*easeK(10,dt);
        }else{
          var swB=(bp-0.68)/0.32;
          if(bh.stance){
            bh.stance=false;bh.x0=feet[L].x;bh.y0=feet[L].y;
            bh.tx=bx2+0.16;bh.ty=0.0;
            if(tCapsB&&tCapsB.branches&&tCapsB.branches[tree.branchIdx]){
              var lcFoot=sampleLocalCaps(tCapsB.branches[tree.branchIdx],clamp(tree.branchU+0.10,0,1));
              FineContact.feel('tree',lcFoot.x,lcFoot.y+lcFoot.r*0.55,lcFoot.z,0,1,0,0.22,0.22);
            }
          }
          var eswB=smoothstep(swB);
          var liftB=2.9*Math.pow(Math.max(1e-4,swB),0.85)*Math.pow(Math.max(1e-4,1-swB),1.35)*0.095;
          bTargets.push([lerp(bh.x0,bh.tx,eswB),lerp(bh.y0,bh.ty,eswB)]);
          bLifts.push(liftB);
        }
      }
      lerpFeet(bTargets,easeK(14,dt),bLifts);
      if(tu>=1){
        tree.branchU=targetU;tree.branchX=px;tree.branchY=py;
        tree.prevBx=px;tree.prevBy=py;tree.bVx=0;tree.bVy=0;
        tree.phase='lounge';tree.t=0;tree.dur=4.8;
      }
      return;
    }
    if(tree.phase==='lounge'){
      setTailMood('idle');
      var tCapsL=window.__studioTreeCaps;
      var tpLiveL=window.__studioTreeProject&&window.__studioTreeProject();
      var brPtsL=(tpLiveL&&tpLiveL.branches)?tpLiveL.branches[tree.branchIdx]:tree.branchPts;
      var bU=tree.branchU!==undefined?tree.branchU:0.78;
      var bPtL=sampleTreePolySlope(brPtsL,bU);
      var newBx=bPtL.sx,newBy=bPtL.sy-bPtL.rPx*0.28,newDepth=1.45;
      var orbitYaw=(tpLiveL?((tpLiveL.dragYaw||0)+(tpLiveL.swayYaw||0)):0);
      if(tCapsL&&tCapsL.branches&&tCapsL.branches[tree.branchIdx]&&window.__studioTreeProjectPoint){
        var lcL=sampleLocalCaps(tCapsL.branches[tree.branchIdx],bU);
        var fcL=FineContact.feel('tree',lcL.x,lcL.y+lcL.r*0.55,lcL.z,0,1,0,0.24,0.24);
        var rawByL=fcL&&fcL.hit?fcL.y:(lcL.y+lcL.r*0.48);
        /* Smooth rest-space vertical contact before live orbit projection -> zero micro-jitter + 1.0x orbit! */
        if(!tree.smBrInit){tree.smLx=lcL.x;tree.smLy=rawByL;tree.smLz=lcL.z;tree.smBrInit=true;}
        tree.smLx+=(lcL.x-tree.smLx)*easeK(10,dt);
        tree.smLy+=(rawByL-tree.smLy)*easeK(10,dt);
        tree.smLz+=(lcL.z-tree.smLz)*easeK(10,dt);
        var projL=window.__studioTreeProjectPoint(tree.smLx,tree.smLy,tree.smLz);
        if(projL){
          newBx=projL.sx;newBy=projL.sy;
          newDepth=clamp(projL.depth,1.15,1.72);
          orbitYaw=(projL.dragYaw||0)+(projL.swayYaw||0);
        }
      }else{
        var wDepth=(bPtL.w&&isFinite(bPtL.w))?clamp((bPtL.w-3.0)*0.18,-0.25,0.28):0;
        newDepth=clamp(1.45+wDepth,1.18,1.72);
      }
      if(tree.prevBx!==undefined){
        tree.bVx=clamp((newBx-tree.prevBx)/Math.max(0.008,dt),-420,420);
        tree.bVy=clamp((newBy-tree.prevBy)/Math.max(0.008,dt),-420,420);
      }
      tree.prevBx=newBx;tree.prevBy=newBy;
      px=newBx;py=newBy;ground=py;
      depthZ=newDepth;
      headingDir=-1;
      /* FULL 1.0x live orbit rotation */
      pose.yaw=headingYaw(headingDir)+orbitYaw;
      var lk=smoothstep(Math.min(1,tree.t/0.75))*(tree.t>tree.dur-0.60?smoothstep((tree.dur-tree.t)/0.60):1);
      var branchSlope=clamp(wrapAng(bPtL.angle+Math.atan2(0,-1)),-0.56,0.56);
      pose.pitch+=(branchSlope*0.88-pose.pitch)*easeK(9,dt);
      for(var L=0;L<4;L++)feet[L].slope+=(branchSlope*0.72-feet[L].slope)*easeK(10,dt);
      pose.spineArch+=(-0.10*lk-pose.spineArch)*easeK(8,dt);
      pose.spineCurve+=(0.30*lk-pose.spineCurve)*easeK(6,dt);
      pose.walkSway*=Math.exp(-dt*8);
      if(tree.loungeSit){
        pose.sit=lk;pose.lie*=Math.exp(-dt*8);
        pose.rootY=lerp(0.77,0.50,lk);
        if(lk>0.2)setFeetSit();else setFeetStand(0.20);
      }else{
        pose.lie=lk;pose.sit*=Math.exp(-dt*8);
        pose.rootY=lerp(0.77,0.48,lk);
        if(lk>0.2)setFeetLie(lk);else setFeetStand(0.20);
      }
      /* Head stabilization while lounging */
      pose.headYaw=Math.sin(tree.t*1.1)*0.34*lk;
      pose.headPitch=-branchSlope*0.42*lk+Math.sin(tree.t*0.8)*0.08*lk;
      if(tu>=1){
        tree.phase='descend';tree.t=0;
        tree.x0=px;tree.y0=py;
        var gPxD=Math.max(950,scale*14.4);
        var topYD=Math.min(py,tree.baseY)-28;
        var hUpD=Math.max(8,py-topYD),hDnD=Math.max(12,tree.baseY-topYD);
        tree.gPx=gPxD;
        tree.vy0=-Math.sqrt(2*gPxD*hUpD)+(tree.bVy||0)*0.22;
        tree.dur=clamp(Math.sqrt(2*hUpD/gPxD)+Math.sqrt(2*hDnD/gPxD),0.32,0.72);
        tree.landX=clamp(tree.baseX-40+(tree.bVx||0)*0.22,scale*0.6,W-scale*0.6);
      }
      return;
    }
    if(tree.phase==='descend'){
      setTailMood('play');
      allowLowFeet=true;
      pose.sit*=0.8;pose.lie*=0.8;
      var gPxD2=tree.gPx||Math.max(950,scale*14.4);
      var vy0D=tree.vy0!==undefined?tree.vy0:-220;
      px=lerp(tree.x0,tree.landX||tree.baseX-40,tu);
      py=tree.y0+vy0D*tree.t+0.5*gPxD2*tree.t*tree.t;
      if(tu>=0.96)py=lerp(py,tree.baseY,(tu-0.96)/0.04);
      ground=py;
      depthZ=lerp(1.45,1.38,su);
      headingDir=-1;
      pose.yaw=headingYaw(-1);
      var vyNow=vy0D+gPxD2*tree.t;
      pose.pitch=clamp(-Math.atan2(vyNow,Math.max(80,Math.abs((tree.landX||tree.baseX)-tree.x0)/Math.max(0.2,tree.dur)))*0.52,-0.42,0.34);
      pose.spineArch=tu<0.32?-0.18:0.34*smoothstep((tu-0.28)/0.45);
      setFeetLeap(tu);
      if(tu>=1){
        triggerLandImpulse(clamp(vyNow/(scale*4.4),0.55,1.25));
        spawnPawWake(px,py,0,0,9,0.52);
        tree.phase='sprint_back';tree.t=0;tree.dur=1.25;tree.x0=px;tree.y0=py;
      }
      return;
    }
    if(tree.phase==='sprint_back'){
      setTailMood('play');
      pose.rear*=Math.max(0,1-dt*14);pose.sit*=Math.max(0,1-dt*14);pose.lie*=Math.max(0,1-dt*14);
      var targetX=clamp(W*0.28,scale,W-scale);
      px=lerp(tree.x0,targetX,su);
      py=lerp(tree.y0,H*0.82,su);
      ground=py;
      depthZ=lerp(1.38,0.0,su);
      pose.pitch+=(0-pose.pitch)*Math.min(1,dt*10);
      headingDir=-1;
      pose.yaw=headingYaw(-1);
      gait(dt,true,1.95);
      if(tu>=1){
        depthZ=0;
        collectPerches();
        var randP=perches.length?perches[(Math.random()*perches.length)|0]:null;
        if(randP){curPerch=null;startTransition(randP,'leap');}
        else{enter('perch');pickPerchAction('sit');}
      }
      return;
    }
  }

  /* ---------- TRUE 3-PHASE SKELETON-DRIVEN C/U-CURVE TURNAROUND ---------- */
  if(state==='turn'){
    setTailMood('play');
    turn.t+=dt;
    var u=clamp(turn.t/Math.max(0.1,turn.dur),0,1);
    /* Phase 1 (0..0.35): head/neck lead 50-80 deg while pelvis stays planted & front paws cross-step.
       Phase 2 (0.18..0.72): 9 spine bones sequentially coil front-to-back via turnWave into tight C/U-curve.
       Phase 3 (0.36..0.94): pelvis & hind paws pivot-step around into new heading as front spine uncoils! */
    var yawU=smoothstep(clamp((u-0.36)/0.58,0,1));
    var curlEnv=Math.sin(u*Math.PI);
    var amp=turn.tight?1.24:1.06;

    turnWave.active=true;
    turnWave.u=u;
    turnWave.sign=turn.turnSign;
    turnWave.amp=amp;

    pose.lie*=0.82;pose.sit*=0.82;pose.rear*=0.82;
    pose.walkSway*=0.82;
    pose.rootY+=(0.75-0.03*curlEnv-pose.rootY)*Math.min(1,dt*9);
    pose.pitch+=(0.05*curlEnv-pose.pitch)*Math.min(1,dt*8);
    pose.spineArch*=0.85;
    pose.yaw=lerp(turn.fromYaw,turn.toYaw,yawU);
    pose.spineCurve=0;
    pose.headYaw=0;
    pose.headPitch=-0.06*curlEnv;

    /* Staggered paw choreography: front paws cross-step early, hind paws pivot-step around behind */
    var fp=clamp(u/0.55,0,1),hp=clamp((u-0.32)/0.62,0,1);
    var fl=Math.sin(fp*Math.PI*2)*0.18,hl=Math.sin(hp*Math.PI*2)*0.15;
    lerpFeet([
      [0.74-Math.sin(fp*Math.PI)*0.22, 0.04],
      [0.34+Math.sin(fp*Math.PI)*0.20, 0.05],
      [-0.90+Math.sin(hp*Math.PI)*0.18, 0.05],
      [-0.64-Math.sin(hp*Math.PI)*0.16, 0.05]
    ],0.28,[Math.max(0,fl),Math.max(0,-fl),Math.max(0,hl),Math.max(0,-hl)]);

    if(u>=1){
      turn.active=false;
      turnWave.active=false;
      turnCooldown=5.5;
      headingDir=turn.targetDir;
      pose.yaw=headingYaw(headingDir);
      pose.spineCurve=0;
      pose.headYaw=0;
      enter(turn.resumeState);
    }
    py=ground;
    return;
  }

  /* ---------- REACT ---------- */
  if(state==='react'){
    setTailMood('alert');
    var k=stateT;
    var towardWorld=clickX<px?-1:1;
    var toward=towardWorld*headingDir;
    if(reactName==='growl'){
      var rIn=smoothstep(clamp(k/0.24,0,1)),rOut=smoothstep(clamp((1.85-k)/0.30,0,1)),rEnv=rIn*rOut;
      var ekR=easeK(10,dt);
      pose.lie*=Math.exp(-dt*10);pose.sit*=Math.exp(-dt*10);pose.rear*=Math.exp(-dt*10);
      pose.rootY+=(lerp(0.75,0.66,rEnv)-pose.rootY)*ekR;
      pose.pitch+=(-0.13*rEnv-pose.pitch)*ekR;
      pose.spineArch+=(0.16*rEnv-pose.spineArch)*ekR;
      pose.headYaw+=(toward*0.36*rEnv-pose.headYaw)*ekR;
      pose.headPitch+=(-0.22*rEnv-pose.headPitch)*ekR;
      pose.jaw=rEnv*(0.92+0.08*Math.sin(k*15));
      pose.ear=rEnv*1.12;
      setFeetStand(easeK(12,dt));
      if(k>1.85){pose.jaw=0;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('prowl');}
    }else if(reactName==='head_shake'){
      pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;
      pose.rootY+=(0.75-pose.rootY)*Math.min(1,dt*8);
      pose.headYaw=toward*0.20+Math.sin(k*25)*0.42;
      pose.headPitch=Math.sin(k*19)*0.12;
      pose.spineCurve=Math.sin(k*18)*0.24;
      pose.jaw=0.58+0.16*Math.sin(k*14);
      pose.ear=0.78;
      setFeetStand(0.22);
      if(k>1.65){pose.jaw=0;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('sit');}
    }else if(reactName==='rear_swat'){
      var rEnv=Math.sin(Math.min(1,k/1.8)*Math.PI);
      pose.lie*=0.8;pose.sit*=0.8;
      pose.rear=rEnv*0.88;
      pose.rootY=lerp(0.76,0.68,rEnv);
      pose.headYaw=toward*0.32;
      pose.headPitch=0.14*rEnv;
      pose.jaw=0.45*rEnv;
      pose.ear=-0.12;
      var swat=Math.sin(k*14)*0.16*rEnv;
      lerpFeet([
        [0.92+swat, 1.16*rEnv+0.04*(1-rEnv)],
        [0.74-swat*0.5, 1.04*rEnv+0.04*(1-rEnv)],
        [-0.56, 0.04],
        [-0.38, 0.04]
      ],0.26,[0,0,0,0]);
      if(k>1.85){pose.rear=0;pose.jaw=0;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('prowl');}
    }else if(reactName==='stretch_react'){
      setTailMood('play');
      var sEnv=Math.sin(Math.min(1,k/2.2)*Math.PI);
      pose.lie*=0.8;pose.sit*=0.8;pose.rear*=0.8;
      pose.rootY=lerp(0.77,0.80,sEnv);
      pose.pitch=-0.34*sEnv;
      pose.spineArch=0.32*sEnv;
      pose.headPitch=0.28*sEnv;
      pose.ear=-0.10;
      setFeetStretch();
      if(k>2.25){enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('sit');}
    }else{
      var ru=clamp(k/1.45,0,1);
      pose.lie*=0.8;pose.sit*=0.8;pose.rear*=0.8;
      pose.rootY+=(0.74-pose.rootY)*Math.min(1,dt*8);
      turnWave.active=true;turnWave.u=ru;turnWave.sign=(toward>=0?1:-1);turnWave.amp=0.85;
      pose.headYaw=Math.sin(ru*Math.PI)*0.48*toward;
      pose.ear=-0.18;
      setFeetPivot(k,true);
      if(k>1.5){turnWave.active=false;enter(introStep<6?'intro':'perch');if(state==='perch')pickPerchAction('sniff');}
    }
    py=ground;
    return;
  }

  /* ---------- HUMMINGBIRD <-> PANTHER INTERACTION ---------- */
  var si=window.__studioInteract;
  if(si&&si.bird&&si.bird.active&&(si.bird.phase==='stare'||si.bird.phase==='dart_around')&&state==='perch'){
    setTailMood('play');
    var bdx=si.bird.screenX-px;
    var side=(bdx>=0?1:-1)*headingDir;
    pose.lie*=0.88;pose.rear*=0.85;pose.walkSway*=0.85;
    if(si.bird.phase==='stare'){
      /* Curious sniff & face-to-face stare-down */
      pose.headYaw+=(clamp(side*0.18, -0.4, 0.4)+Math.sin(time*5.2)*0.05-pose.headYaw)*Math.min(1,dt*8);
      pose.headPitch+=(0.14+Math.sin(time*7.4)*0.04-pose.headPitch)*Math.min(1,dt*8);
      pose.spineCurve+=(side*0.12-pose.spineCurve)*Math.min(1,dt*6);
      pose.ear+=(-0.20-pose.ear)*Math.min(1,dt*8);
      setFeetStand(0.14);
    }else{
      /* Snappy hummingbird dart around head/tail -> panther whips head & curls spine to track! */
      var trackDir=bdx>=0?1:-1;
      var relSign=trackDir*headingDir;
      pose.headYaw+=(clamp(-relSign*0.72,-0.85,0.85)-pose.headYaw)*Math.min(1,dt*12);
      pose.spineCurve+=(clamp(-relSign*0.82,-0.95,0.95)-pose.spineCurve)*Math.min(1,dt*10);
      pose.headPitch+=(0.20-pose.headPitch)*Math.min(1,dt*10);
      pose.ear+=(-0.24-pose.ear)*Math.min(1,dt*10);
      setFeetPivot(time,true);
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
      headingDir=1;
      pose.yaw=YAW_R;
      px=Math.max(-scale*1.3,p0.left-scale*1.1);
      ground=p0.top;
      py=ground;
      introStep=1;
      stateT=0;
    }else if(introStep===1){
      setTailMood('stalk');
      curPerch=p0;
      ground+=(p0.top-ground)*Math.min(1,dt*6);
      var stopX=lerp(b0.minX,b0.maxX,0.72);
      px+=dt*scale*1.02;
      gait(dt,true);
      decayPose(dt);
      if(px>=stopX){px=stopX;introStep=2;stateT=0;}
    }else if(introStep===2){
      setTailMood('idle');
      decayPose(dt);
      setFeetStand(0.18);
      pose.headYaw=Math.sin(stateT*1.8)*0.28;
      if(stateT>0.85){
        introStep=3;
        var pMeadow=findPerchByQuery('meadow');
        if(pMeadow&&pMeadow!==curPerch){
          startTransition(pMeadow,'step_down');
          return;
        }
        introStep=5;stateT=0;
      }
    }else if(introStep===3||introStep===4){
      introStep=5;stateT=0;
    }else if(introStep===5){
      setTailMood('idle');
      var lk=smoothstep(Math.min(1,stateT/1.1));
      pose.lie=lk;
      pose.rootY=lerp(0.77,0.48,lk);
      pose.headYaw=Math.sin(stateT*0.85)*0.42;
      setFeetLie(lk);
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
      setTailMood('stalk');
      var isRun=trans.phase==='runup';
      var dx=trans.takeoffX-px;
      var wantDir=dx>=0?1:-1;
      if(Math.abs(dx)>12&&wantDir!==headingDir){
        startTurnAround(wantDir,'transition');
        return;
      }
      var sp=scale*(isRun?1.58:1.02);
      px+=Math.sign(dx)*Math.min(Math.abs(dx),sp*dt);
      ground+=(trans.takeoffY-ground)*Math.min(1,dt*8);
      gait(dt,true,isRun?1.45:1.0);
      decayPose(dt);
      if(Math.abs(trans.takeoffX-px)<6||u>=1){
        px=trans.takeoffX;
        trans.t=0;
        var launchDir=Math.abs(trans.landX-trans.takeoffX)>10?((trans.landX-trans.takeoffX)>=0?1:-1):headingDir;
        if(trans.kind==='leap'){
          trans.phase='coil';
          trans.dur=0.34;
        }else{
          trans.phase='move';
          trans.dur=trans.kind==='stride_across'?0.52:0.68;
        }
        if(launchDir!==headingDir){
          startTurnAround(launchDir,'transition');
          return;
        }
      }
      py=ground;
      return;
    }

    if(trans.phase==='coil'){
      setTailMood('stalk');
      var cu=smoothstep(u);
      var eff=clamp(Math.hypot(trans.landX-trans.takeoffX,trans.landY-trans.takeoffY)/Math.max(120,scale*2.0),0.55,1.35);
      trans.effort=eff;
      pose.lie*=0.8;pose.sit*=0.8;pose.rear*=0.8;
      pose.rootY=lerp(0.77,lerp(0.54,0.45,clamp(eff-0.4,0,1)),cu);
      pose.pitch=lerp(0,0.16*eff,cu);
      pose.spineArch=lerp(0,0.24*eff,cu);
      pose.headPitch=lerp(0,0.18,cu);
      pose.ear=-0.16*cu;
      setFeetCoil();
      py=ground;
      if(u>=1){
        trans.phase='move';
        trans.t=0;
        var gPx=Math.max(950,scale*14.4);
        var topY=Math.min(trans.takeoffY,trans.landY)-Math.max(24,trans.arcH*0.72);
        var hUp=Math.max(8,trans.takeoffY-topY);
        var hDown=Math.max(8,trans.landY-topY);
        var tUp=Math.sqrt(2*hUp/gPx);
        var tDown=Math.sqrt(2*hDown/gPx);
        trans.gPx=gPx;
        trans.vy0=-Math.sqrt(2*gPx*hUp);
        trans.dur=clamp(tUp+tDown,0.28,0.72);
        spawnPawWake(px,py,-headingDir*40,0,5,0.40);
      }
      return;
    }

    if(trans.phase==='move'){
      allowLowFeet=true;
      if(trans.kind==='step_down'||trans.kind==='step_up'){
        setTailMood('stalk');
        var su=smoothstep(u);
        px=lerp(trans.takeoffX,trans.landX,su);
        py=lerp(trans.takeoffY,trans.landY,su);
        ground=py;
        var goingDown=(trans.kind==='step_down');
        pose.pitch=Math.sin(u*Math.PI)*(goingDown?-0.32:0.28);
        pose.rootY=0.75-Math.sin(u*Math.PI)*0.05;
        pose.headPitch=Math.sin(u*Math.PI)*(goingDown?-0.20:0.16);
        pose.spineArch=Math.sin(u*Math.PI)*(goingDown?-0.08:0.10);

        var frontY=clamp((py-trans.landY)/scale+0.04,-0.65,0.40);
        var rearY=clamp((py-trans.takeoffY)/scale+0.04,-0.48,0.62);
        var fBlend=smoothstep(clamp(u*1.7,0,1));
        var rBlend=smoothstep(clamp((u-0.35)/0.65,0,1));
        var fyA=lerp(0.08,frontY,fBlend)+Math.sin(fBlend*Math.PI)*0.06;
        var ryA=lerp(rearY,0.04,rBlend)+Math.sin(rBlend*Math.PI)*0.08;
        lerpFeet([
          [lerp(0.88,0.84,u), fyA],
          [lerp(0.40,0.32,u), lerp(0.05,frontY,smoothstep(clamp((u-0.12)*1.5,0,1)))],
          [lerp(-0.96,-0.98,u), ryA],
          [lerp(-0.66,-0.64,u), lerp(rearY,0.05,smoothstep(clamp((u-0.45)/0.55,0,1)))]
        ],0.38,[0,0,0,0]);
      }else if(trans.kind==='stride_across'){
        setTailMood('stalk');
        var stu=smoothstep(u);
        px=lerp(trans.takeoffX,trans.landX,stu);
        py=lerp(trans.takeoffY,trans.landY,stu)-Math.sin(u*Math.PI)*Math.min(34,scale*0.24);
        ground=py;
        pose.pitch=Math.cos(u*Math.PI)*0.15;
        pose.rootY=0.76;
        pose.headPitch=0.06;
        lerpFeet([
          [lerp(1.02,0.84,u), 0.04+Math.sin(u*Math.PI)*0.14],
          [lerp(0.58,0.30,u), 0.04+Math.sin(u*Math.PI)*0.08],
          [lerp(-1.06,-0.96,u), 0.04+Math.sin(u*Math.PI)*0.10],
          [lerp(-0.78,-0.64,u), 0.04+Math.sin(u*Math.PI)*0.06]
        ],0.34,[0,0,0,0]);
      }else{
        setTailMood('play');
        /* Exact ballistic parabola: constant horizontal velocity + real Earth gravity acceleration all the way to impact! */
        var tEl=trans.t;
        var gPx=trans.gPx||Math.max(950,scale*14.4);
        var vy0=(trans.vy0!==undefined)?trans.vy0:-Math.sqrt(2*gPx*Math.max(12,trans.arcH));
        px=lerp(trans.takeoffX,trans.landX,u);
        py=trans.takeoffY+vy0*tEl+0.5*gPx*tEl*tEl;
        if(u>=0.98)py=lerp(py,trans.landY,(u-0.98)/0.02);
        ground=py;
        var vxReal=Math.max(60,Math.abs(trans.landX-trans.takeoffX)/Math.max(0.15,trans.dur));
        var vyReal=vy0+gPx*tEl;
        trans.impactVy=vyReal;
        var effL=trans.effort||0.9;
        pose.pitch=clamp(-Math.atan2(vyReal,vxReal)*0.60,-0.44,0.40);
        pose.spineCurve*=0.82;
        pose.rootY=0.75;
        /* Effort-proportional spinal flexion: athletic takeoff stretch -> strong upward feline back arch at apex & descent! */
        var stretchPart=Math.sin(clamp(u/0.40,0,1)*Math.PI)*-0.22*effL;
        var domeArch=smoothstep(clamp((u-0.26)/0.44,0,1))*0.38*effL;
        pose.spineArch=stretchPart+domeArch;
        pose.headPitch=-pose.pitch*0.35;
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
          trans.dur=0.44;
          trans.hindHit=false;
        }else{
          pickPerchAction();
        }
      }
      return;
    }

    if(trans.phase==='land'){
      var imp=clamp((trans.impactVy||320)/(scale*4.4),0.50,1.30);
      if(trans.t<=dt*1.5){
        triggerLandImpulse(imp*0.55);
        spawnPawWake(px+headingDir*scale*0.35,py,0,0,Math.round(5+imp*4),0.40+imp*0.14);
      }
      setTailMood('idle');
      var lt=trans.t;
      /* Abrupt staggered 4-paw landing sequence:
         0.00..0.07s: Lead front paw (FN) touches down first; trailing front paw (FF) lowering; hind paws tucked.
         0.07..0.14s: Second front paw (FF) plants (~0.07s offset); shoulders compress.
         0.14..0.24s: Both hind paws (RN + RF) land TOGETHER close behind with deep abrupt 90-lb compression!
         0.24..0.44s: Casual, fluid un-compression / straightening out before walking off! */
      var fnP=smoothstep(clamp(lt/0.05,0,1));
      var ffP=smoothstep(clamp((lt-0.065)/0.065,0,1));
      var hindP=smoothstep(clamp((lt-0.13)/0.085,0,1));
      if(lt>=0.135&&!trans.hindHit){
        trans.hindHit=true;
        triggerLandImpulse(imp);
        spawnPawWake(px-headingDir*scale*0.32,py,0,0,Math.round(6+imp*5),0.44+imp*0.16);
      }
      var compIn=smoothstep(clamp(lt/0.19,0,1));
      var compOut=smoothstep(clamp((lt-0.21)/0.23,0,1));
      var comp=compIn*(1-compOut);
      pose.rootY=0.77-comp*(0.20+0.07*imp);
      pose.pitch=lerp(-0.16*imp, 0.04*imp, hindP)*(1-compOut);
      pose.spineArch=lerp(0.28, 0.16*imp, hindP)*(1-compOut);
      pose.headPitch=-0.08*(1-compOut);
      pose.ear=0;
      lerpFeet([
        [lerp(0.86,0.82,fnP), lerp(0.06,0.04,fnP)],
        [lerp(0.56,0.32,ffP), lerp(0.14,0.05,ffP)],
        [lerp(-0.82,-0.96,hindP), lerp(0.22,0.05,hindP)],
        [lerp(-0.62,-0.66,hindP), lerp(0.19,0.05,hindP)]
      ],0.42,[0,0,0,0]);
      ground=trans.to.top;
      py=ground;
      if(lt>=trans.dur)pickPerchAction();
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
    setTailMood('stalk');
    var b=curPerch?perchBounds(curPerch):{minX:px,maxX:px,cx:px};
    prowlTargetX=clamp(prowlTargetX,b.minX,b.maxX);
    var pdx=prowlTargetX-px;
    decayPose(dt);
    if(Math.abs(pdx)>5){
      var wantDirP=pdx>0?1:-1;
      if(wantDirP!==headingDir){
        if(turnCooldown<=0){
          startTurnAround(wantDirP,'perch');
          return;
        }
        prowlTargetX=px;
        setFeetStand(0.20);
        pose.walkSway*=0.85;
      }else
      px+=Math.sign(pdx)*Math.min(Math.abs(pdx),scale*0.86*dt);
      gait(dt,true,0.92);
    }else{
      setFeetStand(0.20);
      pose.walkSway*=0.85;
    }
  }else if(action==='sit'){
    setTailMood('idle');
    var sk=smoothstep(Math.min(1,stateT/0.65))*(stateT>actionDur-0.55?smoothstep((actionDur-stateT)/0.55):1);
    pose.lie*=0.85;pose.rear*=0.85;pose.spineArch*=0.85;pose.spineCurve*=0.85;pose.walkSway*=0.85;
    pose.sit=sk;
    pose.rootY=lerp(0.77,0.52,sk);
    pose.pitch*=0.85;
    pose.headYaw=Math.sin(stateT*1.3)*0.30*sk;
    pose.headPitch=Math.sin(stateT*0.9)*0.08*sk;
    pose.yaw+=wrapAng(headingYaw(headingDir)-pose.yaw)*Math.min(1,dt*5);
    if(sk>0.2)setFeetSit();else setFeetStand(0.20);
  }else if(action==='lie'){
    setTailMood('idle');
    var lk=smoothstep(Math.min(1,stateT/0.85))*(stateT>actionDur-0.65?smoothstep((actionDur-stateT)/0.65):1);
    pose.sit*=0.85;pose.rear*=0.85;pose.walkSway*=0.85;
    pose.lie=lk;
    pose.rootY=lerp(0.77,0.31,lk);
    pose.pitch*=0.85;
    var curlS=headingDir>=0?-1:1;
    pose.spineCurve+=(0.42*curlS*lk-pose.spineCurve)*Math.min(1,dt*4.5);
    pose.spineArch+=(-0.09*lk-pose.spineArch)*Math.min(1,dt*4.5);
    pose.headYaw=(0.30*curlS+Math.sin(stateT*0.85)*0.22)*lk;
    pose.headPitch=(-0.05+Math.sin(stateT*1.15)*0.08)*lk;
    pose.yaw+=wrapAng(headingYaw(headingDir)-pose.yaw)*Math.min(1,dt*5);
    if(lk>0.2)setFeetLie(lk);else setFeetStand(0.20);
  }else if(action==='stalk_turn'){
    /* Safeguard: never re-trigger turn from perch; transition cleanly to sniff */
    action='sniff';
    actionDur=2.0;
    stateT=0;
  }else if(action==='curve'){
    setTailMood('play');
    var cu=stateT/actionDur;
    var env=Math.sin(cu*Math.PI);
    pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;pose.walkSway*=0.85;
    pose.rootY+=(0.76-pose.rootY)*Math.min(1,dt*6);
    pose.pitch=Math.sin(cu*Math.PI*2)*0.06;
    pose.spineCurve=Math.sin(cu*Math.PI*2)*0.72*curveDir*env;
    pose.headYaw=pose.spineCurve*0.52;
    pose.yaw+=wrapAng(headingYaw(headingDir)-pose.yaw)*Math.min(1,dt*5);
    setFeetStand(0.18);
  }else if(action==='stretch'){
    setTailMood('play');
    var stIn=smoothstep(Math.min(1,stateT/0.75));
    var stOut=stateT>actionDur-0.65?smoothstep((actionDur-stateT)/0.65):1;
    var stk=stIn*stOut;
    pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;pose.spineCurve*=0.85;pose.walkSway*=0.85;
    pose.rootY=lerp(0.77,0.80,stk);
    pose.pitch=-0.34*stk;
    pose.spineArch=0.34*stk;
    pose.headPitch=0.30*stk;
    pose.headYaw=Math.sin(stateT*1.2)*0.10*stk;
    pose.ear=-0.12*stk;
    pose.yaw+=wrapAng(headingYaw(headingDir)-pose.yaw)*Math.min(1,dt*5);
    if(stk>0.2)setFeetStretch();else setFeetStand(0.20);
  }else if(action==='hind_reach'){
    setTailMood('play');
    var rIn=smoothstep(Math.min(1,stateT/0.62));
    var rOut=stateT>actionDur-0.58?smoothstep((actionDur-stateT)/0.58):1;
    var rk=rIn*rOut;
    pose.lie*=0.85;pose.sit*=0.85;pose.spineArch*=0.85;pose.spineCurve*=0.85;pose.walkSway*=0.85;
    pose.rear=rk;
    pose.rootY=lerp(0.77,0.68,rk);
    pose.pitch*=0.85;
    pose.headPitch=0.20*rk;
    pose.headYaw=Math.sin(stateT*1.8)*0.22*rk;
    pose.ear=-0.14*rk;
    pose.yaw+=wrapAng(headingYaw(headingDir)-pose.yaw)*Math.min(1,dt*5);
    if(rk>0.18)setFeetHindReach(stateT);else setFeetStand(0.20);
  }else if(action==='sniff'){
    setTailMood('stalk');
    var snIn=smoothstep(Math.min(1,stateT/0.45));
    var snOut=stateT>actionDur-0.45?smoothstep((actionDur-stateT)/0.45):1;
    var snk=snIn*snOut;
    pose.lie*=0.85;pose.sit*=0.85;pose.rear*=0.85;pose.spineArch*=0.85;pose.spineCurve*=0.85;pose.walkSway*=0.85;
    pose.rootY=lerp(0.77,0.72,snk);
    pose.pitch=-0.12*snk;
    pose.headPitch=(-0.38+Math.sin(stateT*7.5)*0.06)*snk;
    pose.headYaw=Math.sin(stateT*2.2)*0.24*snk;
    pose.yaw+=wrapAng(headingYaw(headingDir)-pose.yaw)*Math.min(1,dt*5);
    setFeetStand(0.20);
  }

  if(document.body.dataset.page==='studio'&&!(document.getElementById('menu')&&document.getElementById('menu').open)){
    treeTimer-=dt;
    if(treeTimer<=0&&stateT>1.2){startTreeClimb();return;}
  }
  if(stateT>=actionDur){
    pose.yaw=headingYaw(headingDir);
    if(document.body.dataset.page==='contact'&&Math.random()<0.42){
      startMeadowRoam();
      return;
    }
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
    var sx=px+x2*scale;
    var syy=py-wp[i*3+1]*scale;
    if(sx<minx)minx=sx;if(sx>maxx)maxx=sx;if(syy<miny)miny=syy;if(syy>maxy)maxy=syy;
  }
  var pad=scale*0.20;
  return x>=minx-pad&&x<=maxx+pad&&y>=miny-pad&&y<=maxy+pad;
}
function vocalForReaction(rName){
  if(rName==='growl')return 'growl';
  if(rName==='head_shake'||rName==='rear_swat')return 'snarl';
  return Math.random()<0.55?'rumble':'growl';
}
function triggerRandomReaction(cx,forcedName){
  clickX=cx!==undefined?cx:px+headingDir*80;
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
  if(e.button||state==='tree'||state==='meadow')return;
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
  updateTail(REDUCED?0:dt);
  if(!REDUCED){
    /* Damped harmonic landing compression spring: sq'' = -196*sq - 27*sq' (dartsolarpunk/coral animator.js) */
    var acc=-landSpring*196-landVel*27;
    landVel+=acc*dt;landSpring+=landVel*dt;
    if(Math.abs(landSpring)<1e-4&&Math.abs(landVel)<1e-4){landSpring=0;landVel=0;}
    /* Independent living ear twitches */
    earTimerN-=dt;if(earTimerN<=0){earTwitchN=1;earTimerN=2.8+Math.random()*4.5;}
    earTimerF-=dt;if(earTimerF<=0){earTwitchF=1;earTimerF=3.2+Math.random()*5.0;}
    earTwitchN*=Math.exp(-dt*10);earTwitchF*=Math.exp(-dt*10);
    stepWakeMotes(dt);
  }
  if(REDUCED&&!manualPose&&state==='intro'&&introStep<3){
    collectPerches();
    var p0=perches[0];
    if(p0){curPerch=p0;px=perchBounds(p0).cx;ground=p0.top;py=ground;}
    pose.lie=1;pose.rootY=0.48;setFeetLie(1);introStep=3;
  }
  if(!manualPose){
    var topNeed=state==='transition'?scale*0.55:scale*0.85;
    if(py<topNeed)py=topNeed;
    if(py>H-4)py=H-4;
    px=Math.max(-scale*2.2,Math.min(W+scale*1.5,px));
  }
  applyPose();
  /* Publish live 3D coordinates for Meadow 16-segment grass collision & Hummingbird interaction */
  var effScalePub=scale/(1+depthZ*1.15);
  var cyP=Math.cos(pose.yaw),syP=Math.sin(pose.yaw);
  var hxL=wp[B.head*3]+0.28,hyL=wp[B.head*3+1]+0.02,hzL=wp[B.head*3+2];
  var noseX=px+(hxL*cyP+hzL*syP)*effScalePub;
  var noseY=py-hyL*effScalePub;
  var rxL=wp[B.pelvis*3]-0.24,ryL=wp[B.pelvis*3+1]+0.06,rzL=wp[B.pelvis*3+2];
  var rumpX=px+(rxL*cyP+rzL*syP)*effScalePub;
  var rumpY=py-ryL*effScalePub;
  window.__studioInteract=window.__studioInteract||{};
  window.__studioInteract.panther={noseX:noseX,noseY:noseY,rumpX:rumpX,rumpY:rumpY,headingDir:headingDir,px:px,py:py,scale:effScalePub};
  var spd=Math.hypot(px-prevPx,py-prevPy)/Math.max(0.008,dt)/Math.max(80,scale);
  prevPx=px;prevPy=py;
  /* Publish 4 live 3D skeleton collision spheres (front paws/chest, mid-torso, pelvis/hind paws, head) for exact Meadow grass collision */
  var mSpheres=null;
  if(state==='meadow'){
    function boneGroundPt(bIdx,radMul){
      var bx=wp[bIdx*3],bz=wp[bIdx*3+2];
      return {sx:px+(bx*cyP+bz*syP)*effScalePub,sy:py,rPx:effScalePub*radMul};
    }
    mSpheres=[
      boneGroundPt(B.chest, 0.56),
      boneGroundPt(B.rib2,  0.64),
      boneGroundPt(B.pelvis,0.58),
      boneGroundPt(B.FNp,   0.46)
    ];
  }
  var pawSpheres=null;
  if(state==='meadow'&&meadow.anchored){
    var cyM=Math.cos(meadow.localYaw),syM=Math.sin(meadow.localYaw);
    var mScale=0.46;
    function localBoneSphere(bIdx,rad){
      var bx=wp[bIdx*3]*mScale,bz=wp[bIdx*3+2]*mScale;
      return {lx:meadow.lx+bx*cyM+bz*syM,lz:meadow.lz-bx*syM+bz*cyM,r:rad};
    }
    pawSpheres=[
      localBoneSphere(B.FNp,0.34),
      localBoneSphere(B.FFp,0.34),
      localBoneSphere(B.RNp,0.34),
      localBoneSphere(B.RFp,0.34),
      localBoneSphere(B.rib2,0.52)
    ];
  }
  window.__pantherMeadow={active:state==='meadow',anchored:state==='meadow'&&meadow.anchored,localAnchor:(state==='meadow'&&meadow.anchored)?{lx:meadow.lx,ly:meadow.ly,lz:meadow.lz,localYaw:meadow.localYaw}:null,pawSpheres:pawSpheres,nx:(px/Math.max(1,W))*2-1,depthZ:depthZ,speed:clamp(spd,0,2.5),px:px,py:py,spheres:mSpheres};
  var tRustle=(state==='tree'&&(tree.phase==='climb_trunk'||tree.phase==='climb_branch'||tree.phase==='lounge'||tree.phase==='descend'))?(tree.phase==='lounge'?0.45:1.0):0;
  window.__pantherTree={active:tRustle>0,tx:(px/Math.max(1,W))*2-1,ty:1-(py/Math.max(1,H))*2,rustle:tRustle,phase:state==='tree'?tree.phase:null};
  gl.clearColor(0,0,0,0);gl.clearDepth(1.0);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.useProgram(prog);gl.bindVertexArray(vao);
  gl.uniformMatrix4fv(U.uBone,false,skin);
  gl.uniform1f(U.uScaleP,SCALE_P);
  gl.uniform2f(U.uView,W,H);
  gl.uniform2f(U.uOrg,px,py);
  /* Smooth Foreground <-> Background depth layer pass-through (z-index: 3 in front of text <-> z-index: 1 behind <main> text) */
  if(window.__dmLayerState===undefined)window.__dmLayerState={behind:false,morph:1,target:false};
  var ls=window.__dmLayerState;
  var wantBehind=depthZ>=0.16;
  if(wantBehind!==ls.target){ls.target=wantBehind;ls.morph=0;}
  if(ls.morph<1){
    ls.morph=Math.min(1,ls.morph+dt/0.26);
    if(ls.morph>=0.5&&ls.behind!==ls.target){
      ls.behind=ls.target;
      cv.style.zIndex=ls.behind?'1':'3';
    }
  }
  var layerMorphFade=ls.morph<1?(1-0.34*Math.sin(ls.morph*Math.PI)):1;
  var effScale=scale/(1+depthZ*1.15);
  var effAlpha=alpha*(1-depthZ*0.24)*layerMorphFade;
  gl.uniform1f(U.uScale,effScale);
  gl.uniform1f(U.uYaw,pose.yaw);
  gl.uniform1f(U.uPx,Math.max(1.0,effScale/140)*dpr);
  gl.uniform1f(U.uTime,time);
  gl.uniform1f(U.uFlare,state==='react'?Math.max(0,1-stateT/1.8):0);
  gl.uniform1f(U.uAlpha,effAlpha);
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
      turnActive:turn.active,turnU:turn.dur?clamp(turn.t/turn.dur,0,1):0,
      reactName:reactName,
      version:'v27',binFormat:binFormat,gaitMode:gaitMode,
      fineContact:FineContact.stats(),
      tailSubsteps:tailSubstepsLast,
      treeAnchor:state==='tree'?{phase:tree.phase,trunkH:tree.trunkH,trunkAngle:tree.trunkAngle,branchIdx:tree.branchIdx,branchU:tree.branchU}:null,
      meadowAnchor:state==='meadow'?{phase:meadow.phase,anchored:meadow.anchored,lx:meadow.lx,ly:meadow.ly,lz:meadow.lz,localYaw:meadow.localYaw}:null,
      tailMood:tailMood,tailMotif:tailMotif,
      lastSound:lastSound,
      perchLabel:curPerch?curPerch.label:null,
      perchCount:perches.length,
      px:px,py:py,scale:scale,headingDir:headingDir,
      yaw:pose.yaw,pitch:pose.pitch,rootY:pose.rootY,
      lie:pose.lie,sit:pose.sit,rear:pose.rear,jaw:pose.jaw,
      spineArch:pose.spineArch,spineCurve:pose.spineCurve,
      depthZ:depthZ,meadowPhase:state==='meadow'?meadow.phase:null,meadowAnchored:state==='meadow'&&meadow.anchored,treePhase:state==='tree'?tree.phase:null,
      clipCount:CLIP_LIB?Object.keys(CLIP_LIB).length:0,activeClip:clipPlayer.active?clipPlayer.name:null,
      nb:NB,count:COUNT,total:TOTAL,page:document.body.dataset.page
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
    if(name==='turn_around'){
      startTurnAround(-headingDir,'perch');
      return 'turn_around';
    }
    if(REACTIONS.indexOf(name)!==-1){
      return triggerRandomReaction(px+headingDir*90,name);
    }
    if(PERCH_ACTIONS.indexOf(name)!==-1){
      pickPerchAction(name);return action;
    }
    return triggerRandomReaction();
  },
  playBirdInteract:function(){
    introStep=6;
    if(state!=='perch'){enter('perch');action='sit';stateT=0;actionDur=8;}
    return !!(window.__startBirdInteract&&window.__startBirdInteract());
  },
  triggerTurnAround:function(dir){
    introStep=6;
    startTurnAround(dir!==undefined?dir:-headingDir,'perch',true);
    return true;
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
  clips:function(){return CLIP_LIB?Object.keys(CLIP_LIB):[]},
  playClip:function(name,fade){
    introStep=6;
    clipPlayer.queue=[];
    clipPlayer.onDone=null;
    if(!startClip(name,fade))return false;
    enter('clip');
    return true;
  },
  queueClips:function(names){
    if(!names||!names.length||!CLIP_LIB)return false;
    introStep=6;
    clipPlayer.queue=names.slice(1);
    clipPlayer.onDone=null;
    if(!startClip(names[0],0.16))return false;
    enter('clip');
    return true;
  },
  roamMeadow:function(){startMeadowRoam();return true;},
  climbTree:function(branchIdx){return startTreeClimb(branchIdx);},
  bones:function(){return Array.from(wp)},rest:function(){return Array.from(rest)},feet:function(){return feet.map(function(f){return {x:f.x,y:f.y,lift:f.lift,slope:f.slope||0}})},stepGait:function(dt,speed){gait(dt,true,speed||1);applyPose();},
  _set:function(o){
    if(o.manual!==undefined)manualPose=!!o.manual;
    if(o.px!==undefined)px=o.px;
    if(o.py!==undefined){py=o.py;ground=o.py;}
    if(o.scale!==undefined)scale=o.scale;
    if(o.headingDir!==undefined){headingDir=o.headingDir>=0?1:-1;pose.yaw=headingYaw(headingDir);}
    if(o.yaw!==undefined)pose.yaw=o.yaw;
    if(o.pitch!==undefined)pose.pitch=o.pitch;
    if(o.rootY!==undefined)pose.rootY=o.rootY;
    if(o.lie!==undefined){pose.lie=o.lie;if(o.lie>0.5){if(o.rootY===undefined)pose.rootY=0.48;setFeetLie(1);}}
    if(o.sit!==undefined){pose.sit=o.sit;if(o.sit>0.5){if(o.rootY===undefined)pose.rootY=0.50;setFeetSit();}}
    if(o.rear!==undefined)pose.rear=o.rear;
    if(o.spineArch!==undefined)pose.spineArch=o.spineArch;
    if(o.spineCurve!==undefined)pose.spineCurve=o.spineCurve;
    if(o.jaw!==undefined)pose.jaw=o.jaw;
    if(o.ear!==undefined)pose.ear=o.ear;
    if(o.headYaw!==undefined)pose.headYaw=o.headYaw;
    if(o.headPitch!==undefined)pose.headPitch=o.headPitch;
    if(o.tailMood!==undefined)setTailMood(o.tailMood);
    if(o.state!==undefined){state=o.state;stateT=o.stateT||0;}
  }
};
window.__panther=api;
window.Panther=api;
})();
