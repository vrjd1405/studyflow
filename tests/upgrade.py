"""Serve the historic main and development branches, then upgrade the same origin."""
import functools
import json
import os
import shutil
import subprocess
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
fixture={'items':[{'type':'task','id':'seed0','categoryId':'cpp','title':'C++ foundations','date':'2026-11-23','time':'','done':True}],'categories':[{'id':'cpp','name':'C++','emoji':'C','color':'#db3c47','group':'Academic'}],'notes':[{'id':'n','title':'Old note','body':'Keep this'}],'introSeen':True,'scheduleShiftNov24':True}
with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    def extract(ref):
        names=subprocess.check_output(['git','ls-tree','-r','--name-only',ref],cwd=root,text=True).splitlines()
        for name in names:
            if name.endswith(('.js','.css','.html','.webmanifest','.png','.webp')):
                path=Path(folder)/name
                path.parent.mkdir(parents=True,exist_ok=True)
                path.write_bytes(subprocess.check_output(['git','show',ref+':'+name],cwd=root))
    server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=folder))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://localhost:{server.server_port}'
    p=browser.new_page()
    for ref in ['6e166ef','bb3b910']:
        extract(ref)
        p.goto(url)
        p.evaluate("(d)=>localStorage.setItem('studyflow-warrior-v4',JSON.stringify(d))",fixture)
        p.reload()
        for page in ['calendar','analytics','notes','tasks','focus']:
            p.evaluate('s=>go(s)',page)
            assert p.locator('main').is_visible()
    for path in root.iterdir():
        if path.suffix in ['.css','.html','.js','.webmanifest']:shutil.copy(path,folder)
    shutil.copytree(root/'icons',Path(folder)/'icons',dirs_exist_ok=True)
    p.reload()
    assert p.evaluate('db.items')==fixture['items']
    assert p.evaluate('db.notes')==fixture['notes']
    p.evaluate('navigator.serviceWorker.ready')
    p.evaluate("async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()}")
    assert p.evaluate("async()=>(await caches.keys()).some(k=>k.includes('ultimate-v5'))")
    p.reload()
    assert p.evaluate('db.items')==fixture['items']
    print('PASS both baseline navigation sets, same-origin upgrade, legacy date and completion preservation, original notes, active offline cache')
    server.shutdown()
    browser.close()
