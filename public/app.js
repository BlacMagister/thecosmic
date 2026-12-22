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
    if(submit.disabled) return
    submit.disabled=true
    status.textContent='Membuka ruang…'
    try {
      const response=await fetch('./welcome.json',{cache:'no-store'})
      if(response.status===404){
        status.textContent='Ruang belum diaktifkan oleh pemilik.'
        return
      }
      if(!response.ok) throw Error()
      const [salt,iv,data]=(await response.json()).map(s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)))
      const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(input.value),'PBKDF2',false,['deriveKey'])
      const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['decrypt'])
      const result=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,data)
      if(!form.isConnected) return
      screen.innerHTML='<small>✦ &nbsp; ORBIT PRIBADI</small><h1></h1><button>Kunci kembali</button>'
      screen.querySelector('h1').textContent=new TextDecoder().decode(result)
      screen.querySelector('button').onclick=lock
    } catch(err){
      status.textContent=err.name==='OperationError'?'Kata sandi salah atau data rusak.':'Gagal memuat data. Coba lagi.'
    } finally {
      input.value=''
      submit.disabled=false
    }
  }
}
lock()
addEventListener('pagehide',lock)
