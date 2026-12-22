const screen = document.querySelector('#screen')
const stars = document.createElement('canvas')
document.body.prepend(stars)
function draw() {
  const w = stars.width = innerWidth, h = stars.height = innerHeight
  const ctx = stars.getContext('2d')
  for(let i=0;i<w*h/1000;i++){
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
function lock(){
  screen.innerHTML = `<small>✦ &nbsp; AKSES PRIBADI</small>
    <h1>Masuk ke orbit</h1>
    <form><label for="pass">Kata sandi</label>
    <div><input id="pass" type="password" autocomplete="current-password" required placeholder="Masukkan kata sandi">
    <button type="button" aria-label="Tampilkan kata sandi">Lihat</button></div>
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
      const data=await api('login',{password:input.value})
      if(form.isConnected) openRoom(data.message)
    } catch(err){ status.textContent=err.message }
    finally { input.value=''; submit.disabled=false }
  }
}
async function api(action,body={}){
  const res=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!res.ok) throw Error(({
    401:action==='login'?'Kata sandi salah.':'Sesi berakhir. Masuk lagi.',
    429:'Terlalu banyak percobaan. Tunggu satu menit.',
    503:'Pemilik perlu menyiapkan D1 dan kata sandi di Cloudflare.'
  })[res.status] || 'Permintaan gagal. Coba lagi.')
  return res.json()
}
let timer
function openRoom(message){
  screen.innerHTML=`<small>✦ &nbsp; ORBIT PRIBADI</small><h1></h1>
    <form><label for="message">Pesan sambutan</label>
    <div><input id="message" required maxlength="300"></div>
    <button>Simpan pesan</button><p role="status"></p></form>
    <button id="logout">Kunci kembali</button>`
  const title=screen.querySelector('h1')
  const input=screen.querySelector('input')
  const status=screen.querySelector('p')
  const form=screen.querySelector('form')
  title.textContent=input.value=message
  form.onsubmit=async e=>{
    e.preventDefault()
    form.querySelector('button').disabled=true
    try {
      const data=await api('room',{message:input.value})
      title.textContent=data.message
      status.textContent='Pesan tersimpan.'
    } catch(err){ status.textContent=err.message }
    finally { form.querySelector('button').disabled=false }
  }
  screen.querySelector('#logout').onclick=()=>{
    clearTimeout(timer)
    lock()
    const notice=screen.querySelector('p')
    api('logout').catch(()=>notice.textContent='Sesi server belum ditutup. Coba masuk dan keluar lagi.')
  }
  timer=setTimeout(lock,3600000)
}
lock()
addEventListener('pagehide',()=>{ clearTimeout(timer); lock() })
