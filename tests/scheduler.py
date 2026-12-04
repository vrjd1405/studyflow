"""Exercise all six buckets, time boundaries, availability, cancellation and timer expiry."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    for zone in ['Asia/Kolkata','America/Los_Angeles']:
        context=browser.new_context(timezone_id=zone)
        p=context.new_page()
        p.clock.install(time='2027-01-01T00:05:00+05:30')
        p.goto(os.getenv('STUDYFLOW_URL','http://localhost:8065'))
        p.evaluate("""introSkip();db.items=[-1,0,1,7,8,null].map((n,i)=>({id:'t'+i,title:'Task '+i,type:'task',priority:'High',categoryId:'cpp',duration:30,date:n===null?'':dateOffset(localToday(),n),time:'',done:false}));go('taskcenter')""")
        assert p.evaluate("Object.values(studyflowUnfinishedGroups()).every(rows=>rows.length===1)")
        assert p.evaluate('localToday()')==('2027-01-01' if zone=='Asia/Kolkata' else '2026-12-31')
        p.evaluate("""db.studyHours={start:'09:00',end:'11:00'};db.items.push({id:'busy',type:'event',title:'Calendar',date:dateOffset(localToday(),1),time:'09:00',duration:60});previewMoves([db.items[0]],dateOffset(localToday(),1),true)""")
        assert p.evaluate("pendingMoves[0].next.time==='10:10'")
        assert p.evaluate("db.items[0].date===dateOffset(localToday(),-1)")
        p.get_by_text('Cancel',exact=True).click()
        assert p.evaluate('pendingMoves.length===0')
        p.evaluate("go('focus');focusMinutes(1);focusStart()")
        p.clock.fast_forward(61000)
        assert p.evaluate("!focus.running && db.focusHistory.at(-1).minutes===1")
        p.reload()
        assert p.evaluate("db.focusHistory.length===1")
        context.close()
    print('PASS six urgency buckets, local midnight in two zones, calendar commitment and break, proposal cancellation, timer expiry and refresh')
    browser.close()
