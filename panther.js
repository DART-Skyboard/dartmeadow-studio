/* DART Meadow Studio: the Blue Panther (v2 — 120k volumetric particle cloud).
   Fetches the pre-sculpted 3D volumetric particle cloud (forms/panther.bin) derived from the
   Blue Panther emblem and skins it on the GPU to a 34-bone hierarchical quadruped rig:
   pelvis, spine, neck, head, jaw, twin ears, 4 IK legs with paws/toes, and a 7-joint S-curve tail.
   The hummingbird stage is untouched. */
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
  /* Preserve deep dark navy ribcage grooves & shadows while letting electric cyan ridges gleam */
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
}
addEventListener('resize',resize);resize();

gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);

/* Fetch binary cloud */
var binUrl='/forms/panther.bin?v=10';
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

/* ---------------- pose / IK ---------------- */
var pose={
  rootY:0.78,pitch:0,lie:0,sit:0,
  headYaw:0,headPitch:0,jaw:0,ear:0,
  tailAmp:0.10,tailSpd:1.6,tailCurl:0,whip:0,
  yaw:0.24
};
var feet=[
  {x:1.03,y:0.04,lift:0},
  {x:0.21,y:0.05,lift:0},
  {x:-1.19,y:0.06,lift:0},
  {x:-0.71,y:0.05,lift:0}
];

function fabrik(pts,target,front){
  var n=pts.length-1;
  var lens=[];
  for(var i=0;i<n;i++)lens.push(Math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]));
  var root=[pts[0][0],pts[0][1]];
  /* Gentle anatomical bend hint so elbows bend back and knees bend forward */
  if(n>=2){
    if(front){pts[1][0]-=0.025;}
    else{pts[1][0]+=0.03;if(n>=3)pts[2][0]-=0.03;}
  }
  for(var it=0;it<7;it++){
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
  for(var L=0;L<4;L++){
    var leg=LEGS[L];
    var ids=leg.ids;
    var pts=ids.map(function(id){return [wp[id*3],wp[id*3+1]]});
    var tgt=[feet[L].x,feet[L].y+feet[L].lift];
    fabrik(pts,tgt,leg.front);
    var maxY=pose.lie>0.3?(wp[B.pelvis*3+1]+0.08):2.0;
    for(var c=1;c<pts.length-1;c++){
      if(pts[c][1]<0.045)pts[c][1]=0.045;
      if(pts[c][1]>maxY)pts[c][1]=maxY;
    }
    if(pts[pts.length-1][1]<0.025)pts[pts.length-1][1]=0.025;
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
  var lie=pose.lie,sit=pose.sit;
  qsetEuler(B.pelvis,0,pose.pitch-lie*0.05-sit*0.28);
  qsetEuler(B.lumbar,0,lie*0.03+sit*0.10+Math.sin(time*1.5)*0.010);
  qsetEuler(B.rib,0,lie*0.03);
  qsetEuler(B.chest,0,lie*0.07-sit*0.06);
  qsetEuler(B.neck,0,pose.headPitch*0.30+lie*0.10);
  qsetEuler(B.head,pose.headYaw,pose.headPitch);
  qsetEuler(B.jaw,0,-pose.jaw*0.48);
  qsetEuler(B.earN,0,-pose.ear*0.45+Math.sin(time*2.3)*0.03);
  qsetEuler(B.earF,0,-pose.ear*0.45+Math.sin(time*2.1+1)*0.03);
  for(var t=0;t<7;t++){
    var ph=time*pose.tailSpd-t*0.65;
    var amp=pose.tailAmp*(0.35+t*0.10);
    var flick=t>4?Math.sin(time*3.2+t)*0.06:0;
    var whip=pose.whip*Math.sin(time*14-t*0.85)*(0.12+t*0.07);
    var a=Math.sin(ph)*amp+flick+whip+pose.tailCurl*(t<3?-0.08:0.10);
    qsetEuler(B.tail0+t,Math.sin(ph*0.5)*0.06,a);
  }
  var rootX=rest[B.pelvis*3];
  var rootY=pose.rootY+Math.sin(time*1.5)*0.006*(1-lie);
  fk(rootX,rootY,0);
  solveLegs();
  fk(rootX,rootY,0);
  buildSkin();
}

/* ---------------- gait & postures ---------------- */
var walkPhase=0;
function gait(dt,moving){
  if(moving){
    walkPhase=(walkPhase+dt*0.92)%1;
    pose.rootY=0.77+Math.sin(walkPhase*Math.PI*4)*0.018;
    pose.pitch=Math.sin(walkPhase*Math.PI*2)*0.022;
    for(var L=0;L<4;L++){
      var leg=LEGS[L];
      var ph=(walkPhase+leg.phase)%1;
      if(ph<0.42){
        /* Swing phase */
        var s=ph/0.42;
        var e=s*s*(3-2*s);
        feet[L].x=leg.cx-leg.stride+e*leg.stride*2;
        feet[L].y=0.04;
        feet[L].lift=Math.sin(s*Math.PI)*leg.liftH;
      }else{
        /* Stance phase */
        var st=(ph-0.42)/0.58;
        feet[L].x=leg.cx+leg.stride-st*leg.stride*2;
        feet[L].y=0.04;
        feet[L].lift=0;
      }
    }
  }else{
    setFeetStand();
  }
}

function setFeetStand(){
  var targets=[
    [0.88,0.04],[0.26,0.05],[-1.05,0.05],[-0.68,0.05]
  ];
  for(var L=0;L<4;L++){
    feet[L].x+=(targets[L][0]-feet[L].x)*0.15;
    feet[L].y+=(targets[L][1]-feet[L].y)*0.15;
    feet[L].lift*=0.82;
  }
}

function setFeetLie(k){
  /* Graceful outstretched-paw big-cat lounge resting flat on the title! */
  var targets=[
    [1.22,0.030],  /* Front-Near outstretched gracefully forward */
    [0.44,0.032],  /* Front-Far tucked cleanly under chest */
    [-1.08,0.035], /* Rear-Near swept smoothly back along haunch */
    [-0.68,0.035]  /* Rear-Far tucked underneath */
  ];
  for(var L=0;L<4;L++){
    feet[L].x+=(targets[L][0]-feet[L].x)*(0.12+0.12*k);
    feet[L].y+=(targets[L][1]-feet[L].y)*0.18;
    feet[L].lift*=0.75;
  }
}

function setFeetSit(){
  var targets=[
    [0.74,0.04],[0.46,0.04],[-0.72,0.04],[-0.56,0.04]
  ];
  for(var L=0;L<4;L++){
    feet[L].x+=(targets[L][0]-feet[L].x)*0.14;
    feet[L].y+=(targets[L][1]-feet[L].y)*0.14;
    feet[L].lift*=0.8;
  }
}

/* ---------------- behavior ---------------- */
var state='intro';
var stateT=0;
var face=1;
var px=-260,py=0;
var ground=0;
var scale=170;
var targetX=0,targetGround=0;
var action='walk';
var reactKind=1;
var clickX=0;
var perch=null;
var introStep=0;
var pageKey=document.body.dataset.page||'';
var alpha=1;

function enter(s){state=s;stateT=0}

function titleRect(){
  var h=document.querySelector('.home h1')||document.querySelector('main h1');
  if(!h)return null;
  var spans=h.querySelectorAll('span');
  if(spans.length){
    var top=Infinity,left=Infinity,right=-Infinity,bottom=-Infinity;
    spans.forEach(function(s){var r=s.getBoundingClientRect();if(r.width<2)return;top=Math.min(top,r.top);left=Math.min(left,r.left);right=Math.max(right,r.right);bottom=Math.max(bottom,r.bottom)});
    if(top<Infinity)return {top:top,left:left,right:right,bottom:bottom,width:right-left,height:bottom-top};
  }
  var r=h.getBoundingClientRect();
  return {top:r.top,left:r.left,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
}

function visible(el){
  var r=el.getBoundingClientRect();
  if(r.width<24||r.height<16)return false;
  if(r.bottom<40||r.top>innerHeight-20)return false;
  if(r.right<10||r.left>innerWidth-10)return false;
  var st=getComputedStyle(el);
  if(st.visibility==='hidden'||st.display==='none'||+st.opacity===0)return false;
  return true;
}

function targets(){
  var menu=document.getElementById('menu');
  var list=[];
  var sel=menu&&menu.open?'#menu .menu-nav a, #menu .menu-out a':'main h1, main h2, main h3, main img, main .btn, main figure, .menu-btn';
  document.querySelectorAll(sel).forEach(function(el){if(visible(el))list.push(el)});
  return list;
}

function placeScale(){
  var tr=titleRect();
  var base=mobile?96:172;
  if(tr&&document.body.dataset.page==='home'){
    base=Math.max(mobile?74:125,Math.min(base,tr.width/(mobile?3.4:3.9)));
  }else{
    base=mobile?86:146;
  }
  scale+=(base-scale)*0.08;
}

function chooseTarget(){
  var list=targets();
  if(!list.length){
    targetX=innerWidth*0.5;targetGround=innerHeight*0.55;perch=null;return;
  }
  var el=list[(Math.random()*list.length)|0];
  if(perch&&list.length>1){var guard=0;while(el===perch&&guard++<6)el=list[(Math.random()*list.length)|0]}
  perch=el;
  var r=el.getBoundingClientRect();
  var onTop=r.top>scale*1.12;
  targetGround=onTop?r.top+4:Math.min(innerHeight-8,r.bottom+scale*0.10);
  targetX=Math.max(scale*1.15,Math.min(innerWidth-scale*1.15,r.left+r.width*(0.25+Math.random()*0.5)));
}

function updateBehavior(dt){
  if(manualPose)return;
  placeScale();
  stateT+=dt;
  pose.whip*=Math.max(0,1-dt*3.5);
  pose.tailAmp+=(0.10-pose.tailAmp)*Math.min(1,dt*2);
  pose.tailSpd+=(1.6-pose.tailSpd)*Math.min(1,dt*2);
  pose.ear+=(0-pose.ear)*Math.min(1,dt*3);
  pose.tailCurl+=(0-pose.tailCurl)*Math.min(1,dt*2);

  if(state==='react'){
    var k=stateT;
    pose.lie+=(0-pose.lie)*Math.min(1,dt*4);
    pose.sit+=(0-pose.sit)*Math.min(1,dt*4);
    pose.rootY+=(0.77-pose.rootY)*Math.min(1,dt*5);
    setFeetStand();
    var toward=clickX<px?-1:1;
    pose.headYaw+=(toward*0.42-pose.headYaw)*Math.min(1,dt*8);
    if(reactKind===0){
      pose.headYaw+=Math.sin(k*26)*0.32;
      pose.headPitch=Math.sin(k*20)*0.10;
      pose.jaw=0.22;
      pose.ear=0.45;
    }else{
      pose.jaw=Math.min(1,k*4.5)*(0.82+0.18*Math.sin(k*16));
      pose.ear=1.0;
      pose.headPitch=-0.10;
      pose.whip=1.0;
      pose.tailAmp=0.28;pose.tailSpd=5.5;
    }
    if(k>1.7){pose.jaw=0;pose.headPitch=0;enter(introStep<7?'intro':'explore');}
    return;
  }

  if(state==='intro'){
    var tr=titleRect();
    if(!tr){tr={top:innerHeight*0.45,left:innerWidth*0.08,right:innerWidth*0.6,width:innerWidth*0.5}}
    var top=tr.top+3;
    if(introStep===0){
      face=1;
      px=-scale*1.5;
      ground=top;
      introStep=1;
      targetX=tr.left+scale*1.2;
    }
    if(introStep===1){
      ground+=(top-ground)*Math.min(1,dt*4);
      px+=dt*scale*1.05;
      gait(dt,true);
      pose.lie=0;pose.headPitch=0.02;pose.headYaw=0;
      if(px>=targetX){introStep=2;targetX=tr.left+tr.width*0.38}
    }else if(introStep===2){
      ground+=(top-ground)*Math.min(1,dt*4);
      px+=dt*scale*0.88;
      gait(dt,true);
      if(px>=Math.min(targetX,tr.right-scale*0.85)){introStep=3;stateT=0}
    }else if(introStep===3){
      pose.lie=Math.min(1,stateT/1.15);
      pose.rootY=0.77-pose.lie*0.49;
      setFeetLie(pose.lie);
      pose.tailCurl=pose.lie;
      if(stateT>1.25){introStep=4;stateT=0}
    }else if(introStep===4){
      pose.lie=1;pose.rootY=0.28;
      setFeetLie(1);
      pose.headYaw=Math.sin(stateT*0.85)*0.48;
      pose.headPitch=Math.sin(stateT*1.2)*0.09;
      pose.tailAmp=0.14;
      if(stateT>4.4){introStep=5;stateT=0}
    }else if(introStep===5){
      pose.lie=Math.max(0,1-stateT/0.9);
      pose.rootY=0.28+(1-pose.lie)*0.43;
      if(pose.lie>0.2)setFeetLie(pose.lie);else setFeetStand();
      if(stateT>1.0){introStep=6;stateT=0}
    }else if(introStep===6){
      setFeetStand();
      pose.lie=0;pose.rootY=0.74;
      pose.headPitch=0.42+Math.sin(stateT*6)*0.05;
      pose.headYaw=Math.sin(stateT*1.4)*0.18;
      if(stateT>2.4){introStep=7;pose.headPitch=0;enter('explore');chooseTarget();action='walk'}
    }
    py=ground;
    return;
  }

  /* explore */
  if(perch&&!visible(perch)&&stateT>0.4){chooseTarget();action='walk'}
  if(perch){
    var rr=perch.getBoundingClientRect();
    var onTop=rr.top>scale*1.12;
    targetGround=onTop?rr.top+4:Math.min(innerHeight-8,rr.bottom+scale*0.10);
    if(action!=='walk'){
      targetX=Math.max(scale*1.1,Math.min(innerWidth-scale*1.1,targetX));
    }
  }
  if(action==='walk'){
    var dx=targetX-px;
    if(Math.abs(dx)>6){
      face=dx>0?1:-1;
      var sp=scale*0.95;
      px+=Math.sign(dx)*Math.min(Math.abs(dx),sp*dt);
      ground+=(targetGround-ground)*Math.min(1,dt*2.2);
      gait(dt,true);
      pose.lie+=(0-pose.lie)*Math.min(1,dt*5);
      pose.sit+=(0-pose.sit)*Math.min(1,dt*5);
      pose.headPitch=0.03;pose.headYaw=0;
    }else{
      var pick=Math.random();
      action=pick<0.34?'sit':pick<0.64?'lie':'reach';
      stateT=0;
      setFeetStand();
    }
  }else{
    ground+=(targetGround-ground)*Math.min(1,dt*3);
    if(action==='sit'){
      pose.sit=Math.min(1,pose.sit+dt*1.6);
      pose.lie+=(0-pose.lie)*Math.min(1,dt*3);
      pose.rootY=0.60;
      setFeetSit();
      pose.headYaw=Math.sin(stateT*0.8)*0.38;
    }else if(action==='lie'){
      pose.lie=Math.min(1,pose.lie+dt*1.4);
      pose.rootY=0.77-pose.lie*0.49;
      setFeetLie(pose.lie);
      pose.headYaw=Math.sin(stateT*0.7)*0.42;
    }else{
      pose.sit+=(0-pose.sit)*Math.min(1,dt*3);
      pose.lie+=(0-pose.lie)*Math.min(1,dt*3);
      pose.rootY=0.74;
      setFeetStand();
      feet[0].x=1.08+Math.min(1,stateT)*0.22;
      feet[0].lift=0.18+Math.sin(stateT*3)*0.04;
      pose.headPitch=0.18;
      pose.headYaw=0.14*face;
    }
    if(stateT>3.8){chooseTarget();action='walk';stateT=0;}
  }
  py=ground;
}

/* SPA navigation & menu observer */
var lastPath=location.pathname;
function onPageMaybe(){
  if(location.pathname===lastPath&&document.body.dataset.page===pageKey)return;
  lastPath=location.pathname;pageKey=document.body.dataset.page||'';
  if(state==='intro'&&introStep<7)return;
  chooseTarget();action='walk';
  if(state!=='react')enter('explore');
}
var mo=new MutationObserver(onPageMaybe);
mo.observe(document.body,{attributes:true,attributeFilter:['data-page']});
var main=document.getElementById('main');
if(main)mo.observe(main.parentNode,{childList:true});
addEventListener('popstate',function(){setTimeout(onPageMaybe,250)});

/* click / tap reaction */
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
addEventListener('pointerdown',function(e){
  if(e.button)return;
  var t=e.target;
  if(t&&t.closest&&t.closest('a,button,input,textarea,select,label,summary'))return;
  if(!hitPanther(e.clientX,e.clientY))return;
  clickX=e.clientX;
  reactKind=reactKind?0:1;
  if(Math.random()<0.3)reactKind=reactKind?0:1;
  enter('react');
},{passive:true});

/* ---------------- frame ---------------- */
var last=performance.now(),run=0;
function frame(now){
  run=0;
  if(document.hidden||!ready)return;
  var dt=Math.min(0.05,(now-last)/1000||0.016);last=now;
  if(!REDUCED&&!manualPose)time+=dt;
  updateBehavior(REDUCED?0:dt);
  if(REDUCED&&!manualPose&&state==='intro'&&introStep<4){
    var tr=titleRect();
    if(tr){px=tr.left+tr.width*0.5;ground=tr.top+3;py=ground}
    pose.lie=1;pose.rootY=0.28;setFeetLie(1);introStep=4;
  }
  if(!manualPose){
    var topNeed=scale*1.08;
    if(ground<topNeed)ground=topNeed;
    if(ground>H-4)ground=H-4;
    px=Math.max(-scale*2.2,Math.min(W+scale*1.5,px));
    py=ground;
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
  gl.uniform1f(U.uFlare,state==='react'?Math.max(0,1-stateT/1.7):0);
  gl.uniform1f(U.uAlpha,alpha);
  gl.drawArrays(gl.POINTS,0,COUNT);
  run=requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',function(){last=performance.now();if(!run&&!document.hidden&&ready)run=requestAnimationFrame(frame)});

window.Panther={
  info:function(){return {ready:ready,state:state,introStep:introStep,action:action,px:px,py:py,scale:scale,face:face,count:COUNT,total:TOTAL,lie:pose.lie,jaw:pose.jaw,page:document.body.dataset.page}},
  bones:function(){return Array.from(wp)},
  _set:function(o){
    if(o.manual!==undefined)manualPose=!!o.manual;
    if(o.px!==undefined)px=o.px;
    if(o.py!==undefined){py=o.py;ground=o.py;}
    if(o.scale!==undefined)scale=o.scale;
    if(o.face!==undefined)face=o.face;
    if(o.yaw!==undefined)pose.yaw=o.yaw;
    if(o.rootY!==undefined)pose.rootY=o.rootY;
    if(o.lie!==undefined){pose.lie=o.lie;if(o.lie>0.5)setFeetLie(1);}
    if(o.sit!==undefined)pose.sit=o.sit;
    if(o.jaw!==undefined)pose.jaw=o.jaw;
    if(o.ear!==undefined)pose.ear=o.ear;
    if(o.headYaw!==undefined)pose.headYaw=o.headYaw;
    if(o.headPitch!==undefined)pose.headPitch=o.headPitch;
    if(o.state!==undefined){state=o.state;stateT=o.stateT||0;}
    if(o.restFeet){
      feet[0].x=rest[B.FNp*3];feet[0].y=rest[B.FNp*3+1];feet[0].lift=0;
      feet[1].x=rest[B.FFp*3];feet[1].y=rest[B.FFp*3+1];feet[1].lift=0;
      feet[2].x=rest[B.RNp*3];feet[2].y=rest[B.RNp*3+1];feet[2].lift=0;
      feet[3].x=rest[B.RFp*3];feet[3].y=rest[B.RFp*3+1];feet[3].lift=0;
    }
    if(o.lieFeet){
      feet[0].x=1.22;feet[0].y=0.030;feet[0].lift=0;
      feet[1].x=0.44;feet[1].y=0.032;feet[1].lift=0;
      feet[2].x=-1.08;feet[2].y=0.035;feet[2].lift=0;
      feet[3].x=-0.68;feet[3].y=0.035;feet[3].lift=0;
    }
  }
};
})();
