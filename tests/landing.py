"""Exercise the Sanur flight, touch controls and orbit restoration in Chromium."""
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"),
                                args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 390, "height": 820},
                            has_touch=True, is_mobile=True, reduced_motion="reduce")
    page.set_default_timeout(45000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda r: errors.append(r.url)
            if "/land/" in r.url and not r.ok else None)
    page.goto(os.getenv("SITE", "http://localhost:8080"))
    js = page.evaluate
    wait = page.wait_for_function
    session = page.context.new_cdp_session(page)

    def touch(kind, *points):
        session.send("Input.dispatchTouchEvent", dict(type="touch" + kind, touchPoints=[
            dict(id=i, x=x, y=y) for i, (x, y) in enumerate(points)]))

    wait("f>0 && !document.querySelector('#land').hidden")
    assert not js("performance.getEntriesByType('resource').some(r=>r.name.includes('/land/'))")
    page.tap("#land")
    wait("visit.active && visit.state.onFoot && visit.state.level===1")
    wait("document.querySelector('#height').textContent.includes('1 m')")
    assert "ILUSTRASI 3D" in page.inner_text("#kind")
    box = page.locator("#stick").bounding_box()
    touch("Start", (box["x"]+50, box["y"]+15))
    wait("visit.state.south < 8.8")
    touch("End")
    touch("Start", (180, 430))
    touch("Move", (235, 410))
    touch("End")
    wait("visit.state.yaw>.1")
    print("Walking and looking", js("visit.state"), flush=True)
    page.tap("#aim")
    assert js("visit.state.south===9 && visit.state.yaw===0")
    page.tap("#higher")
    assert js("visit.state.level===2")
    page.tap("#nearer")
    assert js("visit.state.level===1")
    page.tap("#change")
    wait("!visit.state.onFoot && document.querySelector('#height').textContent.includes('5 cm')")
    assert page.is_visible("#credit")
    touch("Start", (150, 380), (240, 380))
    touch("Move", (90, 380), (300, 380))
    touch("End")
    wait("visit.state.span<90")
    print("Photo pinch", js("visit.state.span"), flush=True)
    page.tap("#source")
    assert "10–17 Juni 2026" in page.inner_text("article")
    page.tap("#close")
    page.set_viewport_size({"width": 820, "height": 390})
    page.tap("#leave")
    wait("!visit.active && W===820 && !moving && Math.abs(cameraHeight(focus)-11468)<1")
    assert js("renderer.domElement.width===c.width && !renderer.shadowMap.enabled")
    # At the Sanur orbital floor + should continue into the local visit.
    js("setLocation(bodies[0],sanur[1],sanur[2],22.4);metrics();draw()")
    page.tap("#plus")
    wait("visit.active && visit.state.onFoot && visit.state.level===1")
    page.tap("#leave")
    wait("!visit.active && !moving")
    assert not errors, errors
    print("Sanur passed")
    browser.close()
