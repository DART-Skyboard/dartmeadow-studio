/* The DART Meadow Studio hummingbird, for other pages.
     <script src="https://dartmeadow.studio/bird.js" defer></script>
   It flies around the page and links to the studio. It never blocks what is underneath: it only accepts a tap while it
   hovers over an empty spot. Add <a data-dm-studio href="https://dartmeadow.studio/">DART Meadow Studio</a> anywhere to get
   the studio card; the bird comes to it when it is on screen.
   Or mark a still picture of the bird with data-dm-nest: the bird takes its place, flies off around the page and comes back. Optional on the script tag: data-wait="#selector" (stay away
   while that element is showing). Built by tools/build.py from tools/bird.src.js; edit that file, not bird.js. */
(function(){
'use strict';
if(window.__dmBird)return;window.__dmBird=true;
var me=document.currentScript,ORIGIN=new URL(me&&me.src||'https://dartmeadow.studio/',location.href).origin,URL_='https://dartmeadow.studio/',WAIT=me&&me.dataset.wait;
var still=matchMedia('(prefers-reduced-motion:reduce)').matches,small=innerWidth<=820;

/* ---------- card ---------- */
var css=`
@font-face{font-family:"DMS Anybody";src:url(${ORIGIN}/fonts/anybody.woff2) format("woff2");font-weight:100 900;font-stretch:50% 150%;font-display:swap}
@font-face{font-family:"DMS Sans";src:url(${ORIGIN}/fonts/instrument-sans.woff2) format("woff2");font-weight:400 700;font-display:swap}
a.dms-card{--c:clamp(18px,3.4vw,44px);position:relative;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:center;box-sizing:border-box;width:100%;max-width:1200px;min-height:min(400px,60vw);margin:0 auto;padding:calc(var(--c) + 14px) clamp(22px,4.5vw,64px);background:#000;color:#F1EFFF!important;text-align:left;text-decoration:none!important;font:500 17px/1.45 "DMS Sans",system-ui,sans-serif;letter-spacing:0;text-transform:none;clip-path:polygon(0 var(--c),100% 0,100% calc(100% - var(--c)),0 100%);isolation:isolate}
a.dms-card::before,a.dms-card::after{content:"";position:absolute;z-index:1;left:0;right:0;height:calc(var(--c) + 5px);background:linear-gradient(90deg,#2F19F0,#9E1FEB 22%,#FA2175 46%,#FA2124 60%,#FF7A05 76%,#0A99FF);pointer-events:none}
a.dms-card::before{top:0;clip-path:polygon(0 var(--c),100% 0,100% 4px,0 100%)}
a.dms-card::after{bottom:0;clip-path:polygon(0 100%,100% 5px,100% 0,0 calc(100% - 4px))}
.dms-card .dms-t{display:block;font:850 clamp(34px,6vw,76px)/.88 "DMS Anybody","Arial Black",sans-serif;font-stretch:112%;letter-spacing:-.025em;color:#F1EFFF;text-shadow:none;transition:font-stretch .45s cubic-bezier(.2,.8,.2,1)}
.dms-card .dms-t span{display:block}
.dms-card .dms-p{display:block;margin:16px 0 20px;max-width:24em;color:#C9C5E6}
.dms-card .dms-b{display:inline-flex;align-items:center;min-height:50px;padding:0 34px 0 22px;background:#FF3D8F;color:#1A0010;font-weight:650;clip-path:polygon(0 0,100% 0,calc(100% - 17px) 100%,0 100%);transition:padding .25s cubic-bezier(.2,.8,.2,1)}
.dms-card:hover .dms-t{font-stretch:128%}.dms-card:hover .dms-b{padding-right:50px}
a.dms-card:focus-visible{outline:4px solid #FF3D8F;outline-offset:-10px}
.dms-perch{position:relative;align-self:stretch;min-height:250px}
.dms-perch img{position:absolute;inset:0;margin:auto;width:auto;height:100%;max-width:100%;object-fit:contain}
@media(max-width:700px){a.dms-card{grid-template-columns:minmax(0,1fr);padding-top:calc(var(--c) + 6px)}.dms-perch{order:-1;min-height:270px}.dms-card .dms-t{font-size:clamp(38px,13vw,60px);font-stretch:100%}}
#dms-bird{position:fixed;left:0;top:0;width:0;height:0;z-index:90;pointer-events:none}
#dms-bird .f{position:absolute;left:0;top:0;will-change:transform}
#dms-bird canvas{position:absolute;pointer-events:none;display:block}
#dms-bird .hit{position:absolute;left:-46px;top:-34px;width:92px;height:128px;border-radius:40px;pointer-events:none;outline-offset:2px}
#dms-bird .hit.on{pointer-events:auto;cursor:pointer}
#dms-bird .hit:focus-visible{outline:3px solid #FF3D8F}
#dms-bird .tag{position:absolute;top:-24px;display:flex;align-items:center;box-sizing:border-box;height:44px;white-space:nowrap;border:1.5px solid rgba(255,255,255,.42);border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.03) 55%),rgba(10,18,38,.66);-webkit-backdrop-filter:blur(12px) saturate(1.3);backdrop-filter:blur(12px) saturate(1.3);box-shadow:0 6px 22px rgba(4,8,24,.28);font:700 10.5px/1 "Orbitron",system-ui,-apple-system,sans-serif;letter-spacing:.14em;text-transform:uppercase;text-shadow:0 1px 3px rgba(0,0,0,.55);opacity:0;visibility:hidden;transition:opacity .35s,visibility .35s}
#dms-bird .tag.on{opacity:1;visibility:visible;pointer-events:auto}
#dms-bird .tag a{display:flex;align-items:center;gap:9px;height:100%;padding:0 4px 0 15px;color:#fff;text-decoration:none}
#dms-bird .tag a::before{content:"";width:7px;height:7px;border-radius:50%;background:linear-gradient(135deg,#FF7A05,#FA2175 55%,#0A99FF)}
#dms-bird .tag button{width:40px;height:100%;border:0;background:none;color:rgba(255,255,255,.8);font:400 19px/1 system-ui,sans-serif;letter-spacing:0;cursor:pointer;padding:0 4px 0 0;margin:0;text-shadow:inherit}
#dms-bird .tag:hover{border-color:rgba(255,255,255,.75)}#dms-bird .tag button:hover{color:#fff}
#dms-bird .tag :focus-visible{outline:2px solid #fff;outline-offset:-4px;border-radius:999px}
img[data-dm-nest]{transition:opacity .5s}
@media(prefers-reduced-motion:reduce){.dms-card *{transition:none!important}}`;
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
var card=document.querySelector('a[data-dm-studio]'),perch=null,nest=document.querySelector('img[data-dm-nest]');
function still_(){if(nest)nest.style.opacity='';if(perch&&!perch.firstChild){var i=new Image();i.src=ORIGIN+'/img/app-512.png?v=29';i.alt='';perch.appendChild(i)}}
if(card){card.className='dms-card';card.removeAttribute('style');
  card.innerHTML='<span><span class="dms-t"><span>DART Meadow</span> <span>Studio</span></span><span class="dms-p">Film and game productions, and the tools to make them.</span><span class="dms-b">Enter the studio</span></span><span class="dms-perch" aria-hidden="true"></span>';
  perch=card.querySelector('.dms-perch')}
var off=false;try{off=sessionStorage.getItem('dmsBird')==='off'}catch(e){}
if(still||off){still_();return}

/* ---------- drawing ---------- */
var VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP;layout(location=1) in vec2 aV;layout(location=2) in vec3 aN;
uniform float uT,uPx,uBeat,uBlur,uFan,uS;uniform vec4 uSway;uniform mat3 uR;
out vec3 vC;out float vA;
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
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

void main(){
  float r=h(float(gl_VertexID)*.731+.1),fast;vec3 n=aN+1e-5,p=uR*bird(aP*3.,aV,r*97.,n,fast)*uS+vec3(0.,1.12,0.);
  n=normalize(uR*n);float a,d=clamp(dot(n,normalize(vec3(-.45,.62,.64))),0.,1.);
  vC=birdTint(n,aV,aP*3.,aN,fast,d,pow(1.-abs(n.z),2.),a)*1.2;
  float w=6.5-p.z,b=1.+abs(p.z)*.55;gl_Position=vec4(p.x*2.6,p.y*2.6,0.,w);
  gl_PointSize=min(uPx*(.75+.5*r)*b*6./w,uPx*6.);vA=a/pow(b,1.5);
}`;
var FS=`#version 300 es
precision mediump float;in vec3 vC;in float vA;out vec4 o;
void main(){float a=vA*smoothstep(.5,.3,length(gl_PointCoord-.5));o=vec4(vC*a,a*.8);}`;
var S=small?230:340,N=small?20000:26000,dpr=Math.min(devicePixelRatio||1,small?2:1.75);
var root=document.createElement('div');root.id='dms-bird';
root.innerHTML='<div class="f"><canvas aria-hidden="true"></canvas><a class="hit" href="'+URL_+'" aria-label="Visit DART Meadow Studio"></a><div class="tag"><a href="'+URL_+'" tabindex="-1">Visit DART Meadow Studio</a><button type="button" aria-label="Hide the bird">&times;</button></div></div>';
var fr=root.firstChild,cv=fr.children[0],hit=fr.children[1],tag=fr.children[2];
cv.width=cv.height=S*dpr;cv.style.cssText='width:'+S+'px;height:'+S+'px;left:'+(-S/2)+'px;top:'+(-S*.32)+'px';
var gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false});if(!gl){still_();return}
var pr=gl.createProgram();
try{[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]].forEach(function(x){var o=gl.createShader(x[0]);gl.shaderSource(o,x[1]);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);gl.attachShader(pr,o)});gl.linkProgram(pr)}catch(e){console.warn('studio bird',e);still_();return}
gl.useProgram(pr);var U={};['uT','uPx','uBeat','uBlur','uFan','uS','uSway','uR'].forEach(function(k){U[k]=gl.getUniformLocation(pr,k)});
gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.viewport(0,0,cv.width,cv.height);gl.uniform1f(U.uBlur,3.4);
cv.addEventListener('webglcontextlost',function(){dead=true;root.remove();still_()});

/* ---------- flight ---------- */
/* positions are the bird's chest, in screen pixels */
var dead=false,x=-160,y=innerHeight*.35,vx=0,vy=0,cx=x,cy=y,tx=x,ty=y,sc=.7,yaw=.7,vyaw=0,tyaw=.7,bx=0,bz=0,vbx=0,vbz=0,qx=0,qz=0,vqx=0,vqz=0,fan=0,roll=0,beat=0,t=0;
var wait=0,free=false,atCard=false,home=false,trips=0,nestS=.6,sip=0,visits=0,tagT=0,over=false,scrolling=0,calm=0;
var BUSY='a,button,input,select,textarea,label,video[controls],iframe,canvas,summary,[onclick],[role=button],[tabindex="0"]';
function isFree(px,py){
  for(var i=0;i<5;i++){var e=document.elementFromPoint(px+[0,-38,38,-38,38][i],py+[20,-20,-20,80,80][i]);
    if(!e)return false;if(root.contains(e))continue;var b=e.closest(BUSY);
    if(b&&b.href!==URL_){var r=b.getBoundingClientRect();if(r.width*r.height<innerWidth*innerHeight*.6)return false}}
  return true;
}
function busyText(px,py){var e=document.elementFromPoint(px,py+20);return e&&/^(P|H\d|SPAN|LI|IMG|STRONG|EM)$/.test(e.tagName)?1:0}
function perchAt(){if(!perch||!perch.isConnected)return null;var r=perch.getBoundingClientRect();if(!r.width)return null;var m=r.top+r.height/2;return m>innerHeight*.1&&m<innerHeight*.94?{x:r.left+r.width/2,y:r.top+r.height*.5-S*.14}:null}
/* the nest: rest there, leave for a few stops around the page, return */
function nestAt(){if(!nest)return null;var r=nest.getBoundingClientRect();if(!r.width||r.top<40||r.bottom>innerHeight-10)return null;nestS=Math.max(.42,Math.min(1,r.height*1.18/S));return {x:r.left+r.width/2,y:r.top+r.height*.33}}
function roam(){
  var nc=nest&&nest.parentElement.getBoundingClientRect(),best=null,bs=-1e9,mx=Math.min(110,innerWidth*.2);
  for(var i=0;i<26;i++){
    var px=mx+Math.random()*(innerWidth-2*mx),py=90+Math.random()*(innerHeight-270);
    var far=Math.hypot(px-x,py-y),edge=Math.abs(px/innerWidth-.5)*2,s=(isFree(px,py)?6:0)-busyText(px,py)*2+edge*1.6+Math.min(far/500,1)*1.5+Math.random();
    if(nc&&trips!==1&&py>nc.top-70&&py<nc.bottom+40)s-=9; /* really leave the card; only the last stop may be near it */
    if(s>bs){bs=s;best=[px,py]}
  }
  tx=best[0];ty=best[1];wait=3.2+Math.random()*3.6;sip=0;
}
function setHit(on){hit.classList.toggle('on',on);if(!on&&!over)showTag(false)}
function showTag(on){tag.classList.toggle('on',on);if(on){var w=tag.offsetWidth,l=x>innerWidth/2?-50-w:50,out=x+l<8||x+l+w>innerWidth-8;if(out)l=Math.max(8-x,Math.min(innerWidth-8-w-x,-w/2));tag.style.left=l+'px';tag.style.top=out?(y>innerHeight-190?'-92px':'104px'):'-24px'}}
var last=0,slow=0,cnt=0,acc=0,run=0,ready=false,awake=false;
function blocked(){if(!WAIT)return false;var e=document.querySelector(WAIT);return !!e&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'}
function step(dt){
  t+=dt;var pc=perchAt();
  if(pc){ /* at the studio card: hover over its perch, feed, shift a little */
    if(!atCard){atCard=true;ox=oy=0;wait=1.8;setHit(false)}
    if((wait-=dt)<0){if(Math.random()<.4)sip=1.8;else{ox=(Math.random()-.5)*S*.42;oy=(Math.random()-.5)*S*.16;tyaw=Math.random()<.3?-tyaw:tyaw}wait=1.6+Math.random()*2.4}
    tx=pc.x+ox;ty=pc.y+oy;
  }else if(nest&&(pc=nestAt())&&trips<=0&&(home||wait<=0)){
    if(!home){home=true;wait=4+Math.random()*2.5;setHit(false);free=false}
    tx=pc.x;ty=pc.y;
    if(Math.hypot(x-tx,y-ty)<30&&(wait-=dt)<0){home=false;trips=3+(Math.random()*2|0);wait=0}
  }else{
    if(home){home=false;wait=0}
    if(atCard){atCard=false;wait=0}
    if(!over&&(wait-=dt)<0&&!(trips<=0&&nestAt())){setHit(false);free=false;roam();visits++;if(--trips<0)trips=0}
  }
  if(sip>0)sip-=dt;
  /* a carrot runs ahead at a flyable speed and the bird chases it on a spring */
  var dx=tx-cx,dy=ty-cy,L=Math.hypot(dx,dy),mv=Math.min(L,(small?760:1150)*dt*(.35+Math.min(1,L/220)));if(L>.01){cx+=dx/L*mv;cy+=dy/L*mv}
  var u=S/4.9,stab=sip>0?Math.max(0,Math.sin(sip*9.5))*.2*u:0,gx=cx+Math.sin(yaw)*stab,gy=cy+Math.sin(t*1.7)*3,n=Math.max(1,Math.ceil(dt/.009)),h=dt/n;
  if(Math.abs(vx)>170)tyaw=vx>0?.85:-.85;
  for(var i=0;i<n;i++){
    var ax=150*(gx-x)-20*vx,ay=150*(gy-y)-20*vy;vx+=ax*h;vy+=ay*h;x+=vx*h;y+=vy*h;
    vyaw+=(110*(tyaw-yaw)-16*vyaw)*h;yaw+=vyaw*h;
    var c=Math.cos(yaw),s=Math.sin(yaw),lx=ax/u*c+vx/u*2.2*c,lz=ax/u*s+vx/u*2.2*s;
    vbx+=(-80*bx-8*vbx-lx*.8-vyaw)*h;bx+=vbx*h;vbz+=(-80*bz-8*vbz-lz*.8-Math.abs(ay/u)*.08)*h;bz+=vbz*h;
    vqx+=(48*(bx-qx)-5.5*vqx)*h;qx+=vqx*h;vqz+=(48*(bz-qz)-5.5*vqz)*h;qz+=vqz*h;
  }
  var v=Math.hypot(vx,vy)/u,e=Math.min(1,(Math.abs(bx)+Math.abs(bz))*1.3);
  fan+=(e-fan)*(1-Math.exp(-dt*(e>fan?16:3)));roll+=(Math.max(-.55,Math.min(.55,-vx/u*.05))-roll)*(1-Math.exp(-dt*10));
  sc+=((atCard?1:home?nestS:.68)-sc)*(1-Math.exp(-dt*3));beat=(beat+dt*6.2832*(13.7+Math.min(5,v*.6)))%6283.2;
  scrolling-=dt;calm-=dt;
  /* only take taps while hovering over an empty spot */
  if(!atCard&&!home&&v<1&&L<6&&scrolling<0&&!free&&calm<0){calm=.4;free=isFree(x,y);if(free){setHit(true);if(visits%3===1||visits<2){showTag(true);tagT=3.4}}else if(wait>.8&&!(nest&&trips>0))wait=.8}
  if(tagT>0&&(tagT-=dt)<=0&&!over)showTag(false);
}
var ox=0,oy=0;
function rot(y,x,z){var cy=Math.cos(y),sy=Math.sin(y),cx=Math.cos(x),sx=Math.sin(x),cz=Math.cos(z),sz=Math.sin(z);return [cz*cy-sz*sx*sy,sz*cy+cz*sx*sy,-cx*sy,-sz*cx,cz*cx,sx,cz*sy+sz*sx*cy,sz*sy-cz*sx*cy,cx*cy]}
var L_=function(v,m){return Math.max(-m,Math.min(m,v))};
function frame(now){
  run=0;if(dead||document.hidden)return;
  var raw=now-last,dt=Math.min(.05,raw/1000||.016);last=now;
  if(!awake){if(blocked()){setTimeout(kick,500);return}awake=true;root.style.display='';if(nest){var q=nestAt();if(q){x=cx=q.x;y=cy=q.y;sc=nestS}nest.style.opacity=0}}
  else if((cnt&15)===0&&blocked()){awake=false;root.style.display='none';if(nest)nest.style.opacity='';setTimeout(kick,500);cnt++;return}
  step(dt);
  fr.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
  gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1f(U.uT,t);gl.uniform1f(U.uPx,dpr*S/340*(small?1.9:1.55)*Math.sqrt(26000/N)*(.55+.45*sc));gl.uniform1f(U.uBeat,beat);gl.uniform1f(U.uFan,fan);gl.uniform1f(U.uS,sc);
  gl.uniform4f(U.uSway,L_(bx,.55),L_(bz,.5),L_(qx,.8),L_(qz,.7));gl.uniformMatrix3fv(U.uR,false,rot(yaw,.14,roll));gl.drawArrays(gl.POINTS,0,N);
  cnt++;if(raw<200){acc+=raw;if(++slow>=60){if(acc/slow>26&&N>8000)N=Math.max(8000,N*.7|0);acc=slow=0}}
  kick();
}
function kick(){if(!run&&!dead)run=requestAnimationFrame(frame)}
document.addEventListener('visibilitychange',function(){last=performance.now();kick()});
addEventListener('scroll',function(){scrolling=.25;if(!over){free=false;setHit(false)}},{passive:true,capture:true});
addEventListener('resize',function(){tx=Math.min(tx,innerWidth-60);ty=Math.min(ty,innerHeight-120)});
[hit,tag].forEach(function(e){e.addEventListener('pointerenter',function(v){if(v.pointerType==='mouse'){over=true;showTag(true)}});e.addEventListener('pointerleave',function(){over=false;wait=Math.max(wait,1.2);tagT=.5})});
hit.addEventListener('focus',function(){over=true;showTag(true)});hit.addEventListener('blur',function(){over=false;showTag(false)});
tag.querySelector('button').addEventListener('click',function(){dead=true;root.remove();still_();try{sessionStorage.setItem('dmsBird','off')}catch(e){}});
fetch(ORIGIN+'/forms/bird.bin?v=3').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer()}).then(function(b){
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,b,gl.STATIC_DRAW);
  gl.vertexAttribPointer(0,3,gl.SHORT,true,12,0);gl.vertexAttribPointer(1,2,gl.UNSIGNED_BYTE,true,12,6);gl.vertexAttribPointer(2,3,gl.BYTE,true,12,8);[0,1,2].forEach(function(i){gl.enableVertexAttribArray(i)});
  root.style.display='none';document.body.appendChild(root);kick();
}).catch(function(){still_()});
window.__dmBirdState=function(){return {x:x,y:y,tx:tx,ty:ty,free:free,atCard:atCard,home:home,trips:trips,hit:hit.classList.contains('on'),n:N,wait:wait}};
})();
