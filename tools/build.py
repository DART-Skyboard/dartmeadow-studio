#!/usr/bin/env python3
"""Writes the site's HTML pages. Run from the repo root after editing: python3 tools/build.py
The shared parts (head, header, menu, footer) are here once; each page's own content is in PAGES."""
import pathlib
V='30'   # raise this when style.css, site.js or stage.js changes
SITE='https://dartmeadow.studio'
NAV=[('/','Home','bird'),('/projects/','Projects','board'),('/studio/','Studio','tree'),('/people/','People','person'),('/contact/','Contact','meadow')]
nav=lambda s=False:''.join(f'<li><a href="{u}"'+(f' data-scene="{c}"' if s else '')+f'>{t}</a></li>' for u,t,c in NAV)
# name, link, icon outline (24x24, from Simple Icons, CC0)
SOCIAL=[
 ('YouTube','https://youtube.com/@dartmeadow','M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z'),
 ('Instagram','https://www.instagram.com/dartspacepunk','M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077'),
 ('X','https://x.com/dartspacepunk','M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z'),
 ('LinkedIn','https://www.linkedin.com/in/dartmeadow','M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z'),
 ('ArtStation','https://dartmeadow.artstation.com/','M0 17.723l2.027 3.505h.001a2.424 2.424 0 0 0 2.164 1.333h13.457l-2.792-4.838H0zm24 .025c0-.484-.143-.935-.388-1.314L15.728 2.728a2.424 2.424 0 0 0-2.142-1.289H9.419L21.598 22.54l1.92-3.325c.378-.637.482-.919.482-1.467zm-11.129-3.462L7.428 4.858l-5.444 9.428h10.887z'),
 ('Blender extensions','https://extensions.blender.org/author/6230/','M12.51 13.214c.046-.8.438-1.506 1.03-2.006a3.424 3.424 0 0 1 2.212-.79c.85 0 1.631.3 2.211.79.592.5.983 1.206 1.028 2.005.045.823-.285 1.586-.865 2.153a3.389 3.389 0 0 1-2.374.938 3.393 3.393 0 0 1-2.376-.938c-.58-.567-.91-1.33-.865-2.152M7.35 14.831c.006.314.106.922.256 1.398a7.372 7.372 0 0 0 1.593 2.757 8.227 8.227 0 0 0 2.787 2.001 8.947 8.947 0 0 0 3.66.76 8.964 8.964 0 0 0 3.657-.772 8.285 8.285 0 0 0 2.785-2.01 7.428 7.428 0 0 0 1.592-2.762 6.964 6.964 0 0 0 .25-3.074 7.123 7.123 0 0 0-1.016-2.779 7.764 7.764 0 0 0-1.852-2.043h.002L13.566 2.55l-.02-.015c-.492-.378-1.319-.376-1.86.002-.547.382-.609 1.015-.123 1.415l-.001.001 3.126 2.543-9.53.01h-.013c-.788.001-1.545.518-1.695 1.172-.154.665.38 1.217 1.2 1.22V8.9l4.83-.01-8.62 6.617-.034.025c-.813.622-1.075 1.658-.563 2.313.52.667 1.625.668 2.447.004L7.414 14s-.069.52-.063.831zm12.09 1.741c-.97.988-2.326 1.548-3.795 1.55-1.47.004-2.827-.552-3.797-1.538a4.51 4.51 0 0 1-1.036-1.622 4.282 4.282 0 0 1 .282-3.519 4.702 4.702 0 0 1 1.153-1.371c.942-.768 2.141-1.183 3.396-1.185 1.256-.002 2.455.41 3.398 1.175.48.391.87.854 1.152 1.367a4.28 4.28 0 0 1 .522 1.706 4.236 4.236 0 0 1-.239 1.811 4.54 4.54 0 0 1-1.035 1.626'),
 ('GitHub','https://github.com/DART-Skyboard','M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12'),
]
social='<ul class="social">'+''.join(f'<li><a href="{u}" rel="me" aria-label="{t}" title="{t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="{d}"/></svg></a></li>' for t,u,d in SOCIAL)+'</ul>'
FOOT=f'''<footer class="foot">
<ul>{nav()}</ul>
{social}
<p>DART Meadow Studio is part of Radical Deepscale LLC. © 2026. No cookies on this site.</p>
</footer>'''
def page(path,title,desc,name,scene,main,foot=True,robots='',share='share.jpg',salt='DART Meadow Studio, with a hummingbird made of points of light.'):
    url=SITE+path
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">{robots}
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#000000">
<meta name="color-scheme" content="dark">
<meta property="og:type" content="website">
<meta property="og:site_name" content="DART Meadow Studio">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/img/{share}?v={V}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{salt}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png?v={V}">
<link rel="manifest" href="/manifest.webmanifest?v={V}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="DART Meadow Studio">
<link rel="preload" href="/fonts/anybody.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css?v={V}">
<noscript><style>.menu-btn{{display:none}}.nojs{{display:flex}}</style></noscript>
<script src="/stage.js?v={V}" defer></script>
<script src="/site.js?v={V}" defer></script>
<script src="/panther.js?v={V}" defer></script>
</head>
<body data-page="{name}" data-scene="{scene}">
<a class="skip" href="#main">Skip to content</a>
<canvas id="stage" aria-hidden="true"></canvas>
<header class="bar">
<a class="brand" href="/">DART Meadow Studio</a>
<ul class="nojs">{nav()}</ul>
<button class="menu-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="menu">Menu<i aria-hidden="true"></i></button>
</header>
<dialog id="menu" aria-label="Menu">
<button class="menu-btn close-btn" type="button">Close<i aria-hidden="true"></i></button>
<nav aria-label="Main"><ul class="menu-nav">{nav(True)}</ul></nav>
<div class="menu-out">
{social}
<a href="https://radicaldeepscale.com/">Radical Deepscale</a>
</div>
</dialog>
<main id="main">
{main.strip()}
{FOOT if foot else ''}
</main>
</body>
</html>
'''
def ext(cls,slug,img,w,h,alt,name,text):
    return f'''<li class="{cls}"><a href="https://extensions.blender.org/add-ons/{slug}/"><img loading="lazy" src="/img/{img}" width="{w}" height="{h}" alt="{alt}"><h3>{name}</h3><p>{text}</p></a></li>'''
def shot(f,alt,cap): return f'<figure><img loading="lazy" src="/img/{f}.webp" width="1440" height="900" alt="{alt}"><figcaption>{cap}</figcaption></figure>'
credits=lambda rows:'<dl class="roll">'+''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a,b in rows)+'</dl>'

PAGES={
'index.html':page('/','DART Meadow Studio','Film and game productions. An independent studio, part of Radical Deepscale LLC.','home','bird','''
<section class="home">
<h1><span>DART Meadow</span> <span>Studio</span></h1>
<div class="home-row">
<p>Film and game productions, and the tools to make them.</p>
<a class="btn" href="/projects/">See the projects</a>
</div>
</section>''',foot=False),

'projects/index.html':page('/projects/','Projects | DART Meadow Studio','Games, a 3D sculpting app, Blender tools, music and animation from DART Meadow Studio.','projects','board','''
<section class="lead">
<h1>Projects</h1>
<p>Two games you can play now, a 3D sculpting app, five free tools for Blender, and music and animation under the Dry Meadow name.</p>
</section>
<section class="feature">
<a href="/projects/journey-of-the-skyboard/">
<img src="/img/hero.webp" width="1920" height="1080" alt="Ariel, a pilot with long black hair and dark flight clothes, sitting on a boulder in a red desert under a starry sky.">
<div><h2>Journey of the Skyboard</h2><p>Zero-gravity flight game. Playable in the browser, still in development.</p></div>
</a>
</section>
<section class="feature">
<a href="/projects/coral/">
<img src="/img/coral-roar.webp" width="1920" height="1008" alt="Coral, a blue panther with sleek fur, roaring on a beach with palm trees, white clouds and the sea behind her.">
<div><h2>Coral</h2><p>Run, climb and swim as a blue panther on a living island. Playable in the browser, still in development.</p></div>
</a>
</section>
<section class="feature">
<a href="/projects/meadow-sculpt/">
<img loading="lazy" src="/img/sculpt-feature.webp" width="1660" height="995" alt="A huge old tree with twisting roots and thousands of leaves, open in the Meadow Sculpt app on a tablet.">
<div><h2>Meadow Sculpt</h2><p>Sculpt, paint and dress 3D models on a tablet, with live cloth and fur.</p></div>
</a>
</section>
<section class="tools">
<div class="side"><h2>Tools for Blender</h2><p>Five add-ons, all free on the official Blender extensions site.</p></div>
<ul class="ext">
'''+ext('wide','tessera-projection','ext-tessera.webp',1500,844,'A jet model in Blender with lines of airflow streaming past it.','Tessera Projection','Collision, Boolean and quad-remesh projection for any mesh.')
+ext('tall','lead-edge-maze-ash-creator','ext-lead-edge.webp',720,1080,'A tall wooden trunk wrapped in bands of maze pattern, against the sky.','Lead Edge Maze Ash Creator','Contour mazes and physics foliage, with leaf and gem presets.')
+ext('','frax-jxl-dcp-render','ext-frax.webp',900,506,'Title card for Frax JXL DCP Render beside a cluster of linked spheres.','Frax JXL DCP Render','Renders to JPEG XL and to DCP, the format film festivals and cinemas project from.')
+ext('','reflex-potentials','ext-reflex.webp',900,475,'Hundreds of colored spheres packed into a ball in the Blender viewport.','Reflex Potentials','Shells of spheres driven by rotation, viscosity and pulse controls.')
+ext('','arc-edge','ext-arc-edge.webp',900,563,'Arcs measured from a sphere in the Blender viewport.','Arc Edge','Builds arcs in the viewport and measures their true length.')+'''
</ul>
</section>
<section class="split">
<h2>Dry Meadow</h2>
<div><p>The music and animation side. Songs, videos and an audio visualizer you can run in the browser.</p>
<a class="btn" href="https://drymeadow.com/">Visit Dry Meadow</a></div>
</section>'''),

'projects/journey-of-the-skyboard/index.html':page('/projects/journey-of-the-skyboard/','Journey of the Skyboard | DART Meadow Studio','A zero-gravity flight game you play in the browser. Build a skyboard and fly it from planet to planet.','game','board2','''
<section class="lead">
<h1>Journey of the Skyboard</h1>
<p>Build a skyboard. Ride it off one planet and onto the next.</p>
<div class="row"><a class="btn" href="https://dartmeadow.space/">Play in your browser</a><a class="back" href="/projects/">All projects</a></div>
</section>
<section class="split">
<div class="prose"><p>A zero-gravity flight game that runs from the solar system to neighboring stars, the Milky Way and the galaxies past it. You design the board, pick its alloy and staff, then fly it.</p>
<p>Drop into an atmosphere, land, step off and walk. Visit the Bird Temple, an intergalactic ship, or head home to a cliffside house on Solenne.</p></div>
<dl class="facts">
<div><dt>Play it on</dt><dd>A current browser on desktop, tablet or phone</dd></div>
<div><dt>Modes</dt><dd>Single-player story, or one shared online world</dd></div>
<div><dt>Price</dt><dd>Free, with optional support</dd></div>
<div><dt>Built with</dt><dd>WebGPU and three.js</dd></div>
</dl>
</section>
<section class="shots">
<div class="reel" tabindex="0" role="region" aria-label="Screenshots. Scroll sideways to see more.">
'''+shot('bubble','A pilot on a red skyboard inside a rainbow-edged bubble, with golden light streaming around it.','Inside the travel bubble, close to a star')
+shot('mars-shield','A pilot and skyboard hovering inside a pale green shield above the red plains of Mars.','Shield up over Mars')
+shot('two-stars','A pale star and an orange star behind the dark edge of a planet.','A system with two suns')
+shot('solenne-night','A pilot standing on a dark skyboard high above a planet at night, with a band of stars overhead.','Night flight above Solenne')
+shot('moon','A skyboard flying low over a cratered gray surface toward a bright sun.','Low over the Moon')
+shot('mansion','A skyboard approaching a long glass and timber house on a snowy coast.','Coming home to the house on Solenne')+'''
</div>
<div class="reel-nav"><button type="button" data-reel="prev">Previous</button><button type="button" data-reel="next">Next</button></div>
</section>
<section class="end">
<h2>Credits</h2>
'''+credits([('Game design','Justin Venable'),('Programming','Justin Venable'),('Character sculpting','Justin Venable'),('Worlds and environments','Justin Venable'),('Build and release','Justin Venable')])+'''
<p>The game also builds on published research and open-source work. <a href="https://github.com/dartsolarpunk/dartmeadow-space/blob/main/CREDITS.md">Read the full sources</a>.</p>
</section>'''),

'projects/coral/index.html':page('/projects/coral/','Coral | DART Meadow Studio','A 3D game you play in the browser. Run, climb and swim as Coral, a blue panther on a living island.','game','tree','''
<section class="lead">
<h1>Coral</h1>
<p>Run, climb and swim as Coral, a blue panther on a living island.</p>
<div class="row"><a class="btn" href="https://dartsolarpunk.github.io/coral/">Play in your browser</a><a class="back" href="/projects/">All projects</a></div>
</section>
<section class="split">
<div class="prose"><p>One island, ringed by open sea, and all of it yours to explore. Follow the trails from Landing Beach up to the Lookout, climb trees and boulders, swim, and roar when you feel like it.</p>
<p>Twelve glass sun-shards are hidden around the island. The weather turns while you look for them, from clear skies to mist, rain and storms.</p></div>
<dl class="facts">
<div><dt>Play it on</dt><dd>A current browser on desktop, tablet or phone</dd></div>
<div><dt>Controls</dt><dd>Touch, or keyboard and mouse</dd></div>
<div><dt>Price</dt><dd>Free</dd></div>
<div><dt>Built with</dt><dd>WebGL and three.js</dd></div>
</dl>
</section>
<section class="film">
<a href="https://youtu.be/guWYNvzeq2s" data-yt="guWYNvzeq2s" data-title="Coral on YouTube">
<img loading="lazy" src="/img/coral-roar.webp" width="1920" height="1008" alt="Coral, a blue panther with sleek fur, roaring on a beach with palm trees, white clouds and the sea behind her.">
<span class="btn">Watch the video</span></a>
<p>Coral on YouTube, 8 minutes. The video loads from YouTube when you press play.</p>
</section>
<section class="shots">
<div class="reel" tabindex="0" role="region" aria-label="Screenshots. Scroll sideways to see more.">
'''+shot('coral-trail','Coral prowling through grass and ferns beside a dirt trail, with the roots of a giant ivy-covered tree ahead.','By the trail to the Elder Tree')
+shot('coral-climb','Coral climbing the deep-cut bark of a huge tree, seen from behind, with a tree fort and rope ladders in the distance.','Up the Elder Tree')
+shot('coral-lookout','Coral roaring on a grassy height above the sea, under a wide sky of small clouds.','A roar from the Lookout, high above the sea')+'''
</div>
<div class="reel-nav"><button type="button" data-reel="prev">Previous</button><button type="button" data-reel="next">Next</button></div>
</section>
<section class="end">
<h2>Credits</h2>
'''+credits([('Concept and direction','Justin Venable'),('The blue panther','Justin Venable')])+'''
<p>The game is built on three.js and cannon-es, both open source. <a href="https://github.com/dartsolarpunk/coral">See the code</a>.</p>
</section>''',share='share-coral.jpg',salt='Coral, a blue panther, roaring on a beach with palm trees and the sea behind her.'),

'projects/meadow-sculpt/index.html':page('/projects/meadow-sculpt/','Meadow Sculpt | DART Meadow Studio','A 3D sculpting app for Android tablets and phones. Sculpt, paint and dress models, with live cloth and fur.','game','meadow','''
<section class="lead">
<h1>Meadow Sculpt</h1>
<p>Sculpt, paint and dress 3D models on a tablet, with live cloth and fur.</p>
<div class="row"><a class="btn" href="https://github.com/dartsolarpunk/meadow--sculpt">See the repository</a><a class="back" href="/projects/">All projects</a></div>
</section>
<section class="wide-pic">
<img src="/img/sculpt-coral.webp" width="1660" height="930" alt="Coral, a blue panther with a coat of fine fur, standing on a grid in the Meadow Sculpt app.">
<p>Coral, the panther from our second game, as a Meadow Sculpt project.</p>
</section>
<section class="split">
<div class="prose"><p>A digital clay studio that runs on the tablet itself. Push, carve, smooth and paint with a finger or a pen, starting from a sphere, a cube, a plane or a human figure.</p>
<p>Then dress the model. Grow and comb fur right on the sculpt, or drape a garment over it and press play to watch the cloth fall. When it is done, take it to Blender, a game engine or a 3D printer.</p></div>
<dl class="facts">
<div><dt>Runs on</dt><dd>Android tablets and phones</dd></div>
<div><dt>Brushes</dt><dd>21, from Clay and Crease to Grab and Snake Hook</dd></div>
<div><dt>Exports</dt><dd>GLB, glTF, OBJ, STL, PLY, 3MF and .blend</dd></div>
<div><dt>With Claude</dt><dd>Optional. Connect your own Claude and it can work on the model with you</dd></div>
<div><dt>App store</dt><dd>Coming soon</dd></div>
</dl>
</section>
<section class="shots">
<div class="reel" tabindex="0" role="region" aria-label="Screenshots. Scroll sideways to see more.">
'''+shot('sculpt-start','The start screen: a hummingbird, a tree and a pink mantis made of glowing points over a night meadow, above choices for a new sculpt.','The start screen')
+shot('sculpt-tree','A huge old tree with twisting roots and thousands of leaves, in the app.','An Elder Tree of two million triangles')
+shot('sculpt-brushes','The blue panther with every brush laid out on the left and her pieces listed on the right.','The brushes, and Coral in 19 pieces')
+shot('sculpt-cloth','A dark blue skirt hanging from the waist of a dress form, next to the cloth settings.','A cotton skirt, pinned at the waist')+'''
</div>
<div class="reel-nav"><button type="button" data-reel="prev">Previous</button><button type="button" data-reel="next">Next</button></div>
</section>
<section class="split">
<h2>Support the work</h2>
<div class="prose"><p>Meadow Sculpt is on its way to the app store. If you like where it is going, please consider supporting it with a purchase there.</p>
<p><strong>Coming soon.</strong></p></div>
</section>
<section class="end">
<h2>Credits</h2>
'''+credits([('Concept and direction','Justin Venable')])+'''
<p>Meadow Sculpt is built on OxyBrush, an open-source sculpting app by The OxyBrush Contributors. <a href="https://github.com/dartsolarpunk/meadow--sculpt#readme">Read more in the repository</a>.</p>
</section>''',share='share-meadow-sculpt.jpg',salt='Meadow Sculpt on a tablet, with Coral the blue panther on the screen.'),

'studio/index.html':page('/studio/','Studio | DART Meadow Studio','What DART Meadow Studio makes and how it works.','studio','tree','''
<section class="lead">
<h1>Studio</h1>
<p>DART Meadow Studio is the film and game division of DART Meadow and Radical Deepscale LLC. It is small, independent and builds its own tools.</p>
</section>
<section class="does">
<h2>What we make</h2>
<dl>
<div><dt>Games</dt><dd>Real-time worlds that run in a browser tab, with nothing to install. <a href="/projects/journey-of-the-skyboard/">Journey of the Skyboard</a> is the first, and <a href="/projects/coral/">Coral</a> is the second.</dd></div>
<div><dt>Film</dt><dd>Animation made in Blender. Our <a href="https://extensions.blender.org/add-ons/frax-jxl-dcp-render/">Frax</a> add-on takes a render all the way to DCP, the file cinemas project.</dd></div>
<div><dt>Tools</dt><dd><a href="/projects/meadow-sculpt/">Meadow Sculpt</a>, our 3D sculpting app, and add-ons we write for Blender and release free. <a href="/projects/">Five are out</a> so far.</dd></div>
<div><dt>Sound</dt><dd>Music and visuals released as <a href="https://drymeadow.com/">Dry Meadow</a>.</dd></div>
</dl>
</section>
<section class="wide-pic">
<img loading="lazy" src="/img/mansion-model.webp" width="1600" height="900" alt="3D model of a modern house with folded roofs and a pool, built onto a sea cliff, seen from above.">
<p>A house modeled for the studio&rsquo;s first game, before it went onto its cliff.</p>
</section>
<section class="split">
<h2>How we work</h2>
<div class="prose"><p>Characters and creatures start as hand sculpts in Nomad Sculpt on a tablet and are finished in Blender. Worlds, water, air, hair and light are written as code for the graphics chip.</p>
<p>The moving shapes on this site are code too. The hummingbird, the skyboard and the figure on the people page come from the studio&rsquo;s own artwork, redrawn as 45,000 points each. Drag one to turn it.</p></div>
</section>'''),

'people/index.html':page('/people/','People | DART Meadow Studio','Justin Venable, founder of DART Meadow Studio.','people','person','''
<section class="lead">
<h1>Justin Venable</h1>
<p>Founder and chief executive officer. Right now, the whole studio.</p>
</section>
<section class="profile">
<img src="/img/justin-photo.webp" width="900" height="899" alt="Close portrait photograph of Justin Venable.">
<div class="prose">
<p>Justin founded Radical Deepscale and DART Meadow in 2020. He describes himself as a mathematician, chemist and composer, and he trained in media arts and animation at the Art Institute International in Fort Lauderdale.</p>
<p>Outside the studio he develops the LEATR neural architecture, the Autumn AI system, and a set of engineering and scientific visualization tools.</p>
<dl class="facts">
<div><dt>Here he does</dt><dd>Design, code, sculpting, worlds, tools</dd></div>
<div><dt>Background</dt><dd>Mathematics, chemistry, music, animation</dd></div>
<div><dt>Find him</dt><dd><a href="https://radicaldeepscale.com/executive-board">Executive profile</a>, <a href="https://www.linkedin.com/in/dartmeadow">LinkedIn</a>, <a href="https://dartmeadow.artstation.com/">ArtStation</a></dd></div>
</dl>
</div>
</section>
<section class="end">
<h2>Studio credits</h2>
'''+credits([('Journey of the Skyboard','Design, code, art'),('Coral','Concept and direction'),('Meadow Sculpt','Concept and direction'),('Tessera Projection','Author'),('Lead Edge Maze Ash Creator','Author'),('Frax JXL DCP Render','Author'),('Reflex Potentials','Author'),('Arc Edge','Author'),('This list','Will get longer')])+'''
</section>'''),

'contact/index.html':page('/contact/','Contact | DART Meadow Studio','Write to DART Meadow Studio.','contact','meadow','''
<section class="contact">
<h1>Say hello</h1>
<p>Press, partners, players with a bug to report: it all reaches Justin.</p>
<a class="mail" href="mailto:justin@dartmeadow.com">justin@dartmeadow.com</a>
<button class="copy" type="button" data-copy="justin@dartmeadow.com" aria-live="polite" hidden>Copy address</button>
'''+social+'''
</section>''',foot=False),

'404.html':page('/404','Page not found | DART Meadow Studio','This page is not here.','lost','lost','''
<section class="contact">
<h1>Nothing here but dust</h1>
<p>The address may be old or mistyped.</p>
<a class="btn" href="/">Go to the front page</a>
</section>''',foot=False,robots='\n<meta name="robots" content="noindex">'),
}
# bird.js: the flying hummingbird other company sites load. It shares its wing and color code with stage.js.
cut=lambda s,k:s.split(f'/*@{k}*/\n')[1].split('/*@end*/')[0]
st=pathlib.Path('stage.js').read_text()
pathlib.Path('bird.js').write_text(pathlib.Path('tools/bird.src.js').read_text().replace('//@bird-act',cut(st,'bird-act')).replace('//@bird-tint',cut(st,'bird-tint')).replace('@V@',V))
for f,h in PAGES.items():
    p=pathlib.Path(f);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(h);print(f,len(h))
# Coral was first published as Panther Island: the old address leads to the new one.
old=pathlib.Path('projects/panther-island/index.html');old.parent.mkdir(parents=True,exist_ok=True)
old.write_text(f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Coral | DART Meadow Studio</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{SITE}/projects/coral/">
<meta http-equiv="refresh" content="0; url=/projects/coral/">
</head>
<body><p><a href="/projects/coral/">This game is now called Coral. Go to its page.</a></p></body>
</html>
''')
urls=[('/' if f=='index.html' else '/'+f[:-10]) for f in PAGES if f.endswith('index.html')]
pathlib.Path('sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join(f'<url><loc>{SITE}{u}</loc></url>' for u in urls)+'</urlset>\n')
