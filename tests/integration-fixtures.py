"""Exercise Calendar transport with a fake primary calendar. No external requests."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    p=browser.new_page()
    store={}
    def api(route):
        req=route.request
        key=req.url.split('/events/')[-1].split('?')[0]
        if req.method=='POST':
            data=req.post_data_json
            if data['id'] in store: return route.fulfill(status=409)
            key=data['id']
            store[key]={**data,'etag':'"1"'}
        elif req.method=='PATCH':
            assert req.headers['if-match']==store[key]['etag']
            store[key].update(req.post_data_json,etag='"2"')
        elif req.method=='DELETE':
            del store[key]
            return route.fulfill(status=204)
        elif '?' in req.url:
            return route.fulfill(json={'items':list(store.values())})
        route.fulfill(json=store[key])
    p.route('https://www.googleapis.com/calendar/**',api)
    p.goto(os.getenv('STUDYFLOW_URL','http://localhost:8065'))
    p.on('dialog',lambda d:d.accept())
    p.evaluate("""introSkip();db.items=[{id:'fixture',date:localToday(),time:'09:00',title:'Test class',duration:50,type:'event',categoryId:'cpp'}];cloudConfig.googleClientId='fixture';calendarAccount='fixture';calendarToken='fixture';calendarExpiry=Date.now()+60000;go('profile')""")
    p.evaluate('syncCalendar()')
    p.evaluate('syncCalendar()')
    assert len(store)==1
    p.evaluate("db.items[0].title='Edited';syncCalendar()")
    assert next(iter(store.values()))['summary']=='Edited'
    p.evaluate("db.items=[];syncCalendar()")
    assert not store
    store['fixture']={'id':'fixture','summary':'Calendar class','start':{'date':'2026-12-08'},'end':{'date':'2026-12-09'},'etag':'a'}
    p.evaluate('listImports()')
    p.locator('#calendar-import input').check()
    p.evaluate('applyImports()')
    store['fixture'].update(summary='Revised class',etag='b')
    p.evaluate('reviewLinkedEvents()')
    p.locator('#calendar-import input').check()
    p.evaluate('applyLinkedEvents()')
    assert p.evaluate("db.items.length===1 && db.items[0].title==='Revised class'")
    store['fixture']['status']='cancelled'
    p.evaluate('reviewLinkedEvents()')
    p.locator('#calendar-import input').check()
    p.evaluate('applyLinkedEvents()')
    assert p.evaluate('db.items.length===0')
    print('PASS Calendar fixture export, repeat export, edit, deletion, selected import, remote edit and cancellation')
    browser.close()
