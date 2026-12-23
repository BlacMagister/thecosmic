import RFB from '@novnc/novnc'

// TigerVNC supports ExtendedDesktopSize. Request enough physical pixels for
// Chrome's 1.25 scale, without changing noVNC's pointer coordinate conversion.
class MobileRFB extends RFB {
  _requestRemoteResize(){
    this.resizingRemote=true
    try{super._requestRemoteResize()}finally{this.resizingRemote=false}
  }
  _screenSize(){
    const size=super._screenSize()
    if(!this.resizingRemote||!size.w||!size.h)return size
    const scale=Math.min(1500/Math.max(size.w,size.h),Math.max(512/size.w, size.w<600?1.4:1))
    return {w:Math.round(size.w*scale),h:Math.max(320,Math.round(size.h*scale))}
  }
}
const icons={
 exit:'M14 5h5v14h-5 M13 12H3m5-5-5 5 5 5',
 back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
 reload:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
 keys:'M2 5h20v14H2z M6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
 menu:'M5 12h.2 M12 12h.2 M19 12h.2',
 fullscreen:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
 address:'M16 16l5 5M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
 tab:'M4 4h16v16H4z M8 12h8m-4-4v8',
 tabs:'M8 8h13v13H8z M16 5V3H3v13h2',
 closeTab:'M4 4h16v16H4z M9 9l6 6m0-6-6 6',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 enter:'M20 5v10H4l5-5m-5 5 5 5',erase:'M9 5h12v14H9l-7-7z M12 9l6 6m0-6-6 6'
}
const button=(id,label,caption=false)=>`<button id="${id}" aria-label="${label}" title="${label}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${id==='menu'?3.5:1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[id]}"/></svg>${caption?label:''}</button>`

export function show(profile,tab,close){
  const box=document.createElement('section')
  box.id='desktop'
  box.innerHTML=`<section class="display"></section>
    <output role="status"><img src="/icon.svg" width="46" alt="">Membuka browser…</output>
    <section id="sheet" hidden>
      <article><strong></strong><small>Chrome · VPS</small></article>
      ${button('address','Ketik alamat',true)}${button('fullscreen','Layar penuh',true)}
      ${button('tab','Tab baru',true)}${button('tabs','Tab berikutnya',true)}
      ${button('plus','Perbesar',true)}${button('minus','Perkecil',true)}
      ${button('closeTab','Tutup tab',true)}<button id="escape">Esc</button>
    </section>
    <nav aria-label="Browser profil">${button('exit','Kembali ke profil')}${button('back','Mundur')}${button('next','Maju')}${button('reload','Muat ulang')}${button('keys','Keyboard')}${button('erase','Hapus')}${button('enter','Enter')}${button('menu','Menu browser')}</nav>
    <input id="keyboard" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Ketik di browser VPS">`
  document.body.append(box)
  document.body.classList.add('browsing')
  const get=q=>box.querySelector(q)
  get('strong').textContent=profile.name
  document.querySelector('main').inert=true
  const url=new URL('/api/remote',location.href)
  url.protocol=location.protocol==='https:'?'wss:':'ws:'
  url.search=new URLSearchParams({tab,profile:profile.id})
  const display=get('.display'),key=get('#keyboard'),sheet=get('#sheet')
  const rfb=new MobileRFB(display,url.href)
  rfb.scaleViewport=true
  rfb.resizeSession=true
  rfb.qualityLevel=5
  rfb.compressionLevel=5
  rfb.addEventListener('connect',()=>get('output').hidden=true)
  rfb.addEventListener('disconnect',()=>{
    if(!box.isConnected)return
    key.blur()
    get('output').hidden=false
    get('output').textContent='Browser terputus. Tekan tombol keluar di kiri bawah lalu coba lagi.'
  })
  const send=(sym,code)=>rfb.sendKey(sym,code)
  function shortcut(sym,code,alt=false){
    const mod=alt?0xffe9:0xffe3,side=alt?'AltLeft':'ControlLeft'
    rfb.sendKey(mod,side,true)
    send(sym,code)
    rfb.sendKey(mod,side,false)
  }
  const focus=()=>{key.value=' ';key.focus({preventScroll:true})}
  const actions={
    back:()=>shortcut(0xff51,'ArrowLeft',true),next:()=>shortcut(0xff53,'ArrowRight',true),
    reload:()=>send(0xffc2,'F5'),address:()=>{shortcut(108,'KeyL');focus()},
    tab:()=>{shortcut(116,'KeyT');focus()},tabs:()=>shortcut(0xff09,'Tab'),
    closeTab:()=>shortcut(119,'KeyW'),plus:()=>shortcut(61,'Equal'),minus:()=>shortcut(45,'Minus'),
    escape:()=>send(0xff1b,'Escape'),erase:()=>send(0xff08,'Backspace'),enter:()=>send(0xff0d,'Enter'),
    keys:()=>document.activeElement===key?key.blur():focus(),
    fullscreen:async()=>{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await box.requestFullscreen({navigationUI:'hide'})
    }
  }
  if(!document.fullscreenEnabled)get('#fullscreen').hidden=true
  for(const [id,action] of Object.entries(actions)){
    get('#'+id).onclick=()=>{
      sheet.hidden=true
      if(id==='fullscreen')action().catch(()=>{get('#fullscreen').hidden=true})
      else action()
    }
  }
  get('nav').onpointerdown=e=>{if(e.target.closest('#keys,#erase,#enter'))e.preventDefault()}
  // Keep Android's Back gesture inside the app when a remote session is open.
  history.pushState({cosmicViewer:true},'')
  const goBack=()=>{
    if(!sheet.hidden){sheet.hidden=true;history.pushState({cosmicViewer:true},'')}
    else close()
  }
  window.addEventListener('popstate',goBack)
  get('#exit').onclick=close
  get('#menu').onclick=()=>{sheet.hidden=!sheet.hidden}
  key.onfocus=()=>box.classList.add('typing')
  key.onblur=()=>{box.classList.remove('typing');key.value=''}
  key.oninput=e=>{
    if(e.isComposing)return
    if(e.inputType?.startsWith('delete'))actions.erase()
    else for(const c of key.value.replace(/^ /,'')){
      const n=c.codePointAt(0)
      send(n<=255?n:0x1000000+n)
    }
    key.value=' '
  }
  key.oncompositionend=()=>{
    if(key.value!==' ')key.oninput({inputType:'insertText'})
  }
  key.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();actions.enter()}
  }
  const canvas=get('canvas')
  // Let noVNC focus the remote display for mouse users only. On touch devices
  // the soft keyboard needs to keep its own focus through sequential taps.
  if(navigator.maxTouchPoints)rfb.focusOnClick=false
  const removeTouch=touchControls(canvas,actions,()=>{
    if(!sheet.hidden){sheet.hidden=true;return false}
    return true
  })
  const resize=()=>{
    const v=window.visualViewport
    box.style.height=Math.round(v?.height||innerHeight)+'px'
    box.style.top=Math.round(v?.offsetTop||0)+'px'
  }
  const vv=window.visualViewport||window
  vv.addEventListener('resize',resize)
  vv.addEventListener('scroll',resize)
  resize()
  return ()=>{
    vv.removeEventListener('resize',resize)
    vv.removeEventListener('scroll',resize)
    window.removeEventListener('popstate',goBack)
    if(history.state?.cosmicViewer)history.back()
    removeTouch()
    box.remove()
    rfb.disconnect()
    document.body.classList.remove('browsing')
    document.querySelector('main').inert=false
  }
}

function touchControls(canvas,actions,allow){
  let start,last,drag=false,pinch=0,dy=0,speed=0,frame,prev
  const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)
  function wheel(amount){
    dy+=amount
    const steps=Math.min(5,Math.floor(Math.abs(dy)/52))
    if(!steps)return
    const sign=Math.sign(dy)
    dy%=52
    for(let i=0;i<steps;i++)canvas.dispatchEvent(new WheelEvent('wheel',{
      clientX:start.x,clientY:start.y,deltaY:sign*50,cancelable:true,bubbles:true
    }))
  }
  function coast(now){
    const elapsed=Math.min(32,Math.max(1,now-prev))
    prev=now
    speed*=.89**(elapsed/16)
    if(Math.abs(speed)<.12)return
    wheel(speed*elapsed)
    frame=requestAnimationFrame(coast)
  }
  function handle(e){
    e.preventDefault()
    e.stopImmediatePropagation()
    const t=e.touches
    if(e.type==='touchcancel'){start=null;cancelAnimationFrame(frame);return}
    if(e.type==='touchstart'){
      cancelAnimationFrame(frame)
      if(!allow()){start=null;return}
      dy=speed=0
      drag=false
      pinch=t.length===2?distance(t):0
      start=last={x:t[0].clientX,y:t[0].clientY,time:e.timeStamp}
      return
    }
    if(!start)return
    if(pinch){
      if(t.length<2){start=null;return}
      const d=distance(t)
      if(Math.abs(d-pinch)>36){(d>pinch?actions.plus:actions.minus)();pinch=d}
      return
    }
    if(e.type==='touchmove'){
      const y=t[0].clientY
      if(!drag&&Math.hypot(t[0].clientX-start.x,y-start.y)<7)return
      drag=true
      speed=Math.max(-3,Math.min(3,(last.y-y)/Math.max(8,e.timeStamp-last.time)))
      wheel(last.y-y)
      last={y,time:e.timeStamp}
      return
    }
    if(drag){
      if(e.timeStamp-last.time<75){prev=performance.now();frame=requestAnimationFrame(coast)}
      return
    }
    const right=e.timeStamp-start.time>550
    for(const type of ['mousedown','mouseup'])(type==='mousedown'?canvas:window).dispatchEvent(new MouseEvent(type,{
      clientX:start.x,clientY:start.y,button:right?2:0,buttons:type==='mouseup'?0:right?2:1,
      bubbles:true,cancelable:true
    }))
    start=null
  }
  const events=['touchstart','touchmove','touchend','touchcancel']
  for(const ev of events)canvas.addEventListener(ev,handle,{capture:true,passive:false})
  return ()=>{
    cancelAnimationFrame(frame)
    for(const ev of events)canvas.removeEventListener(ev,handle,true)
  }
}
