// The aerial view is a surveyed orthomosaic. The ground scene has its own
// metre-based frame and is deliberately identified separately in the UI.
window.visit=(()=>{
 const panel=$('#visit'),touch=$('#touchArea'),stick=$('#stick'),knob=stick.firstElementChild
 const height=$('#height'),hint=$('#groundHint'),change=$('#change')
 const frames=[60000,2400,720,256,96].map(size=>({size}))
 const hands=new Map(),keys=new Set()
 let active=false,garden=null,onFoot=false,level=1,east=0,south=0,yaw=0,pitch=.12
 let direction=[0,0],stickId,stepTime=0,transition=0,walking=0,quick=false,rest=0
 let phase=0,idle=0,lastFrame=0,motionScale=1,blocked=false
 let photoX=0,photoZ=0,span=180,showTrip=false,prevTap=0
 const {max,min,abs,cos,sin}=Math
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 function refresh(){if(active)draw()}
 function prepare(){
  for(const frame of frames){
   if(frame.img)continue
   const image=new Image()
   image.decoding='async'
   frame.img=image
   image.onload=()=>{frame.loaded=true;refresh()}
   image.onerror=()=>{frame.img=null;refresh()}
   image.src='land/sanur'+frame.size+'.webp'
  }
 }
 function stop(){
  cancelAnimationFrame(transition);transition=0;showTrip=false
 }
 function animate(ms,run,done){
  cancelAnimationFrame(transition)
  const start=performance.now()
  function step(now){
   if(!active)return
   const u=reduced?1:clamp((now-start)/ms,0,1)
   run(u*u*(3-2*u))
   motionFrame()
   if(u<1)transition=requestAnimationFrame(step)
   else{transition=0;done?.()}
  }
  transition=requestAnimationFrame(step)
 }
 function motionFrame(){
  quick=true;clearTimeout(rest);refresh()
  rest=setTimeout(()=>{
   if(walking||transition)return
   lastFrame=0;quick=false;refresh()
  },190)
 }
 function start(atSite=false,instant=false){
  if(active)return
  if(!instant)prepare()
  const enter=()=>{
   stopMotion();clearTimeout(timer)
   terrainJob=null
   for(const r of requests.values())r.abort()
   active=showTrip=true;panel.hidden=false
   document.body.classList.add('visiting')
   const initial=min(22400*min(W,H)/f,58000*min(W,H)/max(W,H))
   if(!garden)garden=buildGarden()
   if(instant){descend(true);return}
   showPhoto(initial)
   animate(2800,t=>{span=initial*(49/initial)**t},descend)
  }
  if(atSite===true||instant)enter()
  else goBody(bodies[0],minHeight(bodies[0]),sanur[1],sanur[2],enter)
 }
 function showPhoto(size=150){
  clearTimeout(idle);setQuiet(false)
  prepare();onFoot=false;panel.classList.remove('garden')
  photoX=photoZ=0;span=size
  $('#kind').textContent='FOTO DRONE · 2026'
  change.textContent='Masuk taman 3D · 1 m　↓'
  refresh()
 }
 function descend(instant=false){
  stop()
  onFoot=true;panel.classList.add('garden')
  $('#kind').textContent='ILUSTRASI 3D'
  change.textContent='Lihat foto drone　↗'
  blocked=false;east=0;south=9;yaw=0;level=32;pitch=-1.36
  if(instant){level=1;pitch=.13;refresh();return}
  animate(2350,t=>{
   level=32**(1-t)
   pitch=-1.36+1.49*t
  })
 }
 function leave(){
  stop();halt();setQuiet(false);clearTimeout(idle);active=false;panel.hidden=true
  document.body.classList.remove('visiting')
  $('#sky').style.opacity='1';overlay.style.visibility='visible'
  c.style.visibility='visible'
  if(location.hash==='#sanur')history.replaceState(null,'',location.pathname+location.search)
  hands.clear();prevTap=0;tapStart=null
  // Restore both canvas sizes, even if only the Three.js canvas changed.
  renderer.setSize(c.width,c.height,false)
  loadOrbit();tickSky();home()
 }
 function photo(W,H){
  const px=min(W,H)/span
  const hx=W/(2*px),hz=H/(2*px)
  const limitX=max(0,360-hx),limitZ=max(0,490-hz)
  photoX=clamp(photoX,-limitX,limitX);photoZ=clamp(photoZ,-limitZ,limitZ)
  ctx.fillStyle='#102839';ctx.fillRect(0,0,W,H)
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality=quick?'medium':'high'
  let central
  // Avoid uploading and scaling the entire pyramid underneath an opaque tile.
  const extent=max(abs(photoX)+hx,abs(photoZ)+hz)
  const visible=frames.filter(frame=>frame.loaded&&(frame.size*px>=100||frame.size===60000))
  const first=visible.findLastIndex(frame=>frame.size!==2400&&frame.size>=extent*2)
  for(const frame of visible.slice(max(0,first))){
   const size=frame.size*px
   ctx.drawImage(frame.img,W/2-photoX*px-size/2,H/2-photoZ*px-size/2,size,size)
   if(max(abs(photoX),abs(photoZ))<frame.size/2)central=frame
  }
  const unit=span>12000?2000:span>4000?1000:span>700?200:span>180?50:span>60?20:span>24?5:2
  const lineX=W*.05,lineY=H*.76
  ctx.shadowColor='black';ctx.shadowBlur=3;ctx.strokeStyle='white';ctx.lineWidth=2
  ctx.beginPath();ctx.moveTo(lineX,lineY-6);ctx.lineTo(lineX,lineY)
  ctx.lineTo(lineX+unit*px,lineY);ctx.lineTo(lineX+unit*px,lineY-6);ctx.stroke()
  ctx.font='600 12px Arial';ctx.textAlign='left';ctx.fillStyle='white';ctx.fillText(unit+' m',lineX,lineY-12)
  ctx.shadowBlur=0
  const res=central?Math.round(central.size/central.img.width*100):null
  const satellite=central?.size===60000
  $('#kind').textContent=satellite?'LANDSAT · 2000':'FOTO DRONE · 2026'
  $('#credit').textContent=(extent>360?'NASA GIBS · ':'')+'Foto © BPBD · OpenAerialMap · CC BY 4.0'
  height.textContent=satellite?'Detail pusat ≈ 31 m/piksel':res?'Detail pusat ≈ '+res+' cm/piksel':'Memuat citra Sanur…'
  hint.textContent=!res?'Menunggu foto drone':showTrip?'Ketuk foto untuk berhenti':'Geser foto · Cubit untuk zoom'
 }
 function paint(now){
  const W=innerWidth,H=innerHeight
  c.style.visibility='hidden';overlay.style.visibility=onFoot?'hidden':'visible'
  if(quick&&onFoot){
   const dt=now-lastFrame
   if(lastFrame&&dt>40)motionScale=max(.7,motionScale-.1)
   else if(lastFrame&&dt<24)motionScale=min(1,motionScale+.05)
   lastFrame=now
  }
  const dpr=min(devicePixelRatio,quick?(onFoot?motionScale:1):1.8,Math.sqrt((quick?920000:1800000)/(W*H)))
  const w=Math.round(W*dpr),h=Math.round(H*dpr)
  if(!onFoot){
   if(overlay.width!==w||overlay.height!==h){overlay.width=w;overlay.height=h}
   ctx.setTransform(dpr,0,0,dpr,0,0)
   photo(W,H);return
  }
  if(renderer.domElement.width!==w||renderer.domElement.height!==h)renderer.setSize(w,h,false)
  garden.render(east,level+.067,south,yaw,pitch,quick,reduced?0:now*.001)
  clearTimeout(idle)
  if(!quick&&!reduced&&!document.hidden&&!dialog.open){
   // Let slower GPUs finish before animating the breeze and pond again.
   requestAnimationFrame(t=>{
    if(onFoot&&active&&!quick&&t-now<110&&!walking&&!transition&&!dialog.open){
     idle=setTimeout(refresh,Math.max(44,2*(t-now)))
    }
   })
  }
  height.textContent='↑ '+level.toLocaleString('id',{maximumFractionDigits:1})+' m'
  hint.classList.toggle('blocked',blocked)
  hint.textContent=blocked?'Geser ke jalur terbuka atau ketuk ◎':level>1.08?'Cubit untuk mengubah ketinggian':'Geser untuk menoleh · Joystick untuk jalan'
 }
 function free(a,b,h=level){
  if(h<1.4&&abs(a)>1.1&&abs(a)<9.25&&abs(b)<11.04)return false
  return garden.collisions.every(([x,z,r,d,top])=>h>top+.3||abs(a-x)>r+.12||abs(b-z)>d+.12)
 }
 function move(dx,dz){
  blocked=false
  const a=clamp(east+cos(yaw)*dx+sin(yaw)*dz,-21,21)
  const b=clamp(south-sin(yaw)*dx+cos(yaw)*dz,-25,25)
  if(free(a,south))east=a
  if(free(east,b))south=b
  motionFrame()
 }
 function walk(now){
  if(!onFoot||!active)return
  const dt=clamp((now-stepTime)/1000,0,.12);stepTime=max(stepTime,now)
  const dx=direction[0]+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)
  const dz=direction[1]+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0)
  const step=dt*min(10,2.9+level*.24)/max(1,Math.hypot(dx,dz))
  move(dx*step,dz*step)
  walking=requestAnimationFrame(walk)
 }
 function beginWalk(){
  stop()
  if(!walking){stepTime=performance.now()-16;walk(performance.now())}
 }
 function halt(){
  if(walking&&active)motionFrame()
  cancelAnimationFrame(walking);walking=0
  keys.clear();direction=[0,0];stickId=undefined;knob.style.transform=''
 }
 function joystick(e){
  const box=stick.getBoundingClientRect(),a=e.clientX-box.left-box.width/2,b=e.clientY-box.top-box.height/2
  const div=max(30,Math.hypot(a,b))
  direction=[a/div,b/div];knob.style.transform='translate('+direction[0]*28+'px,'+direction[1]*28+'px)'
  beginWalk()
 }
 stick.onpointerdown=e=>{stickId=e.pointerId;stick.setPointerCapture(e.pointerId);joystick(e)}
 stick.onpointermove=e=>{if(e.pointerId===stickId)joystick(e)}
 stick.onpointercancel=stick.onpointerup=halt
 window.addEventListener('blur',halt)
 window.addEventListener('keydown',e=>{
  if(!active||dialog.open)return
  if(e.key==='Escape'){leave();return}
  if(onFoot&&/^(a|s|d|w|arrowup|arrowdown|arrowleft|arrowright)$/i.test(e.key)){
   e.preventDefault();keys.add(e.key.toLowerCase());beginWalk()
  }
 })
 window.addEventListener('keyup',e=>{
  keys.delete(e.key.toLowerCase())
  if(!keys.size&&stickId==null)halt()
 })
 function zoom(factor,u=innerWidth/2,v=innerHeight/2){
  stop()
  if(onFoot){
   const next=clamp(level/factor,1,34)
   blocked=!free(east,south,next)
   if(!blocked){
    pitch=clamp(pitch-1.49*Math.log(next/level)/Math.log(34),-1.54,1.48)
    level=next
   }
   if(factor<1&&level>=34){halt();showPhoto(50)}
  }else{
   const maxSpan=min(22500,58000*min(innerWidth,innerHeight)/max(innerWidth,innerHeight))
   if(span>=maxSpan&&factor<.99){leave();return}
   const newSpan=clamp(span/factor,15,maxSpan)
   photoX+=(u-innerWidth/2)*(span-newSpan)/min(innerWidth,innerHeight)
   photoZ+=(v-innerHeight/2)*(span-newSpan)/min(innerWidth,innerHeight)
   if(span===15&&factor>1.01){hands.clear();descend();return}
   span=newSpan
  }
  motionFrame()
 }
 function drag(dx,dy,two=false){
  const d=min(innerWidth,innerHeight)
  if(!onFoot){photoX+=dx*span/d;photoZ-=dy*span/d}
  else if(two)move(dx*max(level,4)/d,-dy*max(level,4)/d)
  else{yaw-=dx*1.4/d;pitch=clamp(pitch+dy*1.4/d,-1.54,1.48)}
  motionFrame()
 }
 function pair(){
  const [a,b]=hands.values()
  return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
 }
 let tapStart
 touch.onpointerdown=e=>{
  stop();hands.set(e.pointerId,e);touch.setPointerCapture(e.pointerId)
  tapStart=hands.size===1?e:null;refresh()
 }
 touch.onpointermove=e=>{
  const old=hands.get(e.pointerId)
  if(!old)return
  const p=hands.size===2?pair():null
  hands.set(e.pointerId,e)
  if(p){
   const n=pair()
   const wasOnFoot=onFoot
   if(p.d>4&&n.d>4)zoom(n.d/p.d,n.x,n.y)
   if(active&&wasOnFoot===onFoot)drag(n.x-p.x,n.y-p.y,true)
  }else if(hands.size===1)drag(e.clientX-old.clientX,e.clientY-old.clientY)
 }
 touch.onpointercancel=e=>{hands.delete(e.pointerId);tapStart=null}
 touch.onpointerup=e=>{
  if(tapStart&&Math.hypot(tapStart.clientX-e.clientX,tapStart.clientY-e.clientY)<6){
   if(e.timeStamp-prevTap<320&&prevTap)zoom(2,e.clientX,e.clientY)
   prevTap=e.timeStamp
  }
  hands.delete(e.pointerId);tapStart=null
 }
 touch.onwheel=e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY*.002,-.45,.45)),e.clientX,e.clientY)}
 $('#nearer').onclick=()=>zoom(2)
 $('#higher').onclick=()=>zoom(.5)
 $('#aim').onclick=()=>{
  stop();halt()
  if(onFoot){blocked=false;level=1;east=0;south=9;yaw=0;pitch=.13}
  else showPhoto()
  refresh()
 }
 function setQuiet(quiet){
  panel.classList.toggle('quiet',quiet)
  $('#quiet').setAttribute('aria-pressed',quiet)
  $('#quiet').setAttribute('aria-label',quiet?'Tampilkan kontrol':'Sembunyikan kontrol')
 }
 $('#quiet').onclick=()=>setQuiet(!panel.classList.contains('quiet'))
 $('#daytime').onclick=()=>{
  phase=(phase+1)%3
  garden.lighting(phase)
  $('#daytime span').textContent=['Pagi','Siang','Senja'][phase]
  refresh()
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
 dialog.addEventListener('close',refresh)
 $('#leave').onclick=leave
 change.onclick=()=>{stop();halt();if(onFoot)showPhoto();else descend()}
 $('#land').onclick=()=>start()
 $('#source').onclick=()=>{
  stop();halt()
  showPanel('<small>BALI · INDONESIA</small><h2>Sanur</h2><p>Citra satelit Landsat WELD tahun 2000 dari NASA GIBS melengkapi tepi area pemetaan. BPBD mengambil foto drone pada 10–17 Juni 2026 untuk pemetaan risiko tsunami. Resolusi sumber sekitar 5 cm per piksel. Citra telah dipotong, diproyeksikan ulang dan dikompresi. Ketajaman berubah sesuai area.</p><p><a href="https://api.openaerialmap.org/meta/6a6a4bbd7db1a530ba4f5bed">BPBD · OpenAerialMap</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p><p>Taman 3D adalah ilustrasi bebas yang terinspirasi Bali. Pepohonan, bangunan, dan jalur tidak mewakili kondisi asli. Kamera terendah berada 1 meter di atas jalur batu. Gunakan joystick atau WASD untuk berjalan dan geser layar untuk menoleh. Tombol + dan − mengatur ketinggian. ◎ kembali ke titik awal.</p><p>Ketuk tombol cahaya untuk berganti antara pagi, siang, dan senja. Bentuk, bahan, air, dan langit taman dibuat melalui kode Three.js dan shader WebGL. <a href="land/credits.txt">Daftar sumber</a>.</p>')
 }
 return {start,paint,get active(){return active},get state(){return {level,east,south,yaw,pitch,span,onFoot,showTrip,phase,photoX}}}
})()

if(location.hash==='#sanur')window.visit.start(false,true)
