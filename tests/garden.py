"""Verify the procedural garden deep link without preloading the atlas or photos."""
import os
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"),
                                args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 390, "height": 820},
                            has_touch=True, is_mobile=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda msg: errors.append(msg.text)
            if "Shader Error" in msg.text else None)
    page.set_default_timeout(60000)
    page.goto(os.getenv("SITE", "http://localhost:8080").split("#")[0]+"#sanur")
    wait = page.wait_for_function
    wait("window.visit?.state.onFoot && visit.state.level===1")
    wait("document.querySelector('#height').textContent.includes('1 m')")
    assert not page.evaluate(r"""performance.getEntriesByType('resource')
        .some(e=>/\.(webp|jpg|png|bin)(\?|$)/.test(e.name))""")
    print("Garden rendered from code",flush=True)
    page.tap("#quiet")
    assert not page.is_visible("#stick")
    page.tap("#quiet")
    assert page.is_visible("#stick")
    for i in (1, 2, 0):
        page.tap("#daytime")
        wait(f"visit.state.phase==={i}")
        assert page.evaluate("visit.state.level===1 && visit.state.yaw===0")
    print("Day, dusk and morning passed",flush=True)
    page.tap("#change")
    wait("document.querySelector('#height').textContent.includes('5 cm')")
    page.tap("#leave")
    wait("!visit.active && !moving && !location.hash && scene.children.length===2")
    assert not errors, errors
    print("Drone and orbit passed")
    browser.close()
