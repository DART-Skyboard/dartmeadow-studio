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
  bird:  {form:'bird',  mode:1,lo:'#3A22E0',hi:'#FF4D9A',tip:'#FFC27A',dof:.5, d:{x:.40,y:.36,s:1,yaw:-.62,pitch:.14,roll:-.1},m:{x:.08,y:.56,s:.56,yaw:-.62,pitch:.14,roll:-.1}},
  board: {form:'board', mode:2,lo:'#4A25D8',hi:'#FF6B3A',tip:'#FFE3C2',dof:.45,d:{x:.54,y:.12,s:1.12,yaw:-.5,pitch:.92,roll:-.42},m:{x:.04,y:.34,s:.66,yaw:-.5,pitch:.92,roll:-.35}},
  board2:{form:'board', mode:2,lo:'#1F3BE0',hi:'#5AB8FF',tip:'#FFFFFF',dof:.6, d:{x:.52,y:.04,s:1.25,yaw:-.35,pitch:1.05,roll:.42},m:{x:.05,y:.36,s:.62,yaw:-.35,pitch:1.05,roll:.95}},
  tree:  {form:'tree',  mode:3,lo:'#3350FF',hi:'#7FF0C6',tip:'#F4FFD6',dof:.3, d:{x:.45,y:-.02,s:.98,yaw:.3,pitch:.04,roll:0},m:{x:0,y:.38,s:.56,yaw:.3,pitch:.04,roll:0}},
  person:{form:'person',mode:4,lo:'#2B35C9',hi:'#DCE4FF',tip:'#FF8A5C',dof:.5, d:{x:.46,y:-.04,s:1.1,yaw:-.18,pitch:0,roll:0},m:{x:0,y:.40,s:.6,yaw:-.12,pitch:0,roll:0}},
  meadow:{form:'meadow',mode:5,lo:'#4334F0',hi:'#C08BFF',tip:'#FFC98A',dof:.12,d:{x:0,y:-.30,s:1.65,yaw:.12,pitch:.2,roll:0},m:{x:0,y:-.42,s:1.15,yaw:.12,pitch:.26,roll:0}},
  lost:  {form:'bird',  mode:0,lo:'#3A22E0',hi:'#FF4D9A',tip:'#FFC27A',dof:.5, d:{x:0,y:0,s:1,yaw:0,pitch:0,roll:0},m:{x:0,y:0,s:1,yaw:0,pitch:0,roll:0}}
};
var MENU={d:{x:.46,y:0,k:.86},m:{x:.3,y:.02,k:1},bird:.33};

var VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP;layout(location=1) in vec2 aV;layout(location=2) in vec3 aN;
layout(location=3) in vec3 bP;layout(location=4) in vec2 bV;layout(location=5) in vec3 bN;
uniform float uT,uMix,uAsp,uPx,uScroll,uPtrF,uDofA,uDofB,uGain;
uniform int uMA,uMB;
uniform float uBeat,uBlur,uFan;uniform vec4 uSway; /* hummingbird: wing phase, shutter length, tail spread, body+tail swing */
uniform mat3 uRA,uRB;uniform vec3 uOA,uOB;uniform vec2 uPtr;
uniform vec3 uLoA,uHiA,uTipA,uLoB,uHiB,uTipB;
uniform vec4 uCat,uCatWake;
uniform vec4 uCatBody[5];
uniform vec4 uCatTrail[8];
out vec3 vC;out float vA;
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
/*@bird-act*/
const vec3 HEAD=vec3(0.,1.3,.15);
/* Hovering flight: wings sweep forward and back in a flat figure eight and turn over at each end. Real ones beat far
   faster than a screen can show, so every point is caught at its own moment within the shutter and the wing smears. */
vec3 bird(vec3 p,vec2 v,float id,inout vec3 n,out float fast){
  fast=0.;
  if(v.y>0.){
    float sd=p.x<0.?-1.:1.,ph=uBeat-h(id+.53)*uBlur-v.y*.4,s=abs(p.x)-.2,y=p.y-1.1,c=p.z+.05;n.x*=sd;
    float al=1.571-.9*cos(ph),ca=cos(al),sa=sin(al),t=y*ca+c*sa;c=c*ca-y*sa;y=t;t=n.y*ca+n.z*sa;n.z=n.z*ca-n.y*sa;n.y=t;
    float th=.16+.15*sin(2.*ph)+v.y*.12,ct=cos(th),st=sin(th);t=s*ct-y*st;y=s*st+y*ct;s=t;t=n.x*ct-n.y*st;n.y=n.x*st+n.y*ct;n.x=t;
    float f=.1+1.02*sin(ph),cf=cos(f),sf=sin(f);t=s*cf-c*sf;c=s*sf+c*cf;s=t;t=n.x*cf-n.z*sf;n.z=n.x*sf+n.z*cf;n.x=t;
    p=vec3(sd*(.2+s),1.1+y,c-.05);n.x*=sd;fast=abs(cos(ph))*v.y;
  }else{
    float t=smoothstep(.1,-1.5,p.y);p.x*=1.+uFan*t*1.25;
    float w=max(0.,.2-p.y);p.x+=sin(uT*2.3+p.y*2.2)*.03*w;p.z+=cos(uT*1.9+p.y*1.8)*.035*w+sin(uBeat+p.y*7.)*.006*w;
  }
  float d=max(0.,1.2-p.y),w=max(0.,.2-p.y);
  p.xz+=uSway.xy*d*.5+(uSway.zw-uSway.xy)*w*w*.24;p.y+=dot(uSway.xy,uSway.xy)*d*.12;
  return p-HEAD;
}
/*@end*/
vec3 act(int m,vec3 p,vec2 v,float id,inout vec3 n,out float fast){
  float t=uT;fast=0.;
  if(m==1)return bird(p,v,id,n,fast);
  if(m==0){float a=h(id)*6.283,z=h(id+.37)*2.-1.,r=1.2+3.6*pow(h(id+.71),.6);a+=t*.03/r;float q=sqrt(1.-z*z);return vec3(cos(a)*q*1.7,z,sin(a)*q)*r;}
  if(m==2){p.y+=sin(t*.9+p.z*.5)*.03;}
  else if(m==3){
    float gust=0.65+0.35*sin(t*0.42+p.x*0.5-p.z*0.35);
    float g=(sin(t*.7+p.x*.9)+.5*sin(t*1.7+p.z*2.))*gust;
    float ru=uCat.w*smoothstep(1.55,0.0,length(p.xy-uCat.xy));
    p.x+=v.y*(g*.055+sin(t*11.5+p.y*5.2+id*.3)*ru*0.085);
    p.y+=v.y*(sin(t*2.6+id)*.007+cos(t*9.5+p.x*4.2)*ru*0.050);
    p.z+=v.y*(cos(t*.6+p.y)*.034+sin(t*10.2+id)*ru*0.060);
  }
  else if(m==4){p.z+=sin(t*.8+p.y*1.4)*.015;}
  else if(m==5){
    /* True 16-segment articulated hair-curve grass strand (root h=0 pinned, tip h=1 free) */
    float seg=floor(v.y*16.0+0.5)/16.0;
    float fl=mix(v.y,seg,0.50);
    float bend=fl*fl*(1.50-0.50*fl);
    float gust=0.62+0.38*sin(t*0.48-p.x*0.38+p.z*0.26);
    float g=(sin(p.x*1.1+p.z*.6-t*1.15)+.55*sin(p.x*2.7-p.z*1.9-t*1.95))*gust;
    p.x+=bend*(.15+g*.17);p.z+=bend*sin(p.x*0.9+t*0.8)*0.04*gust;p.y-=bend*abs(g)*.055;
    vec2 pushXZ=vec2(0.0);
    float flatY=0.0;
    /* Direct 3D collision against the panther's 5 live per-paw + body collider spheres */
    for(int ci=0;ci<5;ci++){
      vec4 cb=uCatBody[ci];
      if(cb.w>0.001){
        vec2 d2=p.xz-cb.xy;float dist=length(d2)+1e-4;
        float pen=smoothstep(cb.z,0.0,dist)*cb.w;
        pushXZ+=(d2/dist)*pen*0.62;
        flatY=max(flatY,pen*0.44);
      }
    }
    /* 8-slot rolling parting trail with damped harmonic spring-back oscillation */
    for(int ti=0;ti<8;ti++){
      vec4 ct=uCatTrail[ti];
      if(ct.z>0.001){
        vec2 w2=p.xz-ct.xy;float wd=length(w2)+1e-4;
        float wf=smoothstep(ct.z,0.0,wd);
        if(wf>0.001){
          float age=ct.w;
          float hold=exp(-age*2.6);
          float spring=cos(age*15.0-wd*4.5)*exp(-age*2.1)*smoothstep(0.0,0.22,age);
          pushXZ+=(w2/wd)*wf*(hold*0.46+spring*0.24);
          flatY=max(flatY,wf*hold*0.30);
        }
      }
    }
    /* Strand-to-strand self-collision spacing pressure: parted strands push adjacent neighbors cleanly */
    for(int ci=0;ci<5;ci++){
      vec4 cb=uCatBody[ci];
      if(cb.w>0.001){
        vec2 d2=p.xz-cb.xy;float dist=length(d2)+1e-4;
        float ring=smoothstep(cb.z*0.75,cb.z*1.15,dist)*smoothstep(cb.z*1.95,cb.z*1.15,dist)*cb.w;
        float jitter=0.85+0.30*sin(id*17.3);
        pushXZ+=(d2/dist)*ring*0.34*jitter;
      }
    }
    float pMag=length(pushXZ);
    if(pMag>1.25)pushXZ=pushXZ*(1.25/pMag);
    vec2 dispXZ=pushXZ*bend;
    p.xz+=dispXZ;
    /* Inextensible 16-segment hair-curve arc-length preservation (prevents stretching or collapsing) */
    float arcDrop=(1.0-sqrt(max(0.18,1.0-dot(dispXZ,dispXZ)*0.65)))*0.72*fl;
    p.y-=max(min(0.52,flatY)*bend, arcDrop);
  }
  return p;
}
/*@bird-tint*/
vec3 birdTint(vec3 n,vec2 v,vec3 p,vec3 n0,float fast,float d,float rim,out float a){
  vec3 c;
  /* Justin's color theme: gold head and body, red hips, a tail that runs pink to violet to indigo, electric blue wings */
  if(v.y>0.){
    float l=abs(dot(n,normalize(vec3(-.45,.62,.64))));
    c=mix(vec3(.02,.60,1.),vec3(.01,.33,.86),smoothstep(.15,.95,v.y));
    c=mix(c*(.62+.5*l),vec3(.16,.84,1.),l*l*l*.5*(1.-v.y*.5));
    c=mix(vec3(.82,.72,.62),c,smoothstep(.02,.15,v.y));a=1.-.45*fast;
  }else{
    float y=p.y;
    c=mix(vec3(.30,.10,.95),vec3(.62,.12,.92),smoothstep(-1.95,-1.5,y));
    c=mix(c,vec3(.86,.12,.66),smoothstep(-1.45,-.95,y));
    c=mix(c,vec3(.98,.13,.46),smoothstep(-.95,-.4,y));
    c=mix(c,vec3(.98,.13,.14),smoothstep(-.35,.22,y));
    c=mix(c,vec3(1.,.28,.02),smoothstep(.22,.48,y));
    c=mix(c,vec3(1.,.47,.02),smoothstep(.45,.78,y));
    vec3 hot=mix(c,vec3(1.,.72,.16),smoothstep(.2,.8,y)*.8)+vec3(.12,.09,.06);
    c=mix(c*(.60+.5*d),hot,smoothstep(.6,1.,d)*.6*(.4+.6*v.x));c+=hot*rim*.45;a=n.z>-.05?1.:.2;
    /* the throat flares when it turns to face you */
    float g=smoothstep(.72,.95,y)*smoothstep(1.42,1.2,y)*smoothstep(-.1,.35,n0.z)*smoothstep(.34,.24,abs(p.x))*smoothstep(-.02,.1,p.z),e=pow(clamp(dot(n,normalize(vec3(-.25,.05,1.))),0.,1.),7.);
    c+=vec3(1.,.62,.12)*g*e*v.x*.8;
  }
  return c;
}
/*@end*/
vec3 tint(int m,vec3 n,vec2 v,vec3 lo,vec3 hi,vec3 tip,vec3 p,vec3 n0,float fast,out float a){
  float d=clamp(dot(n,normalize(vec3(-.45,.62,.64))),0.,1.),rim=pow(1.-abs(n.z),2.);
  vec3 c=mix(lo,hi,smoothstep(.05,.85,d));a=.75;
  if(m==1)c=birdTint(n,v,p,n0,fast,d,rim,a);
  else if(m==2){c=mix(c,tip,smoothstep(.6,1.,v.x));a=v.x>.6?1.:.6;}
  else if(m==3){c=mix(lo*(.8+d),mix(hi,tip,pow(v.x,6.)),step(.5,v.x));a=v.x>.5?.7:.8;}
  else if(m==4){c=mix(lo,hi,smoothstep(.12,.75,v.x))*(.35+v.x*1.1)+tip*rim*.5;a=.25+v.x*.75;}
  else if(m==5){c=mix(lo,hi,v.x*1.3);c=mix(c,tip,smoothstep(.85,1.,v.x));a=.55+v.x*.45;}
  return c;
}
void main(){
  float id=float(gl_VertexID),r=h(id*.731+.1);
  float m=smoothstep(0.,1.,clamp(uMix*1.7-r*.7,0.,1.));
  vec3 nA=aN+1e-5,nB=bN+1e-5;float fa,fb;
  vec3 A=uRA*act(uMA,aP*3.,aV,r*97.,nA,fa)*uOA.z+vec3(uOA.x*uAsp*2.,uOA.y*2.,0.);
  vec3 B=uRB*act(uMB,bP*3.,bV,r*97.,nB,fb)*uOB.z+vec3(uOB.x*uAsp*2.,uOB.y*2.,0.);
  vec3 p=mix(A,B,m);float e=m*(1.-m)*4.;
  p+=vec3(sin(p.y*1.7+r*5.),cos(p.x*1.5+r*4.),sin(p.x*1.3+p.y+r*6.))*e*(.25+.5*r);
  float aa,ab;vec3 ca=tint(uMA,normalize(uRA*nA),aV,uLoA,uHiA,uTipA,aP*3.,aN,fa,aa),cb=tint(uMB,normalize(uRB*nB),bV,uLoB,uHiB,uTipB,bP*3.,bN,fb,ab);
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
  if(menu){var q=mobile?MENU.m:MENU.d;if(sc.mode!==5){p.x=q.x;p.y=q.y+(sc.mode===1?MENU.bird:0);p.s*=q.k}}
  return p;
}
var assetData=window.__studioAssetData=window.__studioAssetData||{};
function decodeAssetParticles(name,buf){
  if(name!=='tree'&&name!=='meadow')return;
  var dv=new DataView(buf),cnt=(buf.byteLength/STRIDE)|0;
  var pos=new Float32Array(cnt*3),nrm=new Float32Array(cnt*3);
  var invP=3.0/32767.0,invN=1.0/127.0;
  for(var i=0;i<cnt;i++){
    var o=i*STRIDE,j=i*3;
    pos[j]=dv.getInt16(o,true)*invP;pos[j+1]=dv.getInt16(o+2,true)*invP;pos[j+2]=dv.getInt16(o+4,true)*invP;
    nrm[j]=dv.getInt8(o+8)*invN;nrm[j+1]=dv.getInt8(o+9)*invN;nrm[j+2]=dv.getInt8(o+10)*invN;
  }
  assetData[name]={pos:pos,nrm:nrm,count:cnt};
}
function load(name){
  if(bufs[name])return bufs[name];
  return bufs[name]=fetch('/forms/'+name+'.bin?v=3').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer()}).then(function(b){
    decodeAssetParticles(name,b);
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
/* How the hummingbird flies: it hangs dead still, then darts, brakes with its tail and settles. The head leads and holds
   its line; body and tail are dragged after it on springs. */
var fly={x:0,y:0,z:0,vx:0,vy:0,vz:0,tx:0,ty:0,tz:0,yaw:0,vyaw:0,tyaw:0,roll:0,pitch:0,bx:0,bz:0,vbx:0,vbz:0,qx:0,qz:0,vqx:0,vqz:0,fan:0,beat:.6,wait:1.6,sip:0,calm:0};
var bInt={active:false,phase:'idle',t:0,dur:1.2,nextIn:19+Math.random()*9,scale:1,ox:0,oy:0,p0:[0,0],p1:[0,0],p2:[0,0],p3:[0,0]};
var catCol={x:0,z:0,r:0.9,w:0,wx:0,wz:0,wr:1.2,ww:0};
var catBodyArr=new Float32Array(20);
var catTrailList=[];
var catTrailTick=0;
var lastMeadowVerify=null;
/* Exact closed-form inverse of VS projection onto Meadow ground plane local.y = groundY (-0.90) */
function unprojectToMeadow(sx,sy,R,pl,asp,uScr,groundY){
  var ndcX=(sx/Math.max(1,W))*2-1,ndcY=1-(sy/Math.max(1,H))*2;
  var ox=pl.x*asp*2,oy=pl.y*2,oz=0,s=Math.max(0.01,pl.s);
  /* p(w) = p0 + w * pd, where p0=(0,0,6) and pd=(ndcX*asp/3, (ndcY-uScr*2)/3, -1) */
  var p0x=-ox,p0y=-oy,p0z=6-oz;
  var pdx=ndcX*asp/3,pdy=(ndcY-uScr*2)/3,pdz=-1;
  /* R is column-major 3x3 orthonormal: (R^T * v)_k = dot(col_k(R), v) */
  var l0x=(R[0]*p0x+R[1]*p0y+R[2]*p0z)/s;
  var l0y=(R[3]*p0x+R[4]*p0y+R[5]*p0z)/s;
  var l0z=(R[6]*p0x+R[7]*p0y+R[8]*p0z)/s;
  var ldx=(R[0]*pdx+R[1]*pdy+R[2]*pdz)/s;
  var ldy=(R[3]*pdx+R[4]*pdy+R[5]*pdz)/s;
  var ldz=(R[6]*pdx+R[7]*pdy+R[8]*pdz)/s;
  if(Math.abs(ldy)<1e-4)return null;
  var w=(groundY-l0y)/ldy;
  if(w<0.8||w>18)return null;
  return {x:l0x+w*ldx,y:groundY,z:l0z+w*ldz,w:w};
}
function projectMeadowPoint(lx,ly,lz,R,pl,asp,uScr){
  var s=pl.s;
  var px=(R[0]*lx+R[3]*ly+R[6]*lz)*s+pl.x*asp*2;
  var py=(R[1]*lx+R[4]*ly+R[7]*lz)*s+pl.y*2;
  var pz=(R[2]*lx+R[5]*ly+R[8]*lz)*s;
  var w=6-pz;
  var ndcX=(px*3/asp)/w,ndcY=(py*3)/w+uScr*2;
  return {sx:(ndcX*0.5+0.5)*W,sy:(0.5-ndcY*0.5)*H,w:w};
}
window.__meadowVerify=function(){return lastMeadowVerify;};
window.__meadowProject=function(lx,ly,lz){
  if(!B||B.sc.mode!==5)return null;
  var asp=W/Math.max(1,H),uScr=menu?0:scroll*.6;
  var R_m=rot(B.pl,B.sc);
  var q=projectMeadowPoint(lx,ly,lz,R_m,B.pl,asp,uScr);
  return {
    x:q.sx,y:q.sy,w:q.w,
    depth:Math.max(0.04,Math.min(1.55,(q.w-4.2)*0.34)),
    scaleMul:Math.max(0.28,Math.min(1.35,5.2/Math.max(1.8,q.w))),
    dragYaw:drag.yaw,dragPitch:drag.pitch,dragOn:drag.on,
    swayYaw:still?0:Math.sin(time*.31)*.1
  };
};
window.__meadowUnproject=function(sx,sy){
  if(!B||B.sc.mode!==5)return null;
  var asp=W/Math.max(1,H),uScr=menu?0:scroll*.6;
  return unprojectToMeadow(sx,sy,rot(B.pl,B.sc),B.pl,asp,uScr,-0.90);
};
/* Exact high-res 3D trunk & branch collision capsules extracted directly from forms/tree.bin */
var TREE_CAPS={
  trunk:[[0.045,-1.90,-0.028,0.44],[-0.016,-1.736,0.028,0.248],[-0.002,-1.571,-0.013,0.148],[0.071,-1.407,0.022,0.119],[0.087,-1.242,-0.010,0.118],[0.109,-1.078,0.009,0.110],[0.134,-0.913,0.039,0.122],[0.137,-0.749,0.063,0.214],[0.092,-0.584,0.027,0.174],[0.110,-0.420,0.042,0.246]],
  branches:[
    [[0.110,-0.420,0.042,0.22],[-0.174,-0.250,-0.036,0.11],[-0.221,-0.088,-0.005,0.11],[-0.466,0.073,0.010,0.15],[-0.614,0.235,0.038,0.18],[-0.832,0.397,0.120,0.18]],
    [[0.110,-0.420,0.042,0.22],[0.146,-0.150,0.079,0.18],[0.242,0.050,0.211,0.18],[0.293,0.250,0.220,0.18],[0.335,0.450,0.297,0.18]],
    [[0.110,-0.420,0.042,0.22],[0.550,-0.380,0.260,0.18],[0.904,-0.350,0.469,0.18],[1.180,-0.183,0.607,0.18],[1.246,-0.017,0.657,0.18]]
  ]
};
var lastTreeProj=null;
function projectTreeCaps(R,pl,asp,uScr){
  function prList(arr){
    return arr.map(function(c){
      var q=projectMeadowPoint(c[0],c[1],c[2],R,pl,asp,uScr);
      var rPx=(c[3]*pl.s*3/(Math.max(1,q.w)*asp))*W*0.5;
      return {sx:q.sx,sy:q.sy,rPx:Math.max(8,rPx),w:q.w};
    });
  }
  return {trunk:prList(TREE_CAPS.trunk),branches:TREE_CAPS.branches.map(prList),dragYaw:drag.yaw,dragPitch:drag.pitch,dragOn:drag.on,swayYaw:still?0:Math.sin(time*.31)*.1};
}
window.__studioTreeProject=function(){return lastTreeProj;};
window.__studioTreeCaps=TREE_CAPS;
window.__studioTreeProjectPoint=function(lx,ly,lz){
  if(!B||B.sc.mode!==3)return null;
  var asp=W/Math.max(1,H),uScr=menu?0:scroll*.6;
  var R_t=rot(B.pl,B.sc);
  var q=projectMeadowPoint(lx,ly,lz,R_t,B.pl,asp,uScr);
  return {
    sx:q.sx,sy:q.sy,w:q.w,
    depth:Math.max(0.25,Math.min(1.65,(q.w-4.0)*0.42)),
    scaleMul:Math.max(0.28,Math.min(1.35,5.2/Math.max(1.8,q.w))),
    dragYaw:drag.yaw,dragPitch:drag.pitch,dragOn:drag.on,
    swayYaw:still?0:Math.sin(time*.31)*.1
  };
};
function startBirdInteract(){
  if(!B||B.sc.mode!==1||menu||still)return false;
  var si=window.__studioInteract;
  if(!si||!si.panther)return false;
  var asp=W/H;
  bInt.active=true;bInt.phase='swoop';bInt.t=0;bInt.dur=1.25;
  bInt.p0=[B.pl.x+fly.x/(asp*2),B.pl.y+fly.y/2];
  var hDir=si.panther.headingDir>=0?1:-1;var nx=((si.panther.noseX+hDir*52)/W)*2-1,ny=1-((si.panther.noseY-8)/H)*2;
  bInt.p3=[nx,ny];
  bInt.p1=[bInt.p0[0]-0.28,bInt.p0[1]+0.16];
  bInt.p2=[bInt.p3[0]+0.15,bInt.p3[1]-0.26];
  si.bird={active:true,phase:'swoop',screenX:(bInt.p0[0]*0.5+0.5)*W,screenY:(0.5-bInt.p0[1]*0.5)*H,scale:1};
  return true;
}
window.__startBirdInteract=startBirdInteract;
function dart(ax,ay){
  var f=fly,w=mobile?.3:.62,h=mobile?.26:.42,x,y,n=0;
  if(ax!==undefined){x=f.x+ax;y=f.y+ay}else do{x=(Math.random()*2-1)*w;y=(Math.random()*2-1)*h}while(Math.hypot(x-f.x,y-f.y)<w*.7&&++n<12);
  f.tx=Math.max(-w,Math.min(w,x));f.ty=Math.max(-h,Math.min(h,y));f.tz=(Math.random()*2-1)*.55;
  f.tyaw=Math.random()<.35?1.05+Math.random()*.35:(Math.random()-.5)*.7; /* now and then it turns to face the other way */
  f.wait=1.4+Math.random()*2.4;f.sip=0;f.calm=.7;
}
function flight(dt){
  var f=fly,n=Math.max(1,Math.ceil(dt/.009)),h=dt/n;
  var si=window.__studioInteract;
  if(B&&B.sc.mode===1&&!menu&&!still&&si&&si.panther){
    if(!bInt.active){
      bInt.nextIn-=dt;
      if(bInt.nextIn<=0){bInt.nextIn=20+Math.random()*10;startBirdInteract();}
    }else{
      bInt.t+=dt;
      var bu=Math.min(1,bInt.t/Math.max(0.05,bInt.dur));
      var bs=bu*bu*bu*(bu*(bu*6-15)+10);
      var hDir=si.panther.headingDir>=0?1:-1;var noseNx=((si.panther.noseX+hDir*52)/W)*2-1,noseNy=1-((si.panther.noseY-8)/H)*2;
      var rumpNx=(si.panther.rumpX/W)*2-1,rumpNy=1-(si.panther.rumpY/H)*2;
      if(bInt.phase==='swoop'){
        var om=1-bs;
        bInt.ox=om*om*om*bInt.p0[0]+3*om*om*bs*bInt.p1[0]+3*om*bs*bs*bInt.p2[0]+bs*bs*bs*noseNx;
        bInt.oy=om*om*om*bInt.p0[1]+3*om*om*bs*bInt.p1[1]+3*om*bs*bs*bInt.p2[1]+bs*bs*bs*noseNy;
        bInt.scale=1+(0.15-1)*bs;
        f.tyaw=(noseNx<bInt.p0[0])?-1.1:1.1;
        if(bu>=1){bInt.phase='stare';bInt.t=0;bInt.dur=2.4;}
      }else if(bInt.phase==='stare'){
        bInt.ox=noseNx+Math.sin(time*4.6)*0.016+Math.sin(time*11.3)*0.004;
        bInt.oy=noseNy+Math.cos(time*6.1)*0.013+Math.cos(time*13.7)*0.003;
        bInt.scale=0.15;
        f.tyaw=si.panther.headingDir>=0?-1.35:1.35;
        if(bu>=1){bInt.phase='dart_around';bInt.t=0;bInt.dur=1.55;bInt.p0=[bInt.ox,bInt.oy];}
      }else if(bInt.phase==='dart_around'){
        var zip=Math.min(1,bu*2.4);zip=zip*zip*(3-2*zip);
        bInt.ox=bInt.p0[0]+(rumpNx-bInt.p0[0])*zip+Math.sin(bu*Math.PI)*0.06;
        bInt.oy=bInt.p0[1]+(rumpNy+0.14-bInt.p0[1])*zip+Math.sin(bu*Math.PI)*0.10;
        bInt.scale=0.15;
        f.tyaw=rumpNx>bInt.p0[0]?1.2:-1.2;
        if(bu>=1){bInt.phase='return';bInt.t=0;bInt.dur=1.1;bInt.p0=[bInt.ox,bInt.oy];}
      }else if(bInt.phase==='return'){
        var tx=B.pl.x,ty=B.pl.y;
        bInt.ox=bInt.p0[0]+(tx-bInt.p0[0])*bs;
        bInt.oy=bInt.p0[1]+(ty-bInt.p0[1])*bs+Math.sin(bs*Math.PI)*0.12;
        bInt.scale=0.15+(1-0.15)*bs;
        f.tyaw=0;
        if(bu>=1){bInt.active=false;bInt.phase='idle';bInt.scale=1;}
      }
      si.bird={active:bInt.active,phase:bInt.phase,screenX:(bInt.ox*0.5+0.5)*W,screenY:(0.5-bInt.oy*0.5)*H,scale:bInt.scale};
    }
  }
  f.calm-=dt;
  if((f.wait-=dt)<0){if(f.sip>0||Math.random()>.3)dart();else{f.sip=1.9;f.wait=2.2}}   /* or it feeds: short stabs forward and back */
  if(f.sip>0)f.sip-=dt;
  var facing=B.pl.yaw+f.yaw,stab=f.sip>0?Math.max(0,Math.sin(f.sip*9.5))*.16:0,sx=Math.sin(facing)*stab,sz=Math.cos(facing)*stab;
  for(var i=0;i<n;i++){
    var ax=170*(f.tx+sx-f.x)-19*f.vx,ay=170*(f.ty-stab*.2-f.y)-19*f.vy,az=90*(f.tz+sz-f.z)-15*f.vz;
    f.vx+=ax*h;f.vy+=ay*h;f.vz+=az*h;f.x+=f.vx*h;f.y+=f.vy*h;f.z+=f.vz*h;
    f.vyaw+=(120*(f.tyaw-f.yaw)-17*f.vyaw)*h;f.yaw+=f.vyaw*h;
    var c=Math.cos(facing),s=Math.sin(facing),lx=ax*c-az*s,lz=ax*s+az*c;       /* push felt in the bird's own frame */
    f.vbx+=(-80*f.bx-8*f.vbx-lx*1.1-f.vyaw*1.5)*h;f.bx+=f.vbx*h;f.vbz+=(-80*f.bz-8*f.vbz-lz*.85-Math.abs(ay)*.12)*h;f.bz+=f.vbz*h;
    f.vqx+=(48*(f.bx-f.qx)-5.5*f.vqx)*h;f.qx+=f.vqx*h;f.vqz+=(48*(f.bz-f.qz)-5.5*f.vqz)*h;f.qz+=f.vqz*h;
  }
  var v=Math.hypot(f.vx,f.vy),e=Math.min(1,(Math.abs(f.bx)+Math.abs(f.bz))*1.5+v*.12);
  f.fan+=(e-f.fan)*(1-Math.exp(-dt*(e>f.fan?16:3.2)));
  f.roll+=(Math.max(-.5,Math.min(.5,-f.vx*.13))-f.roll)*(1-Math.exp(-dt*14));f.pitch+=(Math.max(-.3,Math.min(.3,-f.vy*.05))-f.pitch)*(1-Math.exp(-dt*14));
  f.beat=(f.beat+dt*6.2832*(13.7+Math.min(5,v*1.4)))%6283.2;
  /* it does not like being touched */
  if(ptr.tf&&f.calm<0&&B.sc.mode===1){var asp=W/H,hx=B.pl.x*asp*2+f.x,hy=B.pl.y*2+f.y-.25*B.pl.s,dx=hx-ptr.tx*asp*2,dy=hy-ptr.ty*2,q=Math.hypot(dx,dy);if(q<.42*B.pl.s&&!drag.on){dart(dx/(q+.01)*.7,dy/(q+.01)*.5);if(Math.hypot(f.tx-f.x,f.ty-f.y)<.25)dart()}}
}
var lim=function(v,m){return Math.max(-m,Math.min(m,v))};
function rot(p,sc){
  var b=sc.mode===1&&!still?fly:null,y=p.yaw+drag.yaw+(still?0:Math.sin(time*.31)*.1)+ptr.nx*.12+(b?b.yaw:0),x=p.pitch+drag.pitch-ptr.ny*.06+(b?b.pitch:0),z=p.roll+(b?b.roll:0);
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
  if(!still&&(B.sc.mode===1||(mix<1&&A.sc.mode===1)))flight(dt);
  gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(prog);gl.bindVertexArray(vao);
  var asp=W/H;
  gl.uniform1f(U.uT,time);gl.uniform1f(U.uMix,mix);gl.uniform1f(U.uAsp,asp);gl.uniform1f(U.uPx,dpr*Math.max(1.5,H/500)*(!mobile&&B.sc.mode===1?1.35:1)*Math.sqrt(N/count));
  gl.uniform1f(U.uScroll,menu?0:scroll*.6);gl.uniform1f(U.uPtrF,still?0:ptr.f);gl.uniform2f(U.uPtr,ptr.x*asp*2,ptr.y*2);gl.uniform1f(U.uGain,f*(menu&&mobile?.5:1));
  gl.uniform1f(U.uBeat,fly.beat);gl.uniform1f(U.uBlur,still?.25:3.4);gl.uniform1f(U.uFan,fly.fan);gl.uniform4f(U.uSway,lim(fly.bx,.55),lim(fly.bz,.45),lim(fly.qx,.8),lim(fly.qz,.6));
  var pm=window.__pantherMeadow;
  var pt=window.__pantherTree;
  var uScr=menu?0:scroll*.6;
  if(B&&B.sc.mode===3){
    lastTreeProj=projectTreeCaps(rot(B.pl,B.sc),B.pl,asp,uScr);
  }
  if(B&&B.sc.mode===3&&pt&&pt.active){
    catCol.x=pt.tx;catCol.z=pt.ty;catCol.r=1.1;catCol.w=pt.rustle;
  }else{
    catCol.w*=Math.max(0,1-dt*4.5);
    catCol.ww*=Math.max(0,1-dt*1.8);
  }
  if(B&&B.sc.mode===5){
    var R_m=rot(B.pl,B.sc);
    /* Decay & prune 8-slot spring-back trail */
    for(var ti=catTrailList.length-1;ti>=0;ti--){
      catTrailList[ti].age+=dt;
      if(catTrailList[ti].age>2.6)catTrailList.splice(ti,1);
    }
    if(pm&&pm.active&&pm.localAnchor){
      var la=pm.localAnchor;
      var strL=Math.min(1.45,0.95+(pm.speed||0)*0.30);
      if(pm.pawSpheres&&pm.pawSpheres.length>=5){
        for(var ci=0;ci<5;ci++){
          var ps=pm.pawSpheres[ci];
          catBodyArr[ci*4]=ps.lx;
          catBodyArr[ci*4+1]=ps.lz;
          catBodyArr[ci*4+2]=ps.r;
          catBodyArr[ci*4+3]=ps.str!==undefined?ps.str:strL;
        }
      }else{
        var cyL=Math.cos(la.localYaw||0),syL=Math.sin(la.localYaw||0);
        var offs=[0.38,0.0,-0.38,0.58,0.12],rads=[0.44,0.54,0.46,0.36,0.42];
        for(var ci=0;ci<5;ci++){
          catBodyArr[ci*4]=la.lx+offs[ci]*cyL;
          catBodyArr[ci*4+1]=la.lz-offs[ci]*syL;
          catBodyArr[ci*4+2]=rads[ci];
          catBodyArr[ci*4+3]=strL;
        }
      }
      var rpA=projectMeadowPoint(la.lx,la.ly!==undefined?la.ly:-0.90,la.lz,R_m,B.pl,asp,uScr);
      lastMeadowVerify={catScreen:[Math.round(pm.px||rpA.sx),Math.round(pm.py||rpA.sy)],reprojScreen:[Math.round(rpA.sx),Math.round(rpA.sy)],pixelError:Number(Math.hypot(rpA.sx-(pm.px||rpA.sx),rpA.sy-(pm.py||rpA.sy)).toFixed(3)),localXZ:[Number(la.lx.toFixed(3)),Number(la.lz.toFixed(3))],rWorld:0.54,anchored:true};
      catTrailTick+=dt;
      if(catTrailTick>=0.14){
        catTrailTick=0;
        catTrailList.unshift({x:la.lx,z:la.lz,r:0.58,age:0});
        if(catTrailList.length>8)catTrailList.length=8;
      }
    }else if(pm&&pm.active&&pm.spheres&&pm.spheres.length){
      var sp0=null;
      for(var ci=0;ci<4;ci++){
        var sp=pm.spheres[Math.min(ci,pm.spheres.length-1)];
        var hit=unprojectToMeadow(sp.sx,sp.sy,R_m,B.pl,asp,uScr,-0.90);
        if(hit){
          /* Scale world radius proportionally to ray distance w & panther scale so collision matches visual body mass! */
          var rWorld=Math.max(0.32,Math.min(1.05,(sp.rPx/Math.max(1,H))*hit.w*0.95));
          var str=Math.min(1.45,0.95+pm.speed*0.30);
          catBodyArr[ci*4]=hit.x;catBodyArr[ci*4+1]=hit.z;catBodyArr[ci*4+2]=rWorld;catBodyArr[ci*4+3]=str;
          if(ci===1)sp0={sp:sp,hit:hit,rWorld:rWorld};
        }else{
          catBodyArr[ci*4+3]*=Math.max(0,1-dt*8);
        }
      }
      if(sp0){
        var rp=projectMeadowPoint(sp0.hit.x,sp0.hit.y,sp0.hit.z,R_m,B.pl,asp,uScr);
        lastMeadowVerify={catScreen:[Math.round(sp0.sp.sx),Math.round(sp0.sp.sy)],reprojScreen:[Math.round(rp.sx),Math.round(rp.sy)],pixelError:Number(Math.hypot(rp.sx-sp0.sp.sx,rp.sy-sp0.sp.sy).toFixed(3)),localXZ:[Number(sp0.hit.x.toFixed(3)),Number(sp0.hit.z.toFixed(3))],rWorld:Number(sp0.rWorld.toFixed(3))};
        catTrailTick+=dt;
        if(catTrailTick>=0.14){
          catTrailTick=0;
          catTrailList.unshift({x:sp0.hit.x,z:sp0.hit.z,r:sp0.rWorld*1.08,age:0});
          if(catTrailList.length>8)catTrailList.length=8;
        }
      }
    }else{
      for(var ci=0;ci<5;ci++)catBodyArr[ci*4+3]*=Math.max(0,1-dt*6);
    }
    var trArr=new Float32Array(32);
    for(var ti=0;ti<Math.min(8,catTrailList.length);ti++){
      var tr=catTrailList[ti];
      trArr[ti*4]=tr.x;trArr[ti*4+1]=tr.z;trArr[ti*4+2]=tr.r;trArr[ti*4+3]=tr.age;
    }
    if(U['uCatBody[0]'])gl.uniform4fv(U['uCatBody[0]'],catBodyArr);
    if(U['uCatTrail[0]'])gl.uniform4fv(U['uCatTrail[0]'],trArr);
  }
  if(U.uCat)gl.uniform4f(U.uCat,catCol.x,catCol.z,catCol.r,catCol.w);
  if(U.uCatWake)gl.uniform4f(U.uCatWake,catCol.wx,catCol.wz,catCol.wr,catCol.ww);
  [['A',A],['B',B]].forEach(function(z){var s=z[1].sc,p=z[1].pl;
    gl.uniform1i(U['uM'+z[0]],s.mode);gl.uniform1f(U['uDof'+z[0]],s.dof);gl.uniformMatrix3fv(U['uR'+z[0]],false,rot(p,s));var b=s.mode===1&&!still;var ox=p.x+(b?fly.x/(asp*2):0),oy=p.y+(b?fly.y/2:0),os=p.s*(b?1+fly.z*.16:1);if(b&&bInt.active){ox=bInt.ox;oy=bInt.oy;os=p.s*bInt.scale;}gl.uniform3f(U['uO'+z[0]],ox,oy,os);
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
  addEventListener('pointerdown',function(e){
    if(e.pointerType!=='mouse'&&B&&B.sc.mode===1&&!menu){var asp=W/H,dx=B.pl.x*asp*2+fly.x-(e.clientX/innerWidth*2-1)*asp*2,dy=B.pl.y*2+fly.y-.3-(1-e.clientY/innerHeight*2)*2;if(Math.hypot(dx,dy)<.55)dart()}
    if(e.button||e.target.closest('a,button,input,p,h1,h2,h3,dl,ul,figure'))return;drag.on=true;drag.x=e.clientX;drag.y=e.clientY;document.documentElement.classList.toggle('dragging',e.pointerType==='mouse')});
  var up=function(e){drag.on=false;document.documentElement.classList.remove('dragging');if(e.pointerType!=='mouse')ptr.tf=0};
  addEventListener('pointerup',up);addEventListener('pointercancel',up);document.addEventListener('pointerleave',function(){ptr.tf=0});
  return true;
}
window.Stage={start:start,go:go,menu:function(on){menu=on;scroll=scrollY/innerHeight;last=performance.now();kick()},preload:function(n){if(ok&&SCENES[n])load(SCENES[n].form).catch(function(){})},
  /* used by tools/check.py */ _set:function(o){if('mix' in o)mix=o.mix;if('time' in o)time=o.time;if(o.fly)for(var k in o.fly)fly[k]=o.fly[k];kick()},_info:function(){return {want:want,mix:mix,count:count,slow:slow,fly:fly}}};
})();
