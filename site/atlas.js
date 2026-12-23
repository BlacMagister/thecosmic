// NASA PSCompPars coordinates are equatorial J2000, distances in parsecs.
// Use the same ecliptic axes and AU as the solar view.
let catalogue,loading,systems=[],entries=[],shown=[],selected=null
let yaw=0,pitch=0,rotate=false,offsetX=0,offsetY=0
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
  if(q)for(const b of objects){
   if(key(b.name).includes(q)||key(astroNames[b.i]).includes(q))row(results,b.name,'Tata Surya',()=>{
    dialog.close();home();w=b.i;update()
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
 if(h.pc)go('Temukan sistem di peta',()=>flyTo(h,p))
 if(h.pc&&axes(h).includes(p))action('Bandingkan ukuran orbit',()=>openChart(h,p))
 for(const other of h.planets)if(other!==p)row(article,other.name,'Sistem yang sama',()=>detailPanel(h,other))
 action('Kembali ke pencarian',()=>openSearch(lastQuery))
 const link=document.createElement('p')
 link.innerHTML='<a target=_blank rel=noopener href="'+archive+'overview/'+encodeURIComponent(p.name)+'">NASA Exoplanet Archive ↗</a> · '+catalogue.date
 article.append(link)
}
function starHelp(){
 showPanel('<small>PETA BINTANG</small><h2>Jarak dan arah</h2><p>Setiap titik mewakili sistem dengan eksoplanet. Ketuk titik untuk membaca data. Geser untuk bergerak, atau aktifkan ⟳ lalu geser untuk memutar sudut pandang. ◎ mengembalikan kamera ke Bumi.</p><p>Koordinat J2000 dan jarak katalog diproyeksikan dari tiga dimensi. Bintang yang tampak berdekatan bisa berbeda jarak. Garis menunjukkan jarak ruang dari Matahari. Ukuran penanda dan kecerahan tidak menunjukkan ukuran atau magnitudo bintang.</p><p>Data <a href="'+archive+'docs/API_PS_columns.html">NASA Exoplanet Archive · PSCompPars</a> '+(catalogue?.date||'')+'. Nilai dapat berasal dari publikasi berbeda. Sistem tanpa jarak hanya ada di pencarian. Posisi katalog tidak memperhitungkan gerak diri bintang sejak pengukuran.</p>')
 go('Cari eksoplanet',()=>openSearch())
 action('Kembali ke Tata Surya',solarView)
}
function project(h){
 const a=h.X*Math.cos(yaw)+h.Y*Math.sin(yaw)
 const b=-h.X*Math.sin(yaw)+h.Y*Math.cos(yaw)
 h.px=a;h.py=b*Math.cos(pitch)-h.Z*Math.sin(pitch)
 return h
}
function setTurn(value){
 rotate=value;$('#turn').classList.toggle('active',value)
 $('#turn').setAttribute('aria-pressed',String(value))
}
function enterStars(){
 loadCatalog();chart=null;focusPlanet=null;selected=null;offsetX=offsetY=yaw=pitch=0
 setTurn(false)
}
function solarView(){
 flight++;w=target=0;z=.03;angle=panX=panY=0;update()
}
function flyTo(h,p=null){
 enterStars();selected=h;focusPlanet=p
 const width=h?h.pc*PC*1.75:25*LY
 if(h){
  // Place the Sun and host in the plane of the screen.
  yaw=Math.atan2(h.Y,h.X)-Math.PI/2
  pitch=-Math.atan2(h.Z,Math.hypot(h.X,h.Y))
  project(h)
 }
 const from=z,to=zoomFor(width),id=++flight,t0=performance.now()
 function frame(t){
  if(id!==flight)return
  const a=clamp((t-t0)/1250,0,1),q=a*a*(3-2*a)
  z=from*(to/from)**q
  if(h){
   offsetX=h.px*q*.5
   offsetY=h.py*q*.5
  }
  update()
  if(a<1)requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}
function starZoom(factor,u,v){
 if(chart){zoomChart(factor);return}
 if(selected&&factor>1&&span(z*factor)<selected.pc*PC*.7&&axes(selected).length){
  openChart(selected,focusPlanet);return
 }
 const next=z*factor
 if(next>=starsAt){
  panX=panY=0;target=w=0;z=next;update();return
 }
 const before=span(z),after=span(clamp(next,.00016,starsAt))
 const difference=(before-after)/Math.min(innerWidth,innerHeight)
 offsetX+=(u-innerWidth/2)*difference
 offsetY+=(v-innerHeight*.5)*difference
 z=next;update()
}
function starMove(dx,dy){
 if(chart){
  chart.offset=clamp(chart.offset-dx/chart.px,0,Math.max(0,chart.max-chart.range*.75))
  draw();return
 }
 if(rotate){
  yaw+=dx*.006;pitch=clamp(pitch+dy*.006,-Math.PI/2,Math.PI/2)
  if(selected){project(selected);offsetX=selected.px*.5;offsetY=selected.py*.5}
 }else{offsetX-=dx/scale;offsetY-=dy/scale}
 draw()
}
function hitStar(u,v){
 if(chart){
  const item=chart.targets.find(t=>Math.abs(t.a-u)<t.b&&Math.abs(t.v-v)<17)
  if(item){focusPlanet=item.p;draw();detailPanel(selected,item.p)}
  return
 }
 const match=shown.find(h=>h.box&&u>=h.box[0]&&u<=h.box[2]&&v>=h.box[1]&&v<=h.box[3])
 const h=shown.find(s=>Math.hypot(s.sx-u,s.sy-v)<7)||match||shown.reduce((best,s)=>{
  const d=Math.hypot(s.sx-u,s.sy-v)
  return d<best.d?{d,h:s}:best
 },{d:22}).h
 if(!h)return
 if(h===sol)solarView()
 else detailPanel(h,selected===h&&focusPlanet?focusPlanet:undefined)
}
function drawStars(W,H){
 uiKey=''
 $('h1').style.cssText=''
 if(chart){drawChart(W,H);return}
 $('#system').hidden=!selected||!axes(selected).length
 $('#system').textContent='Lihat skala orbit　↗'
 $('h1').textContent=selected?.host||'Bintang sekitar'
 $('small').textContent='ATLAS EKSOPLANET'
 $('output').textContent=(selected?dist(selected)+' · ':'')+widthText(span(z))+' / sisi pendek'
 msg.textContent=!catalogue?(loading?'Memuat katalog…':'Katalog gagal dimuat'):rotate?'Geser untuk memutar peta':'Ketuk bintang · ⟳ untuk memutar'
 const radius=span(z)/2
 shown=[]
 ctx.save()
 ctx.translate(W/2-offsetX*scale,H*.5-offsetY*scale)
 ctx.lineWidth=.8;ctx.strokeStyle='#8dcbff30'
 const step=10**Math.floor(Math.log10(radius/LY))
 for(let i=1;i<=12;i++){
  const r=step*i*LY*scale
  if(r<24)continue
  circle(0,0,r)
 }
 ctx.restore()
 ctx.textAlign='left';ctx.textBaseline='middle';ctx.shadowBlur=0
 const drawPoint=h=>{
  project(h)
  h.sx=W/2+(h.px-offsetX)*scale;h.sy=H*.5+(h.py-offsetY)*scale;h.box=null
  if(h.sx<0||h.sy<0||h.sx>W||h.sy>H)return
  shown.push(h)
  const special=h===sol||h===selected
  ctx.fillStyle=h===sol?'#ffe3aa':special?'#8efff6':'#b8e2ffad'
  const r=special?5:clamp(3.4-Math.log10(1+h.pc),1,3)
  if(special){ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=14}
  if(r<1.4)ctx.fillRect(h.sx,h.sy,1.5,1.5)
  else circle(h.sx,h.sy,r,ctx.fillStyle)
  ctx.shadowBlur=0
 }
 drawPoint(sol)
 if(selected)drawPoint(selected)
 for(const h of systems)if(h!==selected&&h.pc*PC<radius*3+Math.hypot(offsetX,offsetY))drawPoint(h)
 if(selected){
  ctx.strokeStyle='#85e7f3a0';ctx.setLineDash([3,5]);ctx.beginPath()
  ctx.moveTo(sol.sx,sol.sy);ctx.lineTo(selected.sx,selected.sy);ctx.stroke();ctx.setLineDash([])
 }
 const occupied=[]
 for(const h of shown){
  const priority=h===sol||h===selected
  if(!priority&&occupied.length>=10)break
  const size=priority?13:clamp(16-2*Math.log10(radius/LY),8,13)
  ctx.font=size+'px Arial'
  const text=h.host,tw=ctx.measureText(text).width
  const a=clamp(h.sx-tw/2,8,W-8-tw),b=h.sy+17
  if(b<.24*H||b>.76*H||occupied.some(([l,t,r,d])=>a<r&&a+tw>l&&b-10<d&&b+10>t))continue
  h.box=[a-6,b-11,a+tw+6,b+11];occupied.push(h.box)
  ctx.lineWidth=3;ctx.strokeStyle='#020613e0';ctx.strokeText(text,a,b);ctx.fillStyle=priority?'#fff':'#bad3e9';ctx.fillText(text,a,b)
 }
}
$('#find').onclick=()=>openSearch()
$('#explore').onclick=()=>flyTo(null)
$('#turn').onclick=()=>{setTurn(!rotate);draw()}

// Exoplanets generally lack sufficient orbital orientation and phase data.
// Draw measured semi-major axes as a ruler, never as current planet positions.
let focusPlanet=null,chart=null
function axes(h){
 return h.planets.filter(p=>p.axis[0]>0&&!p.axis[1]).sort((a,b)=>a.axis[0]-b.axis[0])
}
function openChart(h,p){
 if(!h.pc||!axes(h).length)return
 if(selected!==h||z>=starsAt){
  enterStars();selected=h;z=zoomFor(h.pc*PC*1.75)
  project(h);offsetX=h.px/2;offsetY=h.py/2
 }
 flight++
 const list=axes(h)
 focusPlanet=list.includes(p)?p:list[0]
 const max=list.at(-1).axis[0],min=list[0].axis[0]
 chart={list,range:max*1.25,max,min,offset:0,targets:[]}
 update()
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
$('#system').onclick=()=>{
 if(chart)exitChart()
 else if(selected)openChart(selected,focusPlanet)
}
