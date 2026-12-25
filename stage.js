/* DART Meadow Studio: the live stage.
   One WebGL2 canvas stays up while pages change. Each scene is a 45,000-point sculpture (forms/*.bin,
   made by tools/forms.py from the studio's own models); points fly from one form to the next. */
(function(){
'use strict';
var N=45000,STRIDE=12;
var hex=function(h){return [1,3,5].map(function(i){return parseInt(h.substr(i,2),16)/255})};
/* d = desktop placement, m = phone placement: x,y in half-screens, s = size, yaw/pitch/roll in radians.
   lo = shaded side, hi = lit side, tip = accents. dof = how fast points blur away from the focal plane. */
var SCENES={
  bird:  {form:'bird',  mode:1,lo:'#3A22E0',hi:'#FF4D9A',tip:'#FFC27A',dof:.5, d:{x:.38,y:.05,s:1.02,yaw:-.62,pitch:.16,roll:-.2},m:{x:.06,y:.30,s:.64,yaw:-.62,pitch:.16,roll:-.2}},
  board: {form:'board', mode:2,lo:'#4A25D8',hi:'#FF6B3A',tip:'#FFE3C2',dof:.45,d:{x:.54,y:.12,s:1.12,yaw:-.5,pitch:.92,roll:-.42},m:{x:.04,y:.34,s:.66,yaw:-.5,pitch:.92,roll:-.35}},
  board2:{form:'board', mode:2,lo:'#1F3BE0',hi:'#5AB8FF',tip:'#FFFFFF',dof:.6, d:{x:.52,y:.04,s:1.25,yaw:-.35,pitch:1.05,roll:.42},m:{x:.05,y:.36,s:.62,yaw:-.35,pitch:1.05,roll:.95}},
  tree:  {form:'tree',  mode:3,lo:'#3350FF',hi:'#7FF0C6',tip:'#F4FFD6',dof:.3, d:{x:.45,y:-.02,s:.98,yaw:.3,pitch:.04,roll:0},m:{x:0,y:.38,s:.56,yaw:.3,pitch:.04,roll:0}},
  person:{form:'person',mode:4,lo:'#2B35C9',hi:'#DCE4FF',tip:'#FF8A5C',dof:.5, d:{x:.46,y:-.04,s:1.1,yaw:-.18,pitch:0,roll:0},m:{x:0,y:.40,s:.6,yaw:-.12,pitch:0,roll:0}},
  meadow:{form:'meadow',mode:5,lo:'#4334F0',hi:'#C08BFF',tip:'#FFC98A',dof:.12,d:{x:0,y:-.30,s:1.65,yaw:.12,pitch:.2,roll:0},m:{x:0,y:-.42,s:1.15,yaw:.12,pitch:.26,roll:0}},
  lost:  {form:'bird',  mode:0,lo:'#3A22E0',hi:'#FF4D9A',tip:'#FFC27A',dof:.5, d:{x:0,y:0,s:1,yaw:0,pitch:0,roll:0},m:{x:0,y:0,s:1,yaw:0,pitch:0,roll:0}}
};
var MENU={d:{x:.46,y:0,k:.86},m:{x:.3,y:.02,k:1}};

var VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP;layout(location=1) in vec2 aV;layout(location=2) in vec3 aN;
layout(location=3) in vec3 bP;layout(location=4) in vec2 bV;layout(location=5) in vec3 bN;
uniform float uT,uMix,uAsp,uPx,uScroll,uPtrF,uDofA,uDofB,uGain;
uniform int uMA,uMB;
uniform mat3 uRA,uRB;uniform vec3 uOA,uOB;uniform vec2 uPtr;
uniform vec3 uLoA,uHiA,uTipA,uLoB,uHiB,uTipB;
out vec3 vC;out float vA;
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
vec3 act(int m,vec3 p,vec2 v,float id){
  float t=uT;
  if(m==0){float a=h(id)*6.283,z=h(id+.37)*2.-1.,r=1.2+3.6*pow(h(id+.71),.6);a+=t*.03/r;float q=sqrt(1.-z*z);return vec3(cos(a)*q*1.7,z,sin(a)*q)*r;}
  if(m==1){
    float k=v.y;
    if(k>0.){float sd=sign(p.x),w=abs(p.x)-.22,a=sin(t*5.2-k*.9)*.5-.12;p.x=sd*(.22+w*cos(a));p.y+=w*sin(a)*1.25;p.z-=w*cos(t*5.2-k*.9)*.12;}
    float tl=clamp(-p.y-.1,0.,2.2);p.x+=sin(t*1.5+p.y*1.9)*.07*tl;p.z+=cos(t*1.2+p.y*1.5)*.06*tl;
    p.y+=sin(t*1.3)*.05;
  }else if(m==2){p.y+=sin(t*.9+p.z*.5)*.03;}
  else if(m==3){float g=sin(t*.7+p.x*.9)+.5*sin(t*1.7+p.z*2.);p.x+=v.y*g*.05;p.y+=v.y*sin(t*2.6+id)*.006;p.z+=v.y*cos(t*.6+p.y)*.03;}
  else if(m==4){p.z+=sin(t*.8+p.y*1.4)*.015;}
  else if(m==5){float g=sin(p.x*1.1+p.z*.6-t*1.1)+.55*sin(p.x*2.7-p.z*1.9-t*1.9);p.x+=v.y*(.16+g*.15);p.y-=v.y*v.y*abs(g)*.05;}
  return p;
}
vec3 tint(int m,vec3 n,vec2 v,vec3 lo,vec3 hi,vec3 tip,out float a){
  float d=clamp(dot(n,normalize(vec3(-.45,.62,.64))),0.,1.),rim=pow(1.-abs(n.z),2.);
  vec3 c=mix(lo,hi,smoothstep(.05,.85,d));a=.75;
  if(m==1){c=mix(c,tip,smoothstep(.55,1.,d)*.75+v.y*v.y*.35);c+=hi*rim*.35;a=n.z>-.05?1.:.2;}
  else if(m==2){c=mix(c,tip,smoothstep(.6,1.,v.x));a=v.x>.6?1.:.6;}
  else if(m==3){c=mix(lo*(.8+d),mix(hi,tip,pow(v.x,6.)),step(.5,v.x));a=v.x>.5?.7:.8;}
  else if(m==4){c=mix(lo,hi,smoothstep(.12,.75,v.x))*(.35+v.x*1.1)+tip*rim*.5;a=.25+v.x*.75;}
  else if(m==5){c=mix(lo,hi,v.x*1.3);c=mix(c,tip,smoothstep(.85,1.,v.x));a=.55+v.x*.45;}
  return c;
}
void main(){
  float id=float(gl_VertexID),r=h(id*.731+.1);
  float m=smoothstep(0.,1.,clamp(uMix*1.7-r*.7,0.,1.));
  vec3 A=uRA*act(uMA,aP*3.,aV,r*97.)*uOA.z+vec3(uOA.x*uAsp*2.,uOA.y*2.,0.);
  vec3 B=uRB*act(uMB,bP*3.,bV,r*97.)*uOB.z+vec3(uOB.x*uAsp*2.,uOB.y*2.,0.);
  vec3 p=mix(A,B,m);float e=m*(1.-m)*4.;
  p+=vec3(sin(p.y*1.7+r*5.),cos(p.x*1.5+r*4.),sin(p.x*1.3+p.y+r*6.))*e*(.25+.5*r);
  float aa,ab;vec3 ca=tint(uMA,normalize(uRA*aN+1e-5),aV,uLoA,uHiA,uTipA,aa),cb=tint(uMB,normalize(uRB*bN+1e-5),bV,uLoB,uHiB,uTipB,ab);
  vec2 q=p.xy-uPtr;float f=exp(-dot(q,q)*5.)*uPtrF;p.xy+=q*f*1.1;p.z+=f*.5*(r-.3);
  float w=6.-p.z;
  gl_Position=vec4(p.x*3./uAsp,p.y*3.+uScroll*2.*w,0.,w);
  if(w<.4)gl_Position=vec4(9.,9.,9.,1.);
  float blur=1.+abs(p.z-.15)*mix(uDofA,uDofB,m)*2.2;
  gl_PointSize=min(uPx*(.75+.5*r)*blur*6./w,uPx*9.);
  vC=mix(ca,cb,m)*1.15*(1.+e*.4+f*.8);
  vA=mix(aa,ab,m)*uGain/pow(blur,1.55);
}`;
var FS=`#version 300 es
precision mediump float;in vec3 vC;in float vA;out vec4 o;
void main(){vec2 d=gl_PointCoord-.5;float a=vA*smoothstep(.5,.3,length(d));o=vec4(vC*a,a*.62);}`;

var cv,gl,prog,U={},bufs={},vao,W=1,H=1,dpr=1,count=N,mobile=false,still=false,ok=false;
var A=null,B=null,mix=1,queue=null,menu=false,time=0,last=0,scroll=0,run=0,frame=0,slow=0,drawn=false;
var ptr={x:0,y:0,tx:0,ty:0,f:0,tf:0,nx:0,ny:0},drag={on:false,x:0,y:0,yaw:0,pitch:0,vy:0};

function clone(p){return {x:p.x,y:p.y,s:p.s,yaw:p.yaw,pitch:p.pitch,roll:p.roll}}
function target(sc){
  var p=clone(mobile?sc.m:sc.d);
  if(menu){var q=mobile?MENU.m:MENU.d;if(sc.mode!==5){p.x=q.x;p.y=q.y;p.s*=q.k}}
  return p;
}
function load(name){
  if(bufs[name])return bufs[name];
  return bufs[name]=fetch('/forms/'+name+'.bin').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer()}).then(function(b){
    var g=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,g);gl.bufferData(gl.ARRAY_BUFFER,b,gl.STATIC_DRAW);return g;
  }).catch(function(e){delete bufs[name];throw e});
}
function bind(g,at){
  gl.bindBuffer(gl.ARRAY_BUFFER,g);
  gl.vertexAttribPointer(at,3,gl.SHORT,true,STRIDE,0);gl.vertexAttribPointer(at+1,2,gl.UNSIGNED_BYTE,true,STRIDE,6);gl.vertexAttribPointer(at+2,3,gl.BYTE,true,STRIDE,8);
  for(var i=0;i<3;i++)gl.enableVertexAttribArray(at+i);
}
function attach(){gl.bindVertexArray(vao);bind(A.buf,0);bind(B.buf,3)}
var want=null;
function go(name){
  var sc=SCENES[name];if(!ok||!sc||want===name)return;want=name;
  load(sc.form).then(function(g){
    if(want!==name)return;
    var item={sc:sc,buf:g,pl:null};
    if(mix<1&&B){queue=item;return}
    begin(item);
  },function(){want=null});
}
function begin(item){
  if(!B){A={sc:SCENES.lost,buf:item.buf,pl:clone(SCENES.lost.d)}}else A=B;
  B=item;B.pl=target(B.sc);mix=still?1:0;drag.yaw*=.3;drag.pitch=0;attach();kick();
}
function rot(p){
  var y=p.yaw+drag.yaw+(still?0:Math.sin(time*.31)*.1)+ptr.nx*.12,x=p.pitch+drag.pitch-ptr.ny*.06,z=p.roll;
  var cy=Math.cos(y),sy=Math.sin(y),cx=Math.cos(x),sx=Math.sin(x),cz=Math.cos(z),sz=Math.sin(z);
  /* Rz * Rx * Ry, column major */
  return [cz*cy-sz*sx*sy, sz*cy+cz*sx*sy, -cx*sy,  -sz*cx, cz*cx, sx,  cz*sy+sz*sx*cy, sz*sy-cz*sx*cy, cx*cy];
}
function size(){
  mobile=innerWidth<=820;var c=matchMedia('(pointer:coarse)').matches;
  dpr=Math.min(devicePixelRatio||1,c?1.6:2)*(slow>1?.7:1);
  W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  gl.viewport(0,0,cv.width,cv.height);kick();
}
function fade(){return menu?1:Math.max(0,1-scroll*1.25)}
function draw(now){
  run=0;if(!B||document.hidden)return;
  var dt=Math.min(.05,(now-last)/1000||.016),raw=now-last;last=now;
  if(!still)time+=dt;
  var f=fade();
  if(f<=0){gl.clear(gl.COLOR_BUFFER_BIT);return}
  if(mix<1){mix=Math.min(1,mix+dt/(queue?.55:1.35));if(mix===1&&queue){var q=queue;queue=null;begin(q)}}
  var tg=target(B.sc),k=still?1:1-Math.exp(-dt*4.5);for(var i in tg)B.pl[i]+=(tg[i]-B.pl[i])*k;
  if(!drag.on){drag.yaw+=drag.vy;drag.vy*=.95;if(Math.abs(drag.vy)<1e-4)drag.yaw*=1-dt*.25;drag.pitch*=1-dt*1.5}
  ptr.x+=(ptr.tx-ptr.x)*.14;ptr.y+=(ptr.ty-ptr.y)*.14;ptr.f+=(ptr.tf-ptr.f)*.07;
  gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(prog);gl.bindVertexArray(vao);
  var asp=W/H;
  gl.uniform1f(U.uT,time);gl.uniform1f(U.uMix,mix);gl.uniform1f(U.uAsp,asp);gl.uniform1f(U.uPx,dpr*Math.max(1.5,H/500)*Math.sqrt(N/count));
  gl.uniform1f(U.uScroll,menu?0:scroll*.6);gl.uniform1f(U.uPtrF,still?0:ptr.f);gl.uniform2f(U.uPtr,ptr.x*asp*2,ptr.y*2);gl.uniform1f(U.uGain,f*(menu&&mobile?.5:1));
  [['A',A],['B',B]].forEach(function(z){var s=z[1].sc,p=z[1].pl;
    gl.uniform1i(U['uM'+z[0]],s.mode);gl.uniform1f(U['uDof'+z[0]],s.dof);gl.uniformMatrix3fv(U['uR'+z[0]],false,rot(p));gl.uniform3f(U['uO'+z[0]],p.x,p.y,p.s);
    gl.uniform3fv(U['uLo'+z[0]],s._lo||(s._lo=hex(s.lo)));gl.uniform3fv(U['uHi'+z[0]],s._hi||(s._hi=hex(s.hi)));gl.uniform3fv(U['uTip'+z[0]],s._tip||(s._tip=hex(s.tip)))});
  gl.drawArrays(gl.POINTS,0,count);
  if(!drawn){drawn=true;document.documentElement.classList.add('stage-on')}
  /* keep it smooth: drop points, then resolution, if frames run long */
  if(mix===1&&raw<250){frame+=raw;if(++slowN>=50){var avg=frame/slowN;frame=slowN=0;if(avg>24&&slow<4){slow++;count=Math.max(14000,count*.72|0);if(slow===2)size()}}}
  if(!still||mix<1)kick();
}
var slowN=0;
function kick(){if(!run&&ok)run=requestAnimationFrame(draw)}

function start(el){
  cv=el;still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'});
  if(!gl)return false;
  var sh=function(t,s){var o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));gl.attachShader(prog,o)};
  function build(){
    prog=gl.createProgram();sh(gl.VERTEX_SHADER,VS);sh(gl.FRAGMENT_SHADER,FS);gl.linkProgram(prog);
    var n=gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);U={};for(var i=0;i<n;i++){var a=gl.getActiveUniform(prog,i).name;U[a]=gl.getUniformLocation(prog,a)}
    vao=gl.createVertexArray();gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  }
  try{build()}catch(e){console.warn('stage',e);return false}
  ok=true;if(matchMedia('(pointer:coarse)').matches)count=30000;size();
  addEventListener('resize',size);
  addEventListener('scroll',function(){scroll=scrollY/innerHeight;kick()},{passive:true});
  document.addEventListener('visibilitychange',function(){last=performance.now();kick()});
  cv.addEventListener('webglcontextlost',function(e){e.preventDefault();ok=false});
  cv.addEventListener('webglcontextrestored',function(){bufs={};ok=true;build();var w=want;want=null;A=B=queue=null;mix=1;go(w)});
  addEventListener('pointermove',function(e){
    ptr.nx=e.clientX/innerWidth*2-1;ptr.ny=1-e.clientY/innerHeight*2;ptr.tx=ptr.nx;ptr.ty=ptr.ny;
    ptr.tf=(e.pointerType==='mouse'||drag.on)?1:0;
    if(drag.on){var dx=e.clientX-drag.x;drag.vy=dx*.0045;drag.yaw+=drag.vy;drag.pitch=Math.max(-.7,Math.min(.7,drag.pitch+(e.clientY-drag.y)*.003));drag.x=e.clientX;drag.y=e.clientY}
  },{passive:true});
  addEventListener('pointerdown',function(e){if(e.button||e.target.closest('a,button,input,p,h1,h2,h3,dl,ul,figure'))return;drag.on=true;drag.x=e.clientX;drag.y=e.clientY;document.documentElement.classList.toggle('dragging',e.pointerType==='mouse')});
  var up=function(e){drag.on=false;document.documentElement.classList.remove('dragging');if(e.pointerType!=='mouse')ptr.tf=0};
  addEventListener('pointerup',up);addEventListener('pointercancel',up);document.addEventListener('pointerleave',function(){ptr.tf=0});
  return true;
}
window.Stage={start:start,go:go,menu:function(on){menu=on;scroll=scrollY/innerHeight;last=performance.now();kick()},preload:function(n){if(ok&&SCENES[n])load(SCENES[n].form).catch(function(){})},
  /* used by tools/check.py */ _set:function(o){if('mix' in o)mix=o.mix;if('time' in o)time=o.time;kick()},_info:function(){return {want:want,mix:mix,count:count,slow:slow}}};
})();
