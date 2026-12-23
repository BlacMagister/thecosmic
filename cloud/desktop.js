import RFB from '@novnc/novnc'
export function show(profile,tab,close){
  const box=document.createElement('section')
  box.id='desktop'
  box.innerHTML=`<nav><button id="exit">‹ Kembali</button><strong></strong><button id="keys">Ketik</button><button id="erase">⌫</button><button id="enter">↵</button></nav>
  <section class="display"></section><output>Membuka browser profil…</output>
  <input id="keyboard" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Ketik di browser VPS">`
  document.body.append(box)
  const get=q=>box.querySelector(q)
  get('strong').textContent=profile.name
  document.querySelector('main').inert=true
  const url=new URL('/api/remote',location.href)
  url.protocol=location.protocol==='https:'?'wss:':'ws:'
  url.search=new URLSearchParams({tab,profile:profile.id})
  const rfb=new RFB(get('.display'),url.href)
  rfb.scaleViewport=true
  rfb.qualityLevel=5
  rfb.compressionLevel=5
  rfb.addEventListener('connect',()=>get('output').hidden=true)
  rfb.addEventListener('disconnect',()=>{
    if(!box.isConnected)return
    get('output').hidden=false
    get('output').textContent='Browser terputus. Kembali lalu coba lagi.'
  })
  const key=get('#keyboard')
  get('#keys').onclick=()=>{key.value=' ';key.focus()}
  key.oninput=e=>{
    if(e.inputType.startsWith('delete'))rfb.sendKey(0xff08)
    else for(const c of (e.data??key.value.slice(1))){
      const n=c.codePointAt(0)
      rfb.sendKey(n<=255?n:0x1000000+n)
    }
    key.value=' '
  }
  key.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();rfb.sendKey(0xff0d)}
  }
  get('#erase').onclick=()=>rfb.sendKey(0xff08)
  get('#enter').onclick=()=>rfb.sendKey(0xff0d)
  get('#exit').onclick=close
  const resize=()=>box.style.height=(window.visualViewport?.height||innerHeight)+'px'
  window.visualViewport?.addEventListener('resize',resize)
  resize()
  return ()=>{
    window.visualViewport?.removeEventListener('resize',resize)
    box.remove()
    rfb.disconnect()
    document.querySelector('main').inert=false
  }
}
