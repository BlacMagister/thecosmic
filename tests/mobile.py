from playwright.sync_api import sync_playwright
from websockets.sync.client import connect
import os,struct,secrets
origin='http://localhost:8787'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 t=b.new_page(has_touch=True,is_mobile=True,viewport={'width':360,'height':740})
 t.set_default_timeout(5500)
 t.on('pageerror',lambda e:print(e))
 t.goto(origin)
 t.fill('#pass',os.environ['TEST_PASSWORD'])
 t.click('[type=submit]')
 t.wait_for_selector('#add')
 key=secrets.token_hex(32)
 t.click('#pair summary')
 t.fill('#binding input[aria-label="Kode VPS"]',key)
 t.fill('#binding input[aria-label="Kata sandi The Cosmic"]',os.environ['TEST_PASSWORD'])
 t.click('#binding button')
 t.wait_for_selector('text=Kode tersimpan')
 with connect('ws://localhost:8787/api/agent',additional_headers={'Authorization':'Bearer '+key},proxy=None,close_timeout=1) as ws:
  t.get_by_text('Utama',exact=True).click()
  assert ws.recv(timeout=4)=='open:1'
  ws.send('ready:1')
  ws.send(b'RFB 003.008\n')
  print(ws.recv(timeout=3))
  ws.send(b'\1\1')
  print(ws.recv(timeout=3))
  ws.send(b'\0'*4)
  print(ws.recv(timeout=3))
  ws.send(struct.pack('>HHBBBBHHHBBBxxxI',640,960,32,24,0,1,255,255,255,16,8,0,4)+b'Test')
  t.wait_for_selector('#desktop output',state='hidden')
  def size(w,h,reason):
   ws.send(struct.pack('>BBHHHHHiBxxxIHHHHI',0,0,1,reason,0,w,h,-308,1,0,0,0,w,h,0))
  size(640,960,0)
  def recv(kind):
   for i in range(50):
    m=ws.recv(timeout=3)
    if m[0]==kind:return m
  w,h=struct.unpack('>HH',recv(251)[2:6])
  print(w,h)
  size(w,h,1)
  t.wait_for_function('document.querySelector("#desktop canvas").width!==640')
  t.touchscreen.tap(154,200)
  assert recv(5)[1]==1
  dev=t.context.new_cdp_session(t)
  for typ,y in [('touchStart',400),('touchMove',250),('touchEnd',0)]:
   dev.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[{'x':130,'y':y}] if y else []})
  for _ in range(8):
   if recv(5)[1]==16:break
  else:raise Exception('scroll')
  t.tap('#keys')
  t.keyboard.type('hello')
  assert recv(4)[-1]==ord('h')
  t.tap('#enter')
  t.tap('#menu')
  t.tap('#address')
  assert t.evaluate("document.activeElement.id")=='keyboard'
  t.set_viewport_size({'width':390,'height':440})
  assert struct.unpack('>HH',recv(251)[2:6])[1]<h
  t.go_back()
  t.wait_for_selector('#notes')
  print('PASS')
