// NASA PSCompPars coordinates are equatorial J2000, distances in parsecs.
// Use the same ecliptic axes and AU as the solar view.
let catalogue,loading,systems=[],entries=[],shown=[],selected=null

const sol={host:'Matahari',pc:0,X:0,Y:0,Z:0,planets:[]}
const archive='https://exoplanetarchive.ipac.caltech.edu/'
const methods={'Radial Velocity':'Kecepatan radial','Imaging':'Pencitraan','Transit Timing Variations':'Variasi waktu transit','Microlensing':'Pelensaan mikro','Astrometry':'Astrometri','Orbital Brightness Modulation':'Modulasi kecerahan orbit','Eclipse Timing Variations':'Variasi waktu gerhana','Pulsar Timing':'Waktu denyut pulsar','Pulsation Timing Variations':'Variasi waktu pulsasi','Disk Kinematics':'Kinematika cakram'}
function loadCatalog(){
 if(loading)return loading
 loading=fetch('catalog.json').then(r=>{
  if(!r.ok)throw Error(r.status)
  return r.json()
 }).then(data=>{
  const eps=23.43929111*rad
  for(const h of data.systems){
   for(const p of h.planets)entries.push({h,p,key:key(h.host+' '+p.name)})
   if(!h.pc)continue
   const a=h.ra*rad,b=h.dec*rad,r=h.pc*PC
   const y=r*Math.cos(b)*Math.sin(a),north=r*Math.sin(b)
   h.X=r*Math.cos(a)*Math.cos(b)
   h.Y=-y*Math.cos(eps)-north*Math.sin(eps)
   h.Z=north*Math.cos(eps)-y*Math.sin(eps)
   systems.push(h)
  }
  catalogue=data;draw()
 }).catch(()=>{loading=null;draw()})
 return loading
}
function key(s){return s.toLowerCase().replace(/[^a-z0-9]/g,'').replace('centauri','cen')}
function escapeHTML(s){
 const t=document.createElement('span');t.textContent=String(s);return t.innerHTML
}
function dist(h){return h.pc?number(h.pc*PC/LY,5)+' tahun cahaya':'Jarak belum tersedia'}
function showPanel(html){
 article.innerHTML=html
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
function row(parent,title,detail,fn){
 const b=document.createElement('button'),meta=document.createElement('span')
 b.className='row';b.textContent=title;meta.textContent=detail;b.append(meta)
 b.onclick=fn;parent.append(b)
}
function go(title,fn){
 action(title,fn);article.lastChild.className='go'
}
let lastQuery=''
async function openSearch(query=''){
 lastQuery=query
 showPanel('<small>NASA EXOPLANET ARCHIVE</small><h2>Cari planet</h2><input id=query placeholder="Proxima Cen b, TRAPPIST-1…" aria-label="Nama planet atau bintang" autocomplete=off><p id=count>Memuat katalog…</p><div id=results></div>')
 const input=$('#query'),results=$('#results')
 input.value=query
 const render=()=>{
  const q=key(input.value);lastQuery=input.value
  const hits=entries.filter(e=>e.key.includes(q))
  results.replaceChildren()
  for(const b of objects){
   if(key(b.name).includes(q)||key(astroNames[b.i]).includes(q))row(results,b.name,'Tata Surya',()=>{
    dialog.close();goBody(b)
   })
  }
  const count=$('#count')
  count.textContent=q?hits.length.toLocaleString('id')+' eksoplanet cocok':catalogue.count.toLocaleString('id')+' planet · '+catalogue.systems.length.toLocaleString('id')+' sistem · terdekat dahulu'
  let index=0
  function more(){
   const page=hits.slice(index,index+40)
   for(const {h,p} of page)row(results,p.name,dist(h),()=>detailPanel(h,p))
   index+=page.length
   if(index<hits.length){
    const next=document.createElement('button')
    next.textContent='Lihat lainnya';next.onclick=()=>{next.remove();more()};results.append(next)
   }
  }
  more();results.scrollTop=0
 }
 await loadCatalog()
 if(!input.isConnected)return
 if(!catalogue){
  $('#count').textContent='Katalog gagal dimuat.'
  action('Coba lagi',()=>openSearch(query));return
 }
 input.oninput=render;render()
 go('Jelajahi peta bintang',()=>flyTo(null))
 action('Tentang data',starHelp)
}
function field([value,lim,calc],unit,estimated=false){
 if(value==null)return 'Belum tersedia'
 return (lim===1?'&lt; ':lim===-1?'&gt; ':'')+number(value,6)+' '+unit+((calc||estimated)?' (estimasi)':'')
}
function detailPanel(h,p=h.planets[0]){
 const e=escapeHTML
 const error=h.pc&&h.plus!=null&&h.minus!=null?' (+'+number(h.plus*PC/LY,2)+' / −'+number(Math.abs(h.minus)*PC/LY,2)+')':''
 const rows=[
  ['Bintang induk',e(h.host)],
  ['Jarak sistem',dist(h)+error],
  ['Tahun penemuan',p.year],
  ['Metode',e(methods[p.method]||p.method)],
  ['Periode orbit',field(p.period,'hari')],
  ['Semi-mayor orbit',field(p.axis,'AU')],
  ['Jari-jari',field(p.radius,'× Bumi')],
  [p.source==='Msini'?'Massa minimum':'Massa',field(p.mass,'× Bumi',p.source==='M-R relationship')],
  ['Asensio rekta',number(h.ra,7)+'°'],['Deklinasi',number(h.dec,7)+'°']
 ]
 showPanel('<small>EKSOPLANET · J2000</small><h2>'+e(p.name)+'</h2><dl>'+rows.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+'</dl><p>Jarak mengacu pada sistem bintang. Letak planet di orbit dan tampilan permukaannya tidak ditampilkan.</p>')
 if(h.pc)go('Lihat arah sistem',()=>flyTo(h,p))
 if(h.pc&&axes(h).includes(p))action('Bandingkan ukuran orbit',()=>openChart(h,p))
 for(const other of h.planets)if(other!==p)row(article,other.name,'Sistem yang sama',()=>detailPanel(h,other))
 action('Kembali ke pencarian',()=>openSearch(lastQuery))
 const link=document.createElement('p')
 link.innerHTML='<a target=_blank rel=noopener href="'+archive+'overview/'+encodeURIComponent(p.name)+'">NASA Exoplanet Archive ↗</a> · '+catalogue.date
 article.append(link)
}
// Exoplanets generally lack sufficient orbital orientation and phase data.
// Draw measured semi-major axes as a ruler, never as current planet positions.
let focusPlanet=null,chart=null
function axes(h){
 return h.planets.filter(p=>p.axis[0]>0&&!p.axis[1]).sort((a,b)=>a.axis[0]-b.axis[0])
}
function openChart(h,p){
 stopMotion()
 selected=h
 const list=axes(h)
 if(!list.length)return
 focusPlanet=list.includes(p)?p:list[0]
 const max=list.at(-1).axis[0],min=list[0].axis[0]
 chart={list,range:max*1.25,max,min,offset:0,targets:[]}
 draw()
}
function exitChart(){
 chart=null;draw()
}
function zoomChart(factor){
 if(factor<1&&chart.range>=2*chart.max){exitChart();return}
 chart.range=clamp(chart.range/factor,chart.min*.6,chart.max*3)
 chart.offset=clamp(chart.offset,0,Math.max(0,chart.max-chart.range*.75))
 draw()
}
function drawChart(W,H){
 const h=selected,labels=chart.list
 const left=W*.1,right=W*.9,mid=H*.51
 const range=chart.range,px=(right-left)/range
 const start=left-chart.offset*px
 chart.px=px;chart.targets=[]
 $('#turn').hidden=true
 $('#system').hidden=false;$('#system').textContent='← Peta bintang'
 $('small').textContent='SKALA ORBIT · '+h.host
 $('h1').textContent=focusPlanet.name
 $('output').textContent=number(focusPlanet.axis[0],6)+' AU · '+number(focusPlanet.axis[0]*AU,5)+' km'+(focusPlanet.axis[2]?' (estimasi)':'')
 msg.textContent='Sumbu semi-mayor · Ketuk nama untuk data'
 ctx.save()
 ctx.font='12px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.strokeStyle='#88cbdd99';ctx.lineWidth=1
 ctx.beginPath();ctx.moveTo(left,mid);ctx.lineTo(right,mid);ctx.stroke()
 const step=10**Math.floor(Math.log10(range))
 const size=step*(range/step<2?.5:range/step>6?2:1)
 for(let t=Math.ceil(chart.offset/size);t*size<=chart.offset+range;t++){
  const u=start+t*size*px
  ctx.fillStyle='#7995b3';ctx.fillRect(u,mid-4,1,8)
  ctx.fillText(number(t*size,4),u,mid+18)
 }
 ctx.fillText('AU',right+17,mid+18)
 if(start>=12){
  ctx.shadowColor='#ffc272';ctx.shadowBlur=18;circle(start,mid,6,'#ffdf9b');ctx.shadowBlur=0
  ctx.fillStyle='#ffdf9b';ctx.fillText('Induk',start,mid-18)
 }
 const visible=labels.filter(p=>{
  const X=start+p.axis[0]*px
  return X>=left-1&&X<=right+1
 })
 const stepY=Math.min(36,H*.158/Math.ceil(Math.max(1,visible.length)/2))
 visible.forEach((p,i)=>{
  const u=start+p.axis[0]*px,up=i%2===0
  const v=mid+(up?-1:1)*(H*.075+Math.floor(i/2)*stepY)
  const b=Math.min(W*.41,ctx.measureText(p.name).width/2+12)
  const a=clamp(u,b+6,W-b-6)
  const chosen=p===focusPlanet
  ctx.strokeStyle=chosen?'#9bf2ff':'#6383a9';ctx.beginPath();ctx.moveTo(u,mid);ctx.lineTo(u,v);ctx.lineTo(a,v);ctx.stroke()
  ctx.fillStyle=chosen?'#9bf2ff':'#87a3c2';ctx.fillRect(u-1.5,mid-7,3,14)
  ctx.beginPath();ctx.roundRect(a-b,v-14,2*b,28,12)
  ctx.fillStyle=chosen?'#b7f5ff':'#102438';ctx.fill();ctx.stroke()
  ctx.fillStyle=chosen?'#051629':'#e4f2ff';ctx.fillText(p.name,a,v,2*b-8)
  chart.targets.push({p,a,b,v})
 })
 ctx.restore()
}
