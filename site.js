/* Page changes without a reload, and the overlay menu. With scripts off, every link is still a normal page. */
(function(){
'use strict';
var body=document.body,menu=document.getElementById('menu'),btn=document.querySelector('.menu-btn'),cache={};
var scene=function(){return body.dataset.scene};
if(Stage.start(document.getElementById('stage'))){Stage.go(scene());
  addEventListener('load',function(){setTimeout(function(){['board','tree','person','meadow','bird'].forEach(function(n,i){setTimeout(Stage.preload,i*500,n)})},2500)})}
else document.documentElement.classList.add('no-stage');

function mark(){menu.querySelectorAll('.menu-nav a').forEach(function(a){
  var here=location.pathname===a.pathname||(a.pathname!=='/'&&location.pathname.indexOf(a.pathname)===0);
  here?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')})}
mark();

/* menu */
function open(){menu.showModal();document.documentElement.classList.add('menu-open');btn.setAttribute('aria-expanded','true');Stage.menu(true)}
function close(keep){if(!menu.open||menu.classList.contains('closing'))return;
  menu.classList.add('closing');document.documentElement.classList.remove('menu-open');btn.setAttribute('aria-expanded','false');Stage.menu(false);if(!keep)Stage.go(scene());
  setTimeout(function(){menu.classList.remove('closing');menu.close()},matchMedia('(prefers-reduced-motion:reduce)').matches?0:260)}
btn.addEventListener('click',open);
menu.querySelector('.close-btn').addEventListener('click',function(){close()});
menu.addEventListener('cancel',function(e){e.preventDefault();close()});
menu.querySelectorAll('.menu-nav a').forEach(function(a){
  var show=function(){if(menu.open&&!menu.classList.contains('closing'))Stage.go(a.dataset.scene)};
  a.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse')show()});a.addEventListener('focus',function(){if(a.matches(':focus-visible'))show()})});

/* pages */
function get(p){return cache[p]||(cache[p]=fetch(p).then(function(r){if(!r.ok)throw 0;return r.text()}).catch(function(e){delete cache[p];throw e}))}
var turn=0;
function visit(url,push,y){
  var me=++turn,main=document.getElementById('main');main.classList.add('leaving');close(true);
  Promise.all([get(url.pathname),new Promise(function(r){setTimeout(r,200)})]).then(function(r){
    if(me!==turn)return;
    var d=new DOMParser().parseFromString(r[0],'text/html'),nm=d.getElementById('main');if(!nm)throw 0;
    if(push){history.replaceState({y:scrollY},'');history.pushState({y:0},'',url.href)}
    document.title=d.title;['page','scene'].forEach(function(k){body.dataset[k]=d.body.dataset[k]});
    var c=document.querySelector('link[rel=canonical]'),dc=d.querySelector('link[rel=canonical]');if(c&&dc)c.href=dc.href;
    nm.classList.add('leaving');main.replaceWith(nm);scrollTo({top:y||0,behavior:'instant'});
    nm.offsetWidth;nm.classList.remove('leaving');mark();page();Stage.go(scene());
    var h=nm.querySelector('h1');h.tabIndex=-1;setTimeout(function(){h.focus({preventScroll:true})},menu.open?320:0);
  }).catch(function(){location.href=url.href});
}
function inner(a){return a&&a.origin===location.origin&&!a.target&&!a.hasAttribute('download')&&/\/$/.test(a.pathname)}
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('a');if(!inner(a)||a.hash||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();if(a.pathname===location.pathname){close();scrollTo({top:0});return}visit(new URL(a.href),true)});
document.addEventListener('pointerover',function(e){var a=e.target.closest&&e.target.closest('a');if(inner(a)&&!a.hash)get(a.pathname).catch(function(){})});
if('scrollRestoration' in history)history.scrollRestoration='manual';
addEventListener('popstate',function(e){visit(new URL(location.href),false,e.state&&e.state.y)});

/* things that live inside a page */
function page(){
  document.querySelectorAll('[data-reel]').forEach(function(b){b.onclick=function(){
    var r=document.querySelector('.reel');r.scrollBy({left:(b.dataset.reel==='next'?1:-1)*r.querySelector('figure').offsetWidth,behavior:'smooth'})}});
  document.querySelectorAll('[data-yt]').forEach(function(a){a.onclick=function(e){ /* nothing comes from YouTube until this press */
    if(e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();
    var f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+a.dataset.yt+'?autoplay=1&rel=0&playsinline=1';f.title=a.dataset.title;
    f.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';a.replaceWith(f);f.focus()}});
  var c=document.querySelector('[data-copy]');if(c&&navigator.clipboard){c.hidden=false;c.onclick=function(){navigator.clipboard.writeText(c.dataset.copy).then(function(){c.textContent='Copied';setTimeout(function(){c.textContent='Copy address'},1800)})}}
}
page();
})();
