"""Browser smoke test. Serve site/ locally on port 8080 or set SITE."""
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'),
        args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':390,'height':820},has_touch=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.getenv('SITE','http://localhost:8080'))
    page.wait_for_function('scene.children.length===2 && f>0')
    js=page.evaluate
    assert js('scene.children.reduce((s,g)=>s+g.geometry.attributes.position.count,0)')==109400
    assert js('Math.abs(x-118)<.01 && Math.abs(y+3)<.01')
    assert js('Math.abs(bodies[0].point.size/f-1/Math.sqrt((1+11468/focus.radius)**2-1))<1e-6')
    # Transverse translation should move the nearer point 10x farther.
    ratio=js('''() => {
        const a=pos.clone().addScaledVector(dir,1), b=pos.clone().addScaledVector(dir,10)
        const u=screen(a).u,v=screen(b).u,save=pos.clone()
        pos.addScaledVector(right,.1)
        const factor=(screen(a).u-u)/(screen(b).u-v)
        pos.copy(save)
        return factor
    }''')
    assert abs(ratio-10)<.0001
    print('Perspective ratio',ratio,flush=True)
    session=page.context.new_cdp_session(page)
    def touch(kind,points):
        session.send('Input.dispatchTouchEvent',dict(type=kind,touchPoints=[
            dict(x=x,y=y,id=i) for i,(x,y) in enumerate(points)]))
    def gesture(start,end):
        touch('touchStart',start)
        for j in range(1,7):
            touch('touchMove',[(x+(u-x)*j/6,y+(v-y)*j/6)
                for ((x,y),(u,v)) in zip(start,end)])
        page.wait_for_timeout(120)
        touch('touchEnd',[])
        page.wait_for_timeout(500)
    gesture([(128,420),(242,420)],[(57,420),(313,420)])
    assert js('cameraHeight(focus)>3000 && cameraHeight(focus)<7200 && speed===0')
    old=js('pos.toArray()')
    gesture([(95,400),(180,400)],[(135,440),(220,440)])
    assert old!=js('pos.toArray()')
    for dx in [38, -38]:
        js('window.beforeRight=right.clone()')
        gesture([(150,420)],[(150+dx,420)])
        # Project the view onto its old right vector, even above a tilted Earth.
        component=js('dir.dot(window.beforeRight)')
        assert component*dx>0, (dx,component)
        print('Orbit swipe',dx,'lateral view',component,flush=True)
    page.click('#info')
    page.get_by_text('Jelajahi Bromo').click()
    page.wait_for_function('!moving && relief[2]>0 && active?.level>=9 && cache.size>0')
    print('Bromo', js('[cameraHeight(focus),heights.size,active.level]'),flush=True)
    page.click('#explore')
    page.wait_for_function('stellar() && !moving && catalogue')
    page.click('#find')
    page.fill('#query','TRAPPIST-1 e')
    page.locator('#results button').first.click()
    page.locator('.go').click()
    page.wait_for_function('selected && !moving && markers.length>0')
    page.click('#system')
    page.wait_for_function('chart?.targets.length===7')
    page.click('#reset')
    page.wait_for_function('!moving && Math.abs(cameraHeight(focus)-11468)<1 && !chart')
    page.set_viewport_size({'width':1280,'height':800})
    page.wait_for_function('W===1280 && scene.children.length===2')
    assert not errors,errors
    print('Mobile and desktop passed')
    browser.close()
