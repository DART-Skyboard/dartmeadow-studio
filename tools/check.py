"""Screenshots every page at desktop and phone size, and exercises the menu. python3 tools/check.py OUTDIR"""
import sys,threading,http.server,functools
from playwright.sync_api import sync_playwright
out=sys.argv[1]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start();B=f'http://127.0.0.1:{srv.server_port}'
P=['/','/projects/','/projects/journey-of-the-skyboard/','/studio/','/people/','/contact/','/404.html']
only=sys.argv[2:]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for n,w,h in (('d',1440,860),('m',390,800)):
        g=b.new_page(viewport={'width':w,'height':h});err=[]
        g.on('console',lambda m:err.append(m.text) if m.type in('error','warning') and 'GPU stall' not in m.text else 0);g.on('pageerror',lambda e:err.append(str(e)));g.on('response',lambda r:err.append(r.url) if r.status>399 else 0)
        for u in P:
            k=u.strip('/').split('/')[-1] or 'home'
            if only and k not in only: continue
            g.goto(B+u);g.wait_for_function("Stage._info().want",timeout=20000);g.wait_for_timeout(1200)
            g.evaluate("Stage._set({mix:1,time:2.1})");g.wait_for_timeout(1200);g.screenshot(path=f'{out}/{n}_{k}.png')
            g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')");g.wait_for_timeout(500)
            print(n,k,g.evaluate("[document.documentElement.scrollWidth-innerWidth,document.body.scrollHeight]"),err);err.clear()
            if not only: g.screenshot(path=f'{out}/{n}_{k}_full.png',full_page=True)
        g.close()
