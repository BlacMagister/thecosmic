const screen = document.querySelector('#screen')
const stars = document.createElement('canvas')
document.body.prepend(stars)
function draw() {
  const w = stars.width = innerWidth, h = stars.height = innerHeight
  const ctx = stars.getContext('2d')
  for(let i=0;i<Math.min(1600,w*h/1000);i++){
    const x=Math.random()*w,y=Math.random()*h,r=Math.random()**4+0.4
    ctx.fillStyle='rgba(220,235,255,'+(0.2+Math.random()*0.75)+')'
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
    if(i%90===0){
      ctx.fillRect(x-4,y,9,1)
      ctx.fillRect(x,y-4,1,9)
    }
  }
}
draw()
addEventListener('resize',draw)
let desktop
function closeDesktop(){desktop?.();desktop=null}
addEventListener('pagehide',closeDesktop)
function lock(){
  closeDesktop()
  current=null; clearTimeout(delay); clearTimeout(expiry); sessionStorage.removeItem("orbit.profile"); screen.className=""
  screen.innerHTML = `<small>✦ &nbsp; AKSES PRIBADI</small>
    <h1>Masuk ke orbit</h1>
    <form><label for="pass">Kata sandi</label>
    <div><input id="pass" type="password" autocomplete="current-password" required placeholder="Masukkan kata sandi">
    <button type="button" aria-label="Tampilkan kata sandi">Lihat</button></div>
    <label class="remember"><input type="checkbox" id="remember"> Ingat perangkat ini</label>
    <button type="submit">Buka ruang <span>→</span></button>
    <p role="status"></p></form>`
  const input = screen.querySelector('input')
  const toggle = screen.querySelector('button')
  toggle.onclick = ()=>{
    const show = input.type==='password'
    input.type=show?'text':'password'
    toggle.textContent=show?'Sembunyikan':'Lihat'
    toggle.setAttribute('aria-label',toggle.textContent+' kata sandi')
  }
  const form = screen.querySelector('form')
  const status = form.querySelector('p')
  const submit = form.querySelector('[type=submit]')
  form.onsubmit=async e=>{
    e.preventDefault()
    submit.disabled=true
    status.textContent='Membuka ruang…'
    try {
      const data=await api('login',{password:input.value,remember:document.querySelector('#remember').checked})
      if(form.isConnected) picker(data)
    } catch(err){status.textContent=err.message}
    finally {input.value='';submit.disabled=false}
  }
}
const $=s=>screen.querySelector(s)
const tab=(performance.getEntriesByType('navigation')[0]?.type==='reload' && sessionStorage.getItem('orbit.tab')) || crypto.randomUUID()
sessionStorage.setItem('orbit.tab',tab)
const channel=new BroadcastChannel('orbit-lock')
const planets=['Biru','Ungu','Jingga','Hijau','Merah','Emas','Merah muda','Es']
const planet=i=>'<i class="planet p'+i+'"></i>'
let current,delay,expiry,busy=false
channel.onmessage=()=>lock()
function notice(text){const p=$('[role=status]');if(p)p.textContent=text}
async function api(action,body={}){
  const res=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...body,tab}),signal:AbortSignal.timeout(15000)})
  if(res.status===401&&action!=='login'&&action!=='pair'){lock();throw Error('Masuk untuk membuka profil.')}
  if(!res.ok) throw Error(({
    400:'Periksa isian dan panjang catatan.',
    401:'Kata sandi salah.',
    409:action==='room'?'Versi berubah. Salin catatanmu sebelum memuat ulang.':'Nama profil sudah dipakai.',
    413:'Ruang penuh. Kurangi catatan atau tautan.',
    429:'Tunggu satu menit sebelum mencoba lagi.',
    503:'Konfigurasi server belum siap.'
  })[res.status]||'Permintaan gagal. Coba lagi.')
  const data=await res.json()
  if(data.expires){
    clearTimeout(expiry)
    const ms=data.expires*1000-Date.now()
    if(ms<2e9) expiry=setTimeout(lock,Math.max(0,ms))
  }
  return data
}
async function run(fn){
  if(busy)return
  busy=true
  screen.setAttribute('aria-busy','true')
  screen.inert=true
  try{await fn()}catch(e){notice(e.message)}
  finally{busy=false;screen.inert=!!desktop;screen.removeAttribute('aria-busy')}
}
function wireLock(){
  $('#logout').onclick=()=>run(async()=>{
    try{await flush()}catch(err){if(!confirm('Perubahan gagal disimpan. Tetap kunci dan buang perubahan lokal?')) throw err}
    await api('logout')
    lock()
    channel.postMessage('lock')
  })
}
const footer='<p role="status"></p><button class="plain" id="logout">Kunci kembali</button>'
function picker(data){
  current=null
  sessionStorage.removeItem('orbit.profile')
  screen.className='wide picker'
  screen.innerHTML=`<small>✦ &nbsp; ORBIT PRIBADI</small><h1>Pilih profil</h1>
    <section class="grid"></section><button class="plain" id="manage">Kelola profil</button>${footer}`
  let editing=false
  for(const profile of data.profiles){
    const b=document.createElement('button')
    b.className='card'
    b.innerHTML=planet(profile.avatar)
    b.append(profile.name)
    b.onclick=()=>editing?editor(data,profile):run(()=>enter(profile.id,true))
    $('.grid').append(b)
  }
  $('.grid').insertAdjacentHTML('beforeend','<button class="card" id="add"><i>+</i>Tambah profil</button>')
  $('#add').onclick=()=>editor(data)
  $('#manage').onclick=()=>{
    editing=!editing
    $('h1').textContent=editing?'Edit profil':'Pilih profil'
    $('#manage').textContent=editing?'Selesai':'Kelola profil'
  }
  wireLock()
}
function editor(data,item){
  screen.className=''
  screen.innerHTML=`<small>✦ &nbsp; PROFIL</small><h1>${item?'Edit':'Tambah'} profil</h1>
    <form><label for="name">Nama profil</label><div><input id="name" required maxlength="32" autocomplete="off"></div>
    <fieldset><legend>Pilih planet</legend>${planets.map((name,i)=>`<label title="${name}"><input type="radio" name="avatar" aria-label="${name}" value="${i}" ${i===(item?.avatar??0)?'checked':''}>${planet(i)}</label>`).join('')}</fieldset>
    <button>Simpan profil</button></form><p role="status"></p><button class="plain">Batal</button>`
  $('#name').value=item?.name||''
  $('.plain').onclick=()=>picker(data)
  $('form').onsubmit=e=>{
    e.preventDefault()
    run(async()=>picker(await api(item?'edit':'create',{name:$('#name').value,avatar:Number($(':checked').value),profile:item?.id})))
  }
}
function dirty(){
  current.dirty=true
  notice('Belum tersimpan')
  clearTimeout(delay)
  delay=setTimeout(()=>flush().catch(e=>notice(e.message)),700)
}
async function flush(){
  const c=current
  if(!c)return
  clearTimeout(delay)
  while(c.pending)await c.pending
  while(c.dirty&&c===current){
    c.dirty=false
    notice('Menyimpan…')
    c.pending=api('room',{profile:c.id,version:c.version,ticket:c.ticket,message:c.message,content:c.content})
      .then(data=>{c.version=data.version})
      .catch(err=>{c.dirty=true;throw err})
      .finally(()=>{c.pending=null})
    await c.pending
    if(!c.dirty)notice('Tersimpan')
  }
}
async function enter(profile,launch=false){
  const c=await api('open',{profile})
  current=c
  sessionStorage.setItem('orbit.profile',profile)
  c.content={notes:'',links:[],...JSON.parse(c.content)}
  screen.className='wide room'
  screen.innerHTML=`<section class="toolbar">${planet(c.avatar)}<strong></strong><button class="plain" id="switch">Ganti profil</button></section>
    <button id="browser">Buka Claude di VPS ↗</button>
    <details id="pair"><summary>Hubungkan VPS</summary>
      Gunakan kode dari terminal VPS milikmu. Mengganti koneksi akan memutus VPS sebelumnya.
      <form id="binding"><div><input type="password" required minlength="64" maxlength="64" placeholder="Kode VPS" aria-label="Kode VPS" autocomplete="off"></div>
      <div><input type="password" required placeholder="Kata sandi The Cosmic" aria-label="Kata sandi The Cosmic" autocomplete="off"></div>
      <button>Hubungkan</button><p role="alert"></p></form></details>
    <h1></h1><button class="plain" id="rename">Ubah sambutan</button>
    <label for="notes">Catatan</label><textarea id="notes" maxlength="30000" placeholder="Tulis sesuatu…"></textarea>
    <section class="toolbar"><b>Tautan favorit</b><button class="plain" id="plus">+ Tambah</button></section>
    <form hidden><div><input required maxlength="80" aria-label="Nama tautan" placeholder="Nama tautan"></div>
    <div><input required maxlength="2048" inputmode="url" aria-label="Alamat situs" placeholder="https://…"></div><button>Simpan tautan</button></form>
    <section id="links"></section>${footer}`
  $('strong').textContent=c.name
  $('h1').textContent=c.message
  $('#rename').onclick=()=>{
    const value=prompt('Pesan sambutan',c.message)?.trim()
    if(!value)return
    if(value.length>300)return notice('Maksimal 300 karakter.')
    $('h1').textContent=c.message=value
    dirty()
  }
  $('#notes').value=c.content.notes
  $('#notes').oninput=e=>{c.content.notes=e.target.value;dirty()}
  function links(){
    const list=$('#links')
    list.replaceChildren()
    c.content.links.forEach(({name,url},i)=>{
      if(!/^https?:\/\//i.test(url))return
      const a=document.createElement('a')
      a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.textContent=name+' ↗'
      const b=document.createElement('button')
      b.className='plain';b.textContent='×';b.setAttribute('aria-label','Hapus '+name)
      b.onclick=()=>{if(confirm('Hapus tautan '+name+'?')){c.content.links.splice(i,1);links();dirty()}}
      list.append(a,b)
    })
  }
  links()
  const form=$('form[hidden]')
  $('#plus').onclick=()=>{form.hidden=!form.hidden;$('#plus').textContent=form.hidden?'+ Tambah':'Batal'}
  form.onsubmit=e=>{
    e.preventDefault()
    const name=form.elements[0].value.trim()
    let url=form.elements[1].value.trim()
    if(!url.includes(':'))url='https://'+url
    if(!name||!/^https?:\/\//i.test(url)||!URL.canParse(url)||url.length>2048)return notice('Periksa nama dan alamat situs.')
    if(c.content.links.length>=100)return notice('Maksimal 100 tautan.')
    c.content.links.push({name,url})
    form.reset();$('#plus').click();links();dirty()
  }
  $('#switch').onclick=()=>run(async()=>{await flush();picker(await api('list'))})
  wireLock()
  async function browse(auto=false){
    await flush()
    const state=await api('status')
    if(current!==c)return
    if(!state.online){
      if(!auto){$('#pair').open=true;notice('VPS belum tersambung.')}
      return
    }
    if(state.busy)return notice('Browser aktif di tab lain. Tekan Kembali di tab itu dahulu.')
    const {show}=await import('./desktop.js')
    if(current===c)desktop=show(c,tab,closeDesktop)
  }
  $('#browser').onclick=()=>run(()=>browse())
  $('#binding').onsubmit=e=>{
    e.preventDefault()
    const form=e.target
    run(async()=>{
      try{
        await api('pair',{key:form.elements[0].value.trim(),password:form.elements[1].value})
        form.querySelector('p').textContent='Kode tersimpan. Tunggu sekitar 15 detik lalu tekan Buka Claude.'
      }catch(err){form.querySelector('p').textContent=err.message}
      finally{form.reset()}
    })
  }
  if(launch)await browse(true)
}
addEventListener('beforeunload',e=>{if(current?.dirty||current?.pending){e.preventDefault();e.returnValue=true}})
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush().catch(e=>notice(e.message))})
const last=Number(sessionStorage.getItem('orbit.profile'))
screen.textContent='Membuka orbit…'
try{
  if(last)await enter(last)
  else picker(await api('list'))
}catch(e){lock();if(e.message!=='Masuk untuk membuka profil.')notice(e.message)}
