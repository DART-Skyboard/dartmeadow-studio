#!/usr/bin/env python3
"""Writes the site's HTML pages. Run from the repo root after editing: python3 tools/build.py
The shared parts (head, header, menu, footer) are here once; each page's own content is in PAGES."""
import pathlib
V='2'   # raise this when style.css, site.js or stage.js changes
SITE='https://dartmeadow.studio'
NAV=[('/','Home','bird'),('/projects/','Projects','board'),('/studio/','Studio','tree'),('/people/','People','person'),('/contact/','Contact','meadow')]
nav=lambda s=False:''.join(f'<li><a href="{u}"'+(f' data-scene="{c}"' if s else '')+f'>{t}</a></li>' for u,t,c in NAV)
FOOT=f'''<footer class="foot">
<ul>{nav()}</ul>
<p>DART Meadow Studio is part of Radical Deepscale LLC. © 2026. No cookies on this site.</p>
</footer>'''
def page(path,title,desc,name,scene,main,foot=True,robots=''):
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
<meta property="og:image" content="{SITE}/img/share.jpg?v={V}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preload" href="/fonts/anybody.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css?v={V}">
<noscript><style>.menu-btn{{display:none}}.nojs{{display:flex}}</style></noscript>
<script src="/stage.js?v={V}" defer></script>
<script src="/site.js?v={V}" defer></script>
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
<ul class="menu-out">
<li><a href="https://dartmeadow.artstation.com/">ArtStation</a></li>
<li><a href="https://github.com/DART-Skyboard">GitHub</a></li>
<li><a href="https://extensions.blender.org/author/6230/">Blender extensions</a></li>
<li><a href="https://radicaldeepscale.com/">Radical Deepscale</a></li>
</ul>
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

'projects/index.html':page('/projects/','Projects | DART Meadow Studio','Games, Blender tools, music and animation from DART Meadow Studio.','projects','board','''
<section class="lead">
<h1>Projects</h1>
<p>A game you can play now, five free tools for Blender, and music and animation under the Dry Meadow name.</p>
</section>
<section class="feature">
<a href="/projects/journey-of-the-skyboard/">
<img src="/img/hero.webp" width="1920" height="1080" alt="Ariel, a pilot with long black hair and dark flight clothes, sitting on a boulder in a red desert under a starry sky.">
<div><h2>Journey of the Skyboard</h2><p>Zero-gravity flight game. Playable in the browser, still in development.</p></div>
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

'studio/index.html':page('/studio/','Studio | DART Meadow Studio','What DART Meadow Studio makes and how it works.','studio','tree','''
<section class="lead">
<h1>Studio</h1>
<p>DART Meadow Studio is the film and game division of DART Meadow and Radical Deepscale LLC. It is small, independent and builds its own tools.</p>
</section>
<section class="does">
<h2>What we make</h2>
<dl>
<div><dt>Games</dt><dd>Real-time worlds that run in a browser tab, with nothing to install. <a href="/projects/journey-of-the-skyboard/">Journey of the Skyboard</a> is the first.</dd></div>
<div><dt>Film</dt><dd>Animation made in Blender. Our <a href="https://extensions.blender.org/add-ons/frax-jxl-dcp-render/">Frax</a> add-on takes a render all the way to DCP, the file cinemas project.</dd></div>
<div><dt>Tools</dt><dd>Add-ons we write for Blender and release free. <a href="/projects/">Five are out</a> so far.</dd></div>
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
<div><dt>Find him</dt><dd><a href="https://radicaldeepscale.com/executive-board">Executive profile</a>, <a href="https://dartmeadow.artstation.com/">ArtStation</a>, <a href="https://github.com/DART-Skyboard">GitHub</a></dd></div>
</dl>
</div>
</section>
<section class="end">
<h2>Studio credits</h2>
'''+credits([('Journey of the Skyboard','Design, code, art'),('Tessera Projection','Author'),('Lead Edge Maze Ash Creator','Author'),('Frax JXL DCP Render','Author'),('Reflex Potentials','Author'),('Arc Edge','Author'),('This list','Will get longer')])+'''
</section>'''),

'contact/index.html':page('/contact/','Contact | DART Meadow Studio','Write to DART Meadow Studio.','contact','meadow','''
<section class="contact">
<h1>Say hello</h1>
<p>Press, partners, players with a bug to report: it all reaches Justin.</p>
<a class="mail" href="mailto:justin@dartmeadow.com">justin@dartmeadow.com</a>
<button class="copy" type="button" data-copy="justin@dartmeadow.com" aria-live="polite" hidden>Copy address</button>
</section>''',foot=False),

'404.html':page('/404','Page not found | DART Meadow Studio','This page is not here.','lost','lost','''
<section class="contact">
<h1>Nothing here but dust</h1>
<p>The address may be old or mistyped.</p>
<a class="btn" href="/">Go to the front page</a>
</section>''',foot=False,robots='\n<meta name="robots" content="noindex">'),
}
for f,h in PAGES.items():
    p=pathlib.Path(f);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(h);print(f,len(h))
urls=[('/' if f=='index.html' else '/'+f[:-10]) for f in PAGES if f.endswith('index.html')]
pathlib.Path('sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join(f'<url><loc>{SITE}{u}</loc></url>' for u in urls)+'</urlset>\n')
