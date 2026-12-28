/* DART Meadow Studio: the Blue Panther.
   A volumetric particle panther on its own WebGL2 canvas, drawn over the page and under the menu bar.
   The hummingbird stage is untouched. Particles are generated in 3D and skinned on the GPU to a
   hierarchical quadruped skeleton: pelvis, spine, neck, head, jaw, ears, four articulated legs and a
   seven-joint tail. The panther walks in from the side, rests on the page title, then explores
   headings, pictures and buttons, and reacts when it is clicked or tapped. */
(function(){
'use strict';
if(window.__dmPanther)return;window.__dmPanther=true;

var REDUCED=matchMedia('(prefers-reduced-motion:reduce)').matches;
var cv=document.createElement('canvas');
cv.id='panther';cv.setAttribute('aria-hidden','true');
cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:block';
document.body.appendChild(cv);

var gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,powerPreference:'high-performance'});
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
function setR(i,x,y,z){rest[i*3]=x;rest[i*3+1]=y;rest[i*3+2]=z}
setR(B.pelvis,-0.62,0.78,0);
setR(B.lumbar,-0.30,0.82,0);
setR(B.rib,0.04,0.80,0);
setR(B.chest,0.38,0.76,0);
setR(B.neck,0.62,0.92,0);
setR(B.head,0.86,1.04,0);
setR(B.jaw,0.90,0.90,0);
setR(B.earN,0.78,1.16,0.09);
setR(B.earF,0.78,1.16,-0.09);
var tailRest=[
  [-0.80,0.80,0],[-1.02,0.90,0],[-1.22,1.04,0],[-1.36,1.18,0],[-1.32,1.32,0],[-1.16,1.40,0],[-1.02,1.34,0],[-0.96,1.24,0]
];
for(var ti=0;ti<7;ti++)setR(B.tail0+ti,tailRest[ti][0],tailRest[ti][1],tailRest[ti][2]);

function legRest(ids,z,front){
  if(front){
    setR(ids[0],0.40,0.70,z);
    setR(ids[1],0.42,0.50,z);
    setR(ids[2],0.38,0.28,z);
    setR(ids[3],0.44,0.07,z);
  }else{
    setR(ids[0],-0.56,0.70,z);
    setR(ids[1],-0.42,0.48,z);
    setR(ids[2],-0.64,0.30,z);
    setR(ids[3],-0.56,0.12,z);
    setR(ids[4],-0.48,0.045,z);
  }
}
legRest([B.FNs,B.FNu,B.FNf,B.FNp],0.115,true);
legRest([B.FFs,B.FFu,B.FFf,B.FFp],-0.115,true);
legRest([B.RNh,B.RNt,B.RNs,B.RNk,B.RNp],0.125,false);
legRest([B.RFh,B.RFt,B.RFs,B.RFk,B.RFp],-0.125,false);

var LEGS=[
  {ids:[B.FNs,B.FNu,B.FNf,B.FNp],front:true,near:true,z:0.115,phase:0.25},
  {ids:[B.FFs,B.FFu,B.FFf,B.FFp],front:true,near:false,z:-0.115,phase:0.75},
  {ids:[B.RNh,B.RNt,B.RNs,B.RNk,B.RNp],front:false,near:true,z:0.125,phase:0.0},
  {ids:[B.RFh,B.RFt,B.RFs,B.RFk,B.RFp],front:false,near:false,z:-0.125,phase:0.5}
];

/* local rotation: yaw (Y), pitch (Z, sagittal), roll unused. Stored as quaternion. */
var lq=new Float32Array(NB*4);
var wq=new Float32Array(NB*4);
var wp=new Float32Array(NB*3);
function qid(i){lq[i*4]=0;lq[i*4+1]=0;lq[i*4+2]=0;lq[i*4+3]=1}
function qsetEuler(i,yaw,pitch){
  var hy=yaw*0.5,hp=pitch*0.5;
  var cy=Math.cos(hy),sy=Math.sin(hy),cp=Math.cos(hp),sp=Math.sin(hp);
  /* q = qY * qZ */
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

/* ---------------- particles ---------------- */
function rng(seed){var s=seed>>>0;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296}}
var rand=rng(1940);

var P=[],Nn=[],B0=[],B1=[],BW=[],COL=[],SZ=[],SD=[];
function pushP(x,y,z,nx,ny,nz,b0,b1,w,r,g,b,sz){
  P.push(x,y,z);Nn.push(nx,ny,nz);B0.push(b0);B1.push(b1);BW.push(w);COL.push(r,g,b);SZ.push(sz);SD.push(rand());
}
function mixc(a,b,t){return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]}
var NAVY=[0.015,0.05,0.28];
var ROYAL=[0.02,0.16,0.55];
var COBALT=[0.02,0.34,0.86];
var ELEC=[0.05,0.52,1.0];
var CYAN=[0.18,0.82,1.0];
var ICE=[0.62,0.95,1.0];

function shade(x,y,z,nx,ny,nz,kind){
  var light=Math.max(0,nx*-0.25+ny*0.72+nz*0.55);
  var c=mixc(NAVY,ROYAL,Math.min(1,light*1.3));
  c=mixc(c,COBALT,Math.max(0,light-0.25)*1.2);
  c=mixc(c,ELEC,Math.max(0,light-0.55)*1.6);
  /* recessed: underbelly, inner side */
  if(ny<-0.25)c=mixc(c,NAVY,Math.min(1,(-ny-0.25)*1.6));
  if(kind==='belly')c=mixc(c,NAVY,0.55);
  if(kind==='inner')c=mixc(c,NAVY,0.45);
  /* spine ridge highlight */
  if(kind==='body'&&ny>0.45&&Math.abs(z)<0.08)c=mixc(c,CYAN,0.55+0.3*ny);
  if(kind==='body'&&ny>0.15&&ny<0.55&&Math.abs(z)>0.10){
    var band=Math.sin(x*18+y*7);
    if(band>0.35)c=mixc(c,CYAN,0.45+0.35*band);
    else if(band<-0.25)c=mixc(c,NAVY,0.35);
  }
  if(kind==='shoulder'&&light>0.4)c=mixc(c,CYAN,0.4);
  if(kind==='head'&&nx>0.2&&ny>0.1)c=mixc(c,CYAN,0.35);
  if(kind==='muzzle')c=mixc(c,ELEC,0.25);
  if(kind==='toe')c=mixc(c,ICE,0.45);
  if(kind==='tail'&&ny>0.2)c=mixc(c,CYAN,0.4);
  if(kind==='ear')c=mixc(c,COBALT,0.3);
  if(kind==='eye')c=ICE.slice();
  if(kind==='tooth')c=[0.78,0.97,1.0];
  if(kind==='nose')c=[0.04,0.10,0.32];
  if(z<-0.04&&kind!=='eye'&&kind!=='tooth')c=mixc(c,NAVY,0.18);
  return c;
}

function ellipsoid(cx,cy,cz,rx,ry,rz,n,boneA,boneB,kind,surf){
  for(var i=0;i<n;i++){
    var u=rand(),v=rand();
    var th=u*Math.PI*2,ph=Math.acos(2*v-1);
    var sx=Math.sin(ph)*Math.cos(th),sy=Math.cos(ph),sz=Math.sin(ph)*Math.sin(th);
    var shell=surf? (0.86+rand()*0.14) : Math.pow(rand(),0.45);
    if(surf&&rand()<0.18)shell=0.55+rand()*0.3;
    var x=cx+sx*rx*shell,y=cy+sy*ry*shell,z=cz+sz*rz*shell;
    var nx=sx/rx,ny=sy/ry,nz=sz/rz;var nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;
    var b0=boneA,b1=boneB==null?boneA:boneB,w=1;
    if(boneB!=null&&boneB!==boneA){
      var ax=rest[boneA*3],ay=rest[boneA*3+1];
      var bx=rest[boneB*3],by=rest[boneB*3+1];
      var vx=bx-ax,vy=by-ay,L=vx*vx+vy*vy||1;
      var t=((x-ax)*vx+(y-ay)*vy)/L;t=Math.max(0,Math.min(1,t));
      w=1-t; /* weight of boneA */
    }
    var c=shade(x,y,z,nx,ny,nz,kind);
    pushP(x,y,z,nx,ny,nz,b0,b1,w,c[0],c[1],c[2],kind==='tooth'||kind==='eye'?0.7:1);
  }
}
function capsule(ax,ay,az,bx,by,bz,r0,r1,n,boneA,boneB,kind){
  var dx=bx-ax,dy=by-ay,dz=bz-az,len=Math.hypot(dx,dy,dz)||1;
  dx/=len;dy/=len;dz/=len;
  var ux=0,uy=0,uz=1;
  if(Math.abs(dz)>0.9){ux=1;uz=0}
  var px=dy*uz-dz*uy,py=dz*ux-dx*uz,pz=dx*uy-dy*ux;
  var pl=Math.hypot(px,py,pz)||1;px/=pl;py/=pl;pz/=pl;
  var qx=dy*pz-dz*py,qy=dz*px-dx*pz,qz=dx*py-dy*px;
  for(var i=0;i<n;i++){
    var t=rand();
    var ang=rand()*Math.PI*2;
    var rr=(r0+(r1-r0)*t)*(0.72+rand()*0.28);
    var ca=Math.cos(ang),sa=Math.sin(ang);
    var nx=px*ca+qx*sa,ny=py*ca+qy*sa,nz=pz*ca+qz*sa;
    var x=ax+dx*len*t+nx*rr,y=ay+dy*len*t+ny*rr,z=az+dz*len*t+nz*rr;
    var w=1-t;
    var c=shade(x,y,z,nx,ny,nz,kind);
    pushP(x,y,z,nx,ny,nz,boneA,boneB,w,c[0],c[1],c[2],1);
  }
}

function buildCloud(dense){
  P=[];Nn=[];B0=[];B1=[];BW=[];COL=[];SZ=[];SD=[];
  var D=dense?1:0.48;
  function n(k){return Math.max(8,Math.round(k*D))}
  /* torso: one continuous loft from the haunch to the chest, so the body is not a stack of beads */
  function spineBone(x){
    var xs=[rest[B.pelvis*3],rest[B.lumbar*3],rest[B.rib*3],rest[B.chest*3],rest[B.neck*3]];
    var ids=[B.pelvis,B.lumbar,B.rib,B.chest,B.neck];
    if(x<=xs[0])return [ids[0],ids[0],1];
    for(var i=0;i<xs.length-1;i++){
      if(x<=xs[i+1]){
        var t=(x-xs[i])/(xs[i+1]-xs[i]);
        return [ids[i],ids[i+1],1-t];
      }
    }
    return [ids[ids.length-1],ids[ids.length-1],1];
  }
  function profile(x){
    /* x in rest space. returns center y, radius y, radius z */
    var t=(x+0.95)/1.55;
    t=Math.max(0,Math.min(1,t));
    var ry=0.27+0.05*Math.sin(t*Math.PI);
    var rz=0.175+0.035*Math.sin(t*Math.PI);
    var cy=0.66;
    if(t<0.22){ry=0.30;rz=0.20;cy=0.64;}
    else if(t<0.48){ry=0.225;rz=0.155;cy=0.66;}
    else if(t<0.78){ry=0.275;rz=0.185;cy=0.65;}
    else {ry=0.30;rz=0.195;cy=0.63;}
    return [cy,ry,rz];
  }
  var bodyN=n(22000);
  for(var i=0;i<bodyN;i++){
    var x=-0.96+rand()*1.56;
    var u=(x+0.96)/1.56;
    function sm(a,b,t){t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)}
    var top=0.90+0.04*Math.sin(u*Math.PI)+0.03*sm(0.62,1,u);
    var bot=0.40+0.10*Math.sin(u*Math.PI);
    /* rounded rump and chest, tucked waist */
    var cap=1;
    if(u<0.12)cap=Math.sqrt(Math.max(0,1-Math.pow((0.12-u)/0.12,2)));
    if(u>0.90)cap=Math.min(cap,Math.sqrt(Math.max(0,1-Math.pow((u-0.90)/0.10,2))));
    var mid=(top+bot)/2, half=(top-bot)/2*cap;
    var waist=1-0.16*Math.exp(-Math.pow((u-0.42)/0.16,2));
    half*=waist;
    var rz=(0.20+0.03*Math.sin(u*Math.PI))*cap*waist;
    var ang=rand()*Math.PI*2;
    var shell=0.88+rand()*0.12;
    if(rand()<0.16)shell=0.55+rand()*0.3;
    var sy=Math.cos(ang),sz=Math.sin(ang);
    var y=mid+sy*half*shell;
    var z=sz*rz*shell;
    var cy=mid, ry=Math.max(0.04,half);
    var nx=0,ny=sy/ry,nz=sz/rz;
    var nl=Math.hypot(ny,nz)||1;ny/=nl;nz/=nl;
    var bb=spineBone(x);
    var kind='body';
    if(sy<-0.35)kind='belly';
    if(x>0.28&&sy>0.05)kind='shoulder';
    var c=shade(x,y,z,nx,ny,nz,kind);
    if(sy>0.55&&Math.abs(z)<0.07)c=mixc(c,CYAN,0.55);
    if(Math.abs(sz)>0.55&&sy>-0.15&&sy<0.65){
      var band=Math.sin((x*11)+(sy*3.2));
      if(band>0.15)c=mixc(c,ICE,0.62);
      else if(band<-0.35)c=mixc(c,NAVY,0.4);
    }
    pushP(x,y,z,nx,ny,nz,bb[0],bb[1],bb[2],c[0],c[1],c[2],0.78);
  }
  /* neck */
  ellipsoid(0.66,0.90,0,0.15,0.16,0.12,n(1600),B.neck,B.head,'body',true);
  /* head: skull, brow, longer muzzle, jaw */
  ellipsoid(0.86,1.05,0,0.16,0.13,0.125,n(2600),B.head,null,'head',true);
  ellipsoid(1.04,0.98,0,0.15,0.065,0.078,n(1600),B.head,null,'muzzle',true);
  ellipsoid(0.99,0.90,0,0.13,0.040,0.070,n(800),B.jaw,null,'muzzle',true);
  ellipsoid(0.90,1.00,0.085,0.07,0.06,0.045,n(350),B.head,null,'head',true);
  ellipsoid(0.90,1.00,-0.085,0.07,0.06,0.045,n(350),B.head,null,'head',true);
  /* ears */
  function ear(z,bone){
    for(var i=0;i<n(420);i++){
      var t=rand(),ang=rand()*Math.PI*2;
      var rad=(1-t)*0.055*(0.7+rand()*0.3);
      var x=0.78+Math.cos(ang)*rad*0.7-t*0.02;
      var y=1.14+t*0.16;
      var zz=z+Math.sin(ang)*rad;
      var c=shade(x,y,zz,Math.cos(ang),0.4,Math.sin(ang),'ear');
      if(t>0.75)c=mixc(c,CYAN,0.35);
      pushP(x,y,zz,Math.cos(ang)*0.6,0.3,Math.sin(ang),bone,bone,1,c[0],c[1],c[2],0.85);
    }
  }
  ear(0.085,B.earN);ear(-0.085,B.earF);
  /* eyes */
  function eye(z){
    for(var i=0;i<n(70);i++){
      var a=rand()*Math.PI*2,r=Math.sqrt(rand())*0.028;
      var x=0.96+Math.cos(a)*r*1.3,y=1.06+Math.sin(a)*r*0.7;
      pushP(x,y,z,0.2,0.1,z>0?1:-1,B.head,B.head,1,0.75,0.97,1,0.65);
    }
  }
  eye(0.125);eye(-0.125);
  /* nose */
  ellipsoid(1.16,0.97,0,0.025,0.02,0.03,n(60),B.head,null,'nose',true);
  /* canines, upper on head, lower on jaw */
  function tooth(x,y,z,bone,down){
    for(var i=0;i<n(36);i++){
      var t=rand();
      var yy=y+(down?-1:1)*t*0.055;
      var rr=(1-t)*0.012;
      var a=rand()*Math.PI*2;
      pushP(x+Math.cos(a)*rr,yy,z+Math.sin(a)*rr,Math.cos(a),down?-0.4:0.4,Math.sin(a),bone,bone,1,0.82,0.98,1,0.55);
    }
  }
  tooth(1.08,0.93,0.035,B.head,true);
  tooth(1.08,0.93,-0.035,B.head,true);
  tooth(1.06,0.88,0.03,B.jaw,false);
  tooth(1.06,0.88,-0.03,B.jaw,false);

  /* legs */
  function frontLeg(ids,z,near){
    var kind=near?'body':'inner';
    capsule(rest[ids[0]*3],rest[ids[0]*3+1],z,rest[ids[1]*3],rest[ids[1]*3+1],z,0.088,0.062,n(900),ids[0],ids[1],kind);
    capsule(rest[ids[1]*3],rest[ids[1]*3+1],z,rest[ids[2]*3],rest[ids[2]*3+1],z,0.055,0.040,n(800),ids[1],ids[2],kind);
    capsule(rest[ids[2]*3],rest[ids[2]*3+1],z,rest[ids[3]*3],rest[ids[3]*3+1],z,0.040,0.036,n(650),ids[2],ids[3],kind);
    paw(rest[ids[3]*3]+0.02,0.035,z,ids[3],near);
  }
  function rearLeg(ids,z,near){
    var kind=near?'body':'inner';
    capsule(rest[ids[0]*3],rest[ids[0]*3+1],z,rest[ids[1]*3],rest[ids[1]*3+1],z,0.115,0.082,n(1100),ids[0],ids[1],kind);
    capsule(rest[ids[1]*3],rest[ids[1]*3+1],z,rest[ids[2]*3],rest[ids[2]*3+1],z,0.065,0.048,n(850),ids[1],ids[2],kind);
    capsule(rest[ids[2]*3],rest[ids[2]*3+1],z,rest[ids[3]*3],rest[ids[3]*3+1],z,0.046,0.038,n(650),ids[2],ids[3],kind);
    capsule(rest[ids[3]*3],rest[ids[3]*3+1],z,rest[ids[4]*3],rest[ids[4]*3+1],z,0.038,0.034,n(500),ids[3],ids[4],kind);
    paw(rest[ids[4]*3]+0.02,0.032,z,ids[4],near);
  }
  function paw(x,y,z,bone,near){
    ellipsoid(x,y,z,0.055,0.028,0.040,n(280),bone,null,near?'body':'inner',true);
    for(var k=-1;k<=1;k++){
      ellipsoid(x+0.045,y-0.004,z+k*0.022,0.022,0.016,0.014,n(70),bone,null,'toe',true);
    }
  }
  frontLeg([B.FNs,B.FNu,B.FNf,B.FNp],0.115,true);
  frontLeg([B.FFs,B.FFu,B.FFf,B.FFp],-0.115,false);
  rearLeg([B.RNh,B.RNt,B.RNs,B.RNk,B.RNp],0.125,true);
  rearLeg([B.RFh,B.RFt,B.RFs,B.RFk,B.RFp],-0.125,false);

  /* tail */
  for(var s=0;s<7;s++){
    var a=tailRest[s],b=tailRest[s+1];
    var r0=0.055*(1-s*0.08),r1=0.050*(1-s*0.09);
    capsule(a[0],a[1],a[2],b[0],b[1],b[2],r0,r1,n(520),B.tail0+s,s<6?B.tail0+s+1:B.tail0+s,'tail');
  }
  return P.length/3;
}

var mobile=innerWidth<=820;
var COUNT=buildCloud(!mobile);

/* ---------------- GL ---------------- */
var VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec2 aB;
layout(location=3) in float aW;
layout(location=4) in vec3 aC;
layout(location=5) in float aS;
layout(location=6) in float aD;
uniform mat4 uBone[34];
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
  int b0=int(aB.x+0.5),b1=int(aB.y+0.5);
  vec3 p0=(uBone[b0]*vec4(aP,1.)).xyz;
  vec3 p1=(uBone[b1]*vec4(aP,1.)).xyz;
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
  gl_Position=vec4(sx/uView.x*2.-1.,1.-syy/uView.y*2.,0.,1.);
  float rim=pow(1.-abs(nz),2.2);
  float lit=clamp(nx*-0.28+n.y*0.62+nz*0.62,0.,1.);
  vec3 col=aC*(0.42+0.78*lit)+vec3(0.25,0.75,1.)*rim*0.35;
  float tw=1.+0.10*sin(uTime*(1.6+2.2*aD)+aD*40.);
  col*=tw;
  col+=vec3(0.15,0.55,1.)*uFlare*(0.35+0.65*rim);
  float depthFade=mix(0.72,1.0,smoothstep(-0.35,0.25,z2));
  vC=col;
  vA=uAlpha*depthFade;
  gl_PointSize=clamp(uPx*aS*(1.15+0.25*rim),1.2,uPx*3.2);
}`;
var FS=`#version 300 es
precision mediump float;in vec3 vC;in float vA;out vec4 o;
void main(){
  vec2 d=gl_PointCoord-.5;float r=length(d);
  float a=vA*smoothstep(.5,.16,r);
  if(a<0.01)discard;
  o=vec4(vC*a,a*.72);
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

var vao=gl.createVertexArray();gl.bindVertexArray(vao);
function attr(loc,data,size,type,norm){
  var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  gl.vertexAttribPointer(loc,size,type,!!norm,0,0);gl.enableVertexAttribArray(loc);
}
attr(0,new Float32Array(P),3,gl.FLOAT);
attr(1,new Float32Array(Nn),3,gl.FLOAT);
var bones=new Float32Array(COUNT*2);
for(var bi=0;bi<COUNT;bi++){bones[bi*2]=B0[bi];bones[bi*2+1]=B1[bi]}
attr(2,bones,2,gl.FLOAT);
attr(3,new Float32Array(BW),1,gl.FLOAT);
attr(4,new Float32Array(COL),3,gl.FLOAT);
attr(5,new Float32Array(SZ),1,gl.FLOAT);
attr(6,new Float32Array(SD),1,gl.FLOAT);
gl.bindVertexArray(null);
gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.DEPTH_TEST);

var W=1,H=1,dpr=1;
function resize(){
  mobile=innerWidth<=820;
  dpr=Math.min(devicePixelRatio||1,mobile?1.5:2);
  W=innerWidth;H=innerHeight;
  cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
  gl.viewport(0,0,cv.width,cv.height);
}
addEventListener('resize',resize);resize();

/* ---------------- pose / IK ---------------- */
var pose={
  rootY:0.78,pitch:0,lie:0,sit:0,
  headYaw:0,headPitch:0,jaw:0,ear:0,
  tailAmp:0.12,tailSpd:1.6,tailCurl:0,whip:0,
  breath:0
};
var feet=[
  {x:0.46,y:0.04,lift:0},
  {x:0.40,y:0.04,lift:0},
  {x:-0.46,y:0.04,lift:0},
  {x:-0.52,y:0.04,lift:0}
];

function angOf(x,y){return Math.atan2(y,x)}
function setBoneDir(i,child,dx,dy){
  var rx=rest[child*3]-rest[i*3],ry=rest[child*3+1]-rest[i*3+1];
  var a=angOf(dx,dy)-angOf(rx,ry);
  qsetEuler(i,0,a);
}

function fabrik(pts,target){
  var n=pts.length-1;
  var lens=[];
  for(var i=0;i<n;i++)lens.push(Math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]));
  var root=[pts[0][0],pts[0][1]];
  for(var it=0;it<6;it++){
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
    var tgt=[feet[L].x-rest[B.pelvis*3],feet[L].y+feet[L].lift];
    /* keep bend: seed mid joints from current fk which starts from rest-ish local rots reset before fk? */
    fabrik(pts,tgt);
    for(var c=1;c<pts.length-1;c++){if(pts[c][1]<0.045)pts[c][1]=0.045;}
    if(pts[pts.length-1][1]<0.03)pts[pts.length-1][1]=0.03;
    for(var k=0;k<ids.length-1;k++){
      var par=parent[ids[k]];
      var pAng=2*Math.atan2(wq[par*4+2],wq[par*4+3]);
      var rx=rest[ids[k+1]*3]-rest[ids[k]*3],ry=rest[ids[k+1]*3+1]-rest[ids[k]*3+1];
      var want=Math.atan2(pts[k+1][1]-pts[k][1],pts[k+1][0]-pts[k][0])-Math.atan2(ry,rx);
      qsetEuler(ids[k],0,want-pAng);
      fk(wp[0],wp[1],wp[2]);
    }
    qid(ids[ids.length-1]);
  }
}

var time=0;
function applyPose(dt){
  for(var i=0;i<NB;i++)qid(i);
  var lie=pose.lie,sit=pose.sit;
  qsetEuler(B.pelvis,0,pose.pitch+lie*0.18-sit*0.35);
  qsetEuler(B.lumbar,0,-lie*0.08+sit*0.12+Math.sin(time*1.4)*0.012);
  qsetEuler(B.rib,0,-lie*0.04);
  qsetEuler(B.chest,0,lie*0.06-sit*0.08);
  qsetEuler(B.neck,0,pose.headPitch*0.35+lie*0.15);
  qsetEuler(B.head,pose.headYaw,pose.headPitch);
  qsetEuler(B.jaw,0,-pose.jaw*0.55);
  qsetEuler(B.earN,0,-pose.ear*0.7+Math.sin(time*2.3)*0.04);
  qsetEuler(B.earF,0,-pose.ear*0.7+Math.sin(time*2.1+1)*0.04);
  for(var t=0;t<7;t++){
    var ph=time*pose.tailSpd-t*0.72;
    var amp=pose.tailAmp*(0.45+t*0.12);
    var flick=t>4?Math.sin(time*3.4+t)*0.08:0;
    var whip=pose.whip*Math.sin(time*14-t*0.9)*(0.15+t*0.08);
    var a=Math.sin(ph)*amp+flick+whip+pose.tailCurl*(t<3?0.08:-0.16);
    qsetEuler(B.tail0+t,Math.sin(ph*0.6)*0.08,a);
  }
  var rootY=pose.rootY+Math.sin(time*1.5)*0.008*(1-lie);
  fk(0,rootY,0);
  solveLegs();
  fk(0,rootY,0);
  /* second pass so child bones follow solved parents; legs already local */
  buildSkin();
}

/* ---------------- behavior ---------------- */
var state='intro';
var stateT=0;
var face=1;
var px=-200, py=0; /* screen position of pelvis, ground is py */
var ground=0;
var scale=120;
var walkPhase=0;
var speed=0;
var targetX=0,targetGround=0;
var action='walk';
var lookT=0;
var reactKind=0;
var clickX=0;
var perch=null;
var introStep=0;
var pageKey=document.body.dataset.page||'';
var alpha=1;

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
  var base=mobile?78:128;
  if(tr&&document.body.dataset.page==='home'){
    base=Math.max(mobile?58:90,Math.min(base,tr.width/ (mobile?4.6:5.4)));
  }else{
    base=mobile?70:112;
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
  var onTop=r.top>scale*1.15;
  targetGround=onTop?r.top+4:Math.min(innerHeight-8,r.bottom+scale*0.15);
  var span=Math.max(20,r.width-scale*0.8);
  targetX=r.left+scale*0.7+Math.random()*span;
  targetX=Math.max(scale*1.1,Math.min(innerWidth-scale*1.1,targetX));
}

function setFeetStand(){
  feet[0].x=0.46;feet[0].y=0.045;feet[0].lift=0;
  feet[1].x=0.38;feet[1].y=0.045;feet[1].lift=0;
  feet[2].x=-0.46;feet[2].y=0.04;feet[2].lift=0;
  feet[3].x=-0.54;feet[3].y=0.04;feet[3].lift=0;
}
function setFeetLie(ext){
  feet[0].x=0.42+ext*0.78;feet[0].y=0.05;feet[0].lift=0;
  feet[1].x=0.55;feet[1].y=0.05;feet[1].lift=0;
  feet[2].x=-0.78;feet[2].y=0.06;feet[2].lift=0;
  feet[3].x=-0.70;feet[3].y=0.06;feet[3].lift=0;
}
function setFeetSit(){
  feet[0].x=0.42;feet[0].y=0.045;
  feet[1].x=0.36;feet[1].y=0.045;
  feet[2].x=-0.22;feet[2].y=0.05;
  feet[3].x=-0.16;feet[3].y=0.05;
}

function gait(dt,moving){
  if(!moving){setFeetStand();return}
  walkPhase=(walkPhase+dt*1.35)%1;
  var stride=0.34;
  for(var i=0;i<4;i++){
    var ph=(walkPhase+LEGS[i].phase)%1;
    var base=LEGS[i].front?0.42:-0.50;
    if(ph<0.62){
      var u=ph/0.62;
      feet[i].x=base+stride*(0.5-u);
      feet[i].lift=0;
    }else{
      var v=(ph-0.62)/0.38;
      var s=v*v*(3-2*v);
      feet[i].x=base+stride*(-0.5+s);
      feet[i].lift=Math.sin(v*Math.PI)*0.10;
    }
  }
  pose.rootY=0.76+Math.sin(walkPhase*Math.PI*2)*0.012;
}

function enter(next){state=next;stateT=0}

function updateBehavior(dt){
  stateT+=dt;
  placeScale();
  pose.breath=Math.sin(time*1.6);
  pose.whip+=(0-pose.whip)*Math.min(1,dt*2);
  pose.tailAmp+=(0.14-pose.tailAmp)*Math.min(1,dt*1.5);
  pose.tailSpd+=(1.5-pose.tailSpd)*Math.min(1,dt);
  pose.ear+=(0-pose.ear)*Math.min(1,dt*3);

  var menu=document.getElementById('menu');
  if(menu&&menu.open&&cv.parentElement!==menu)menu.appendChild(cv);
  if((!menu||!menu.open)&&cv.parentElement!==document.body)document.body.appendChild(cv);

  if(state==='react'){
    var k=stateT;
    pose.lie+=(0-pose.lie)*Math.min(1,dt*4);
    pose.sit+=(0-pose.sit)*Math.min(1,dt*4);
    setFeetStand();
    var toward=clickX<px?-1:1;
    pose.headYaw+=(toward*0.55-pose.headYaw)*Math.min(1,dt*8);
    if(reactKind===0){
      pose.headYaw+=Math.sin(k*28)*0.35;
      pose.headPitch=Math.sin(k*22)*0.12;
      pose.jaw=0.15;
      pose.ear=0.4;
    }else{
      pose.jaw=Math.min(1,k*4)*(0.75+0.2*Math.sin(k*18));
      pose.ear=1;
      pose.headPitch=-0.15;
      pose.whip=1;
      pose.tailAmp=0.35;pose.tailSpd=6;
    }
    if(k>1.6){pose.jaw=0;pose.headPitch=0;enter(introStep<5?'intro':'explore');}
    return;
  }

  if(state==='intro'){
    var tr=titleRect();
    if(!tr){tr={top:innerHeight*0.45,left:innerWidth*0.08,right:innerWidth*0.6,width:innerWidth*0.5}}
    var top=tr.top+2;
    if(introStep===0){
      face=1;
      px=-scale*1.6;
      ground=top;
      introStep=1;
      targetX=tr.left+scale*1.15;
    }
    if(introStep===1){
      ground+=(top-ground)*Math.min(1,dt*4);
      px+=dt*scale*1.15;
      gait(dt,true);
      pose.lie=0;pose.headPitch=0.02;
      if(px>=targetX){introStep=2;targetX=tr.left+tr.width*0.55}
    }else if(introStep===2){
      ground+=(top-ground)*Math.min(1,dt*4);
      px+=dt*scale*0.95;
      gait(dt,true);
      if(px>=Math.min(targetX,tr.right-scale*0.8)){introStep=3;stateT=0}
    }else if(introStep===3){
      gait(dt,false);
      pose.lie=Math.min(1,stateT/1.1);
      pose.rootY=0.76-pose.lie*0.42;
      setFeetLie(Math.min(1,stateT/1.1));
      pose.tailCurl=pose.lie;
      if(stateT>1.2){introStep=4;stateT=0}
    }else if(introStep===4){
      pose.lie=1;pose.rootY=0.34;
      setFeetLie(1);
      pose.headYaw=Math.sin(stateT*0.9)*0.55;
      pose.headPitch=Math.sin(stateT*1.3)*0.12;
      pose.tailAmp=0.18;
      if(stateT>4.2){introStep=5;stateT=0}
    }else if(introStep===5){
      pose.lie=Math.max(0,1-stateT/0.9);
      pose.rootY=0.34+(1-pose.lie)*0.42;
      if(pose.lie>0.2)setFeetLie(pose.lie);else gait(dt,false);
      if(stateT>1.0){introStep=6;stateT=0}
    }else if(introStep===6){
      gait(dt,false);
      pose.lie=0;pose.rootY=0.74;
      pose.headPitch=0.55+Math.sin(stateT*6)*0.06;
      pose.headYaw=Math.sin(stateT*1.4)*0.2;
      if(stateT>2.4){introStep=7;pose.headPitch=0;enter('explore');chooseTarget();action='walk'}
    }
    py=ground;
    return;
  }

  /* explore */
  if(perch&&!visible(perch)&&stateT>0.4){chooseTarget();action='walk'}
  if(perch){
    var rr=perch.getBoundingClientRect();
    var onTop=rr.top>scale*1.15;
    targetGround=onTop?rr.top+4:Math.min(innerHeight-8,rr.bottom+scale*0.12);
    if(action!=='walk'){
      targetX=Math.max(scale*1.0,Math.min(innerWidth-scale*1.0,targetX));
    }
  }
  if(action==='walk'){
    var dx=targetX-px;
    if(Math.abs(dx)>6){
      face=dx>0?1:-1;
      var sp=scale*1.05;
      px+=Math.sign(dx)*Math.min(Math.abs(dx),sp*dt);
      ground+=(targetGround-ground)*Math.min(1,dt*2.2);
      gait(dt,true);
      pose.lie+=(0-pose.lie)*Math.min(1,dt*5);
      pose.sit+=(0-pose.sit)*Math.min(1,dt*5);
      pose.rootY=0.76;
      pose.headPitch=0.05;
    }else{
      var pick=Math.random();
      action=pick<0.34?'sit':pick<0.62?'lie':'reach';
      stateT=0;
      gait(dt,false);
    }
  }else{
    ground+=(targetGround-ground)*Math.min(1,dt*3);
    if(action==='sit'){
      pose.sit=Math.min(1,pose.sit+dt*1.6);
      pose.lie+=(0-pose.lie)*Math.min(1,dt*3);
      pose.rootY=0.62;
      setFeetSit();
      pose.headYaw=Math.sin(stateT*0.8)*0.4;
    }else if(action==='lie'){
      pose.lie=Math.min(1,pose.lie+dt*1.4);
      pose.rootY=0.76-pose.lie*0.42;
      setFeetLie(pose.lie);
      pose.headYaw=Math.sin(stateT*0.7)*0.45;
    }else{
      pose.sit+=(0-pose.sit)*Math.min(1,dt*3);
      pose.lie+=(0-pose.lie)*Math.min(1,dt*3);
      pose.rootY=0.74;
      setFeetStand();
      feet[0].x=0.46+Math.min(1,stateT)*0.28;
      feet[0].lift=0.16+Math.sin(stateT*3)*0.04;
      pose.headPitch=0.25;
      pose.headYaw=0.15*face;
    }
    if(stateT>3.6+Math.random()*0.2){
      chooseTarget();action='walk';stateT=0;
    }
  }
  py=ground;
}

/* page changes inside the SPA keep this script alive */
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

/* click / tap */
function hitPanther(x,y){
  var minx=1e9,miny=1e9,maxx=-1e9,maxy=-1e9;
  var yaw=0.32,cy=Math.cos(yaw),sy=Math.sin(yaw);
  for(var i=0;i<NB;i++){
    var x2=wp[i*3]*cy+wp[i*3+2]*sy;
    var sx=px+face*x2*scale;
    var syy=py-wp[i*3+1]*scale;
    if(sx<minx)minx=sx;if(sx>maxx)maxx=sx;if(syy<miny)miny=syy;if(syy>maxy)maxy=syy;
  }
  var pad=scale*0.22;
  return x>=minx-pad&&x<=maxx+pad&&y>=miny-pad&&y<=maxy+pad;
}
addEventListener('pointerdown',function(e){
  if(e.button)return;
  var t=e.target;
  if(t&&t.closest&&t.closest('a,button,input,textarea,select,label,summary'))return;
  if(!hitPanther(e.clientX,e.clientY))return;
  clickX=e.clientX;
  reactKind=reactKind?0:1;
  if(Math.random()<0.35)reactKind=reactKind?0:1;
  enter('react');
},{passive:true});

/* ---------------- frame ---------------- */
var last=performance.now(),run=0;
function frame(now){
  run=0;
  if(document.hidden)return;
  var dt=Math.min(0.05,(now-last)/1000||0.016);last=now;
  if(!REDUCED)time+=dt;
  updateBehavior(REDUCED?0:dt);
  if(REDUCED&&state==='intro'&&introStep<4){
    var tr=titleRect();
    if(tr){px=tr.left+tr.width*0.5;ground=tr.top+2;py=ground}
    pose.lie=1;pose.rootY=0.34;setFeetLie(1);introStep=4;
  }
  var topNeed=scale*1.55, sideNeed=scale*1.7;
  if(ground<topNeed)ground=topNeed;
  if(ground>H-4)ground=H-4;
  px=Math.max(-scale*2.6,Math.min(W+scale*1.4,px));
  py=ground;
  applyPose(dt);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(prog);gl.bindVertexArray(vao);
  gl.uniformMatrix4fv(U.uBone,false,skin);
  gl.uniform2f(U.uView,W,H);
  gl.uniform2f(U.uOrg,px,py);
  gl.uniform1f(U.uScale,scale);
  gl.uniform1f(U.uFace,face);
  gl.uniform1f(U.uYaw,0.32);
  gl.uniform1f(U.uPx,Math.max(1.15,scale/105)*dpr);
  gl.uniform1f(U.uTime,time);
  gl.uniform1f(U.uFlare,state==='react'?Math.max(0,1-stateT/1.6):0);
  gl.uniform1f(U.uAlpha,alpha);
  gl.drawArrays(gl.POINTS,0,COUNT);
  run=requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange',function(){last=performance.now();if(!run&&!document.hidden)run=requestAnimationFrame(frame)});
run=requestAnimationFrame(frame);

window.Panther={
  info:function(){return {state:state,introStep:introStep,action:action,px:px,py:py,scale:scale,face:face,count:COUNT,lie:pose.lie,jaw:pose.jaw,page:document.body.dataset.page}},
  bones:function(){return Array.from(wp)}
};
})();
