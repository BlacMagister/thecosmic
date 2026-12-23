const $=s=>document.querySelector(s),c=$('canvas'),g=c.getContext('webgl2',{antialias:false}),msg=$('#msg'),clock=$('input')
if(!g){msg.textContent='Aktifkan WebGL 2 di browser';throw Error('WebGL2')}
const program=g.createProgram()
function shader(type,src){
 const s=g.createShader(type)
 g.shaderSource(s,'#version 300 es\n'+src)
 g.compileShader(s)
 if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s))
 g.attachShader(program,s)
}
shader(g.VERTEX_SHADER,`void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`)
shader(g.FRAGMENT_SHADER,`
precision highp float;
uniform sampler2D dayMap,nightMap,cloud,rock,atlas,prior;
uniform vec4 previous;
uniform float wind;
uniform vec4 cam,view,tiles;
uniform float hour,world;
out vec4 color;
const float pi=3.14159265;
float land(vec2 uv){
 return smoothstep(.637,.65,texture(rock,uv).r*.24+texture(cloud,uv*vec2(2.,1.)).r*.32+texture(rock,uv,-4.).r*.44);
}
vec3 layer(sampler2D tex,vec4 tile,vec2 uv,vec3 base){
 if(tile.z<=0.)return base;
 vec2 pos=(vec2(fract(uv.x),uv.y)*vec2(360.,180.)/tile.z-tile.xy)/4.;
 if(any(lessThan(pos,vec2(0.)))||any(greaterThan(pos,vec2(1.))))return base;
 vec4 hi=texture(tex,pos);
 float edge=min(min(pos.x,pos.y),min(1.-pos.x,1.-pos.y));
 return mix(base,hi.rgb,hi.a*smoothstep(0.,.025,edge)*step(.008,max(hi.r,max(hi.g,hi.b))));
}
void main(){
 vec2 p=(gl_FragCoord.xy-view.xy)/view.z;
 vec3 ray=normalize(vec3(p,-1.));
 float a=cam.w;
 ray.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*ray.yz;
 float d=1.+cam.z;
 float k=1.-dot(ray.xy,ray.xy)*d*d;
 vec3 air=mix(vec3(.17,.49,1.),vec3(.08,.95,.91),world);
 float glow=exp(min(0.,k*14.))*clamp(.42-p.x+p.y,.08,1.);
 if(k<0.||ray.z>0.){
  color=ray.z>0.?vec4(0.):vec4(air*glow*.8,glow*.8)*smoothstep(0.,.21,-ray.z);return;
 }
 vec3 n=normalize(vec3(0.,0.,d)+ray*(-ray.z*d-sqrt(k)));
 float lat=asin(clamp(n.y*cos(cam.y)+n.z*sin(cam.y),-1.,1.));
 float lon=atan(n.x,n.z*cos(cam.y)-n.y*sin(cam.y));
 vec2 uv=vec2(.5+(lon+cam.x)/(2.*pi),.5-lat/pi);
 vec3 sun=normalize(vec3(-sin(hour),.24,cos(hour)));
 float light=dot(n,sun);
 float lit=smoothstep(-.14,.22,light);
 vec3 base=texture(dayMap,uv).rgb;
 vec3 night=texture(nightMap,uv).rgb*2.3;
 vec2 weather=uv+vec2(wind,0.);
 float clouds=texture(cloud,weather).r;
 if(world>.5){
  float island=land(uv);
  float shade=land(uv+vec2(-.0017,-.002));
  float reef=texture(rock,uv).r;
  base=mix(vec3(.008,.09,.24),vec3(.03,.81,.82),pow(reef,3.))*(1.-.75*shade);
  base=mix(base,vec3(.23,.52,.26)*reef+vec3(.32,.23,.1)*max(0.,island-shade),island);
  night=vec3(.01,.16,.21)*island;
  clouds=texture(cloud,weather+vec2(.35,0.)).r*.45;
  float grain=texture(rock,uv*32.).r+texture(rock,uv*139.).r-.98;
  base*=1.+grain*.26*(1.-smoothstep(.01,.18,cam.z));
 }else if(cam.z<=.361){
  base=layer(atlas,tiles,uv,layer(prior,previous,uv,base));
 }
 base=mix(base,vec3(1.),min(1.,clouds*1.25)*smoothstep(.04,.52,cam.z));
 vec3 rgb=base*(.075+lit*(.16+sqrt(max(0.,light))))+night*(1.-lit);
 float rim=pow(1.-sqrt(k),2.);
 rgb+=air*(rim*.94+.045)*(.1+lit);
 rgb+=vec3(.56,.79,1.)*pow(rim,4.)*lit;
 color=vec4(rgb,1.);
}`)
g.linkProgram(program)
if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program))
g.useProgram(program)
const loc=name=>g.getUniformLocation(program,name)
const textures=['dayMap','nightMap','cloud','rock','atlas','prior'].map((name,i)=>{
 let t=g.createTexture()
 g.activeTexture(g.TEXTURE0+i)
 g.bindTexture(g.TEXTURE_2D,t)
 g.uniform1i(loc(name),i)
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,null)
 return t
})
let z=1,x=101,y=6,w=0,angle=0,ratio,f,cx,cy,timer,region=[0,0,0,0],pending=false
const rad=Math.PI/180, names=['Bumi','Pelagia'],clamp=(a,b,c)=>Math.max(b,Math.min(c,a))
function paint(){
 pending=false
 let W=innerWidth,H=innerHeight,m=W<=850||W/H<=1.2
 ratio=Math.min(devicePixelRatio,1.8,Math.sqrt(2100000/W/H))
 if(c.width!==Math.round(W*ratio)||c.height!==Math.round(H*ratio)){
  c.width=Math.round(W*ratio);c.height=Math.round(H*ratio);g.viewport(0,0,c.width,c.height)
 }
 let home=Math.max(0,2-z)
 cx=W*(.5+(m?0:.106)*home);cy=H*(.5-(m?.028:.073)*home)
 f=Math.min(W*(m?.427:.26),H*(m?.273:.316))*2.615
 let h=+clock.value
 g.uniform4f(loc('cam'),x*rad,y*rad,1.8/z,angle*Math.asin(1/(1+1.8/z))*.83)
 g.uniform4f(loc('view'),cx*ratio,(H-cy)*ratio,f*ratio,0)
 g.uniform4f(loc('tiles'),...region)
 g.uniform4f(loc('previous'),...old);g.uniform1f(loc('wind'),wind)
 g.uniform1f(loc('world'),w);g.uniform1f(loc('hour'),(h-720)*Math.PI/720)
 g.drawArrays(g.TRIANGLES,0,3)
 const nextKey=[h,z,w,angle].join();if(uiKey===nextKey)return;uiKey=nextKey
 $('time').textContent=[Math.floor(h/60),h%60].map(n=>String(n).padStart(2,'0')).join(':')
 $('output').textContent='↑ '+Math.round(11468/z).toLocaleString('id')+' km'
 $('h1').textContent=names[w]
 $('#tilt').classList.toggle('active',!!angle)
 document.querySelectorAll('nav button').forEach((b,i)=>b.classList.toggle('active',i===w))
}
function draw(){if(!pending){pending=true;requestAnimationFrame(paint)}}
function upload(i,img){
 g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,textures[i])
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img)
 g.generateMipmap(g.TEXTURE_2D)
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
 draw()
}
const hint='Geser untuk memutar · Cubit untuk zoom'
Promise.all(['daymap','nightmap','clouds','rock'].map(async(name,i)=>{
 let img=new Image();img.src=i===0?'earth.webp':name+'.jpg';await img.decode();upload(i,img)
})).then(()=>{msg.textContent=hint}).catch(()=>msg.textContent='Gagal memuat peta. Muat ulang halaman.')
let uiKey=''
let engine,active=null,old=[0,0,0,0],lastPlan=-Infinity,wind=0,hold=0
const cache=new Map(), requests=new Map()
fetch('tiles.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(({instance})=>{
 engine=instance.exports
 if(z>=5&&!w)detail()
}).catch(()=>console.warn('Menggunakan perencana JS'))
function update(){
 x=((x+540)%360+360)%360-180;y=clamp(y,-89,89);z=clamp(z,1,512)
 hold=performance.now()+1800
 clearTimeout(timer)
 if(w||z<5){
  for(const req of requests.values())req.abort()
  msg.textContent=hint
 }else if(performance.now()-lastPlan>=90)detail()
 else timer=setTimeout(detail,90-(performance.now()-lastPlan))
 draw()
}
function detail(){
 lastPlan=performance.now()
 const dy=1.8/z/f/rad, width=innerWidth*dy/Math.max(.17,Math.cos(y*rad)),height=innerHeight*dy
 const level=engine?engine.level(width,height):clamp(Math.floor(Math.log2(820/Math.max(width,height))),3,11)
 const span=288/2**level, u=(x+180)/span,v=(90-y)/span
 const left=clamp(Math.round(u)-2,0,360/span-4),top=clamp(Math.round(v)-2,0,180/span-4)
 const rx=width/span/2,ry=height/span/2
 const packed=engine?.order(u-left,v-top,rx,ry)
 const queue=[]
 for(let j=0;j<16;j++){
  const n=engine?Number((packed>>BigInt(j*4))&15n):[5,6,9,10,1,2,4,7,8,11,13,14,0,3,12,15][j]
  const i=n%4,k=n>>2
  if(!angle&&(Math.abs(left+i+.5-u)>rx+.6||Math.abs(top+k+.5-v)>ry+.6))continue
  queue.push({key:level+'/'+(top+k)+'/'+(left+i)+'.jpeg',i,k})
 }
 const id=[level,left,top].join('/')
 if(active?.id!==id){
  active={id,meta:[left,top,span,0],loaded:new Set(),started:false,level}
 }
 active.queue=queue
 for(const [key,req] of requests)if(!queue.some(q=>q.key===key))req.abort()
 pump()
}
function pump(){
 if(w||z<5||!active)return
 const {queue,loaded,level}=active
 for(const {key,i,k} of queue){
  if(loaded.has(key))continue
  if(cache.has(key)){
   const img=cache.get(key)
   cache.delete(key);cache.set(key,img)
   if(!active.started){
    // Keep the preceding map visible beneath incoming tiles.
    active.started=true
    old=region;region=active.meta
    ;[textures[4],textures[5]]=[textures[5],textures[4]]
    for(const index of [5,4]){
     g.activeTexture(g.TEXTURE0+index);g.bindTexture(g.TEXTURE_2D,textures[index])
    }
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,2048,2048,0,g.RGBA,g.UNSIGNED_BYTE,null)
   }
   g.activeTexture(g.TEXTURE4)
   g.texSubImage2D(g.TEXTURE_2D,0,i*512,k*512,g.RGBA,g.UNSIGNED_BYTE,img)
   loaded.add(key);draw()
  }else if(requests.size<5&&!requests.has(key)){
   const ctl=new AbortController()
   requests.set(key,ctl)
   const layer=level>7?'Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/31.25m':'BlueMarble_ShadedRelief_Bathymetry/default/2004-08-01/500m'
   const job=active
   fetch('https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/'+layer+'/'+key,{signal:ctl.signal})
    .then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>createImageBitmap(b))
    .then(img=>{
     cache.set(key,img)
     if(cache.size>32){const first=cache.keys().next().value;cache.get(first).close();cache.delete(first)}
    }).catch(()=>{if(!ctl.signal.aborted){job.loaded.add(key);job.error=true}})
    .finally(()=>{requests.delete(key);pump()})
  }
 }
 msg.textContent=active.error?'Sebagian citra tidak tersedia':queue.some(q=>!loaded.has(q.key))?'Memuat detail NASA…':level>7?'Landsat WELD · 2000':'NASA Blue Marble · Relief'
}
let spinning=!matchMedia('(prefers-reduced-motion: reduce)').matches,lastFrame=0
const spin=$('#spin')
function mark(){
 spin.textContent=spinning?'▮▮':'▶︎'
 spin.setAttribute('aria-label',spinning?'Jeda rotasi':'Putar planet')
}
spin.onclick=()=>{spinning=!spinning;hold=0;mark()}
mark()
function tick(t){
 requestAnimationFrame(tick)
 if(t-lastFrame<32)return
 const dt=Math.min(.1,(t-lastFrame)/1000);lastFrame=t
 if(!spinning||document.hidden||points.size||t<hold||z>=5)return
 x=(x+540-dt*1.45*(5-z)/4)%360-180
 wind=(wind-dt*.0012)%1
 draw()
}
requestAnimationFrame(tick)
const points=new Map()
let start,last=0,distance=0
function gap(){const [a,b]=points.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
function move(dx,dy){
 x-=dx*1.8/(z*f*rad*Math.max(.23,Math.cos(y*rad)))
 y+=dy*1.8/(z*f*rad);update()
}
c.onpointerdown=e=>{
 c.setPointerCapture(e.pointerId);points.set(e.pointerId,e)
 start=points.size===1?e:null
 if(points.size===2)distance=gap()
}
c.onpointermove=e=>{
 const old=points.get(e.pointerId);if(!old)return
 points.set(e.pointerId,e)
 if(points.size===1)move(e.clientX-old.clientX,e.clientY-old.clientY)
 if(points.size===2){let next=gap();if(distance>2)z*=next/distance;distance=next;update()}
}
c.onpointercancel=e=>{points.delete(e.pointerId);start=null}
c.onpointerup=e=>{
 points.delete(e.pointerId)
 if(start&&Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<8){
  if(e.timeStamp-last<320&&last){move(cx-e.clientX,cy-e.clientY);z*=2;update();last=0}
  else last=e.timeStamp
 }
}
c.onwheel=e=>{e.preventDefault();z*=Math.exp(-e.deltaY*.0015);update()}
clock.oninput=draw;window.onresize=()=>{paint();update()}
$('#plus').onclick=()=>{z*=1.65;update()}
$('#minus').onclick=()=>{z/=1.65;update()}
$('#tilt').onclick=()=>{angle=1-angle;if(angle&&z<5)z=10;update()}
function home(){x=101;y=6;angle=0;z=1;clock.value=1050;update()}
$('#reset').onclick=home
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>{
 if(i===w)return
 $('#sky').animate([{transform:'scale(1)'},{transform:'scale(1.8)',opacity:1},{transform:'scale(1)'}],800)
 c.animate([{transform:'scale(1)'},{transform:'scale(.03)',opacity:0},{transform:'scale(1)'}],800)
 setTimeout(()=>{w=i;home();if(w)clock.value=800;draw()},400)
})
const dialog=$('dialog'),article=$('article')
$('#close').onclick=()=>dialog.close()
function action(title,fn){
 const button=document.createElement('button');button.textContent=title
 button.onclick=()=>{dialog.close();fn()};article.append(button)
}
$('#info').onclick=()=>{
 article.innerHTML='<h2>Jelajah orbit</h2>Ketuk dua kali untuk mendekat. Gunakan ◒ untuk melihat cakrawala, ◎ untuk kembali, dan ☀ untuk mengatur waktu.<p>Ketinggian, cahaya, dan awan disimulasikan. Pelagia dan pulau terapungnya fiktif. Peta Bumi dan bintang dari <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), diperkecil dan diolah warnanya. Relief orbit rendah dari <a href="https://www.earthdata.nasa.gov/centers/gibs">NASA GIBS</a>, Blue Marble (2004) dan Landsat WELD (2000). Citra historis mungkin memiliki celah. Rotasi otomatis berhenti saat zoom 5× agar lokasi tetap di tengah.</p>'
 for(const [name,lng,lat] of [['Bromo',112.95,-7.94],['Rinjani',116.46,-8.41],['Tambora',118,-8.25]]){
  action('Jelajahi '+name,()=>{w=angle=0;x=lng;y=lat;z=192;clock.value=800;update()})
 }
 dialog.showModal()
}
$('#star').onclick=()=>{
 article.innerHTML='<h2>Lokasi favorit</h2>Tersimpan di browser ini.'
 try{
 const list=JSON.parse(localStorage.getItem('orbit')||'[]')
 action('＋ Simpan posisi sekarang',()=>{
  try{localStorage.setItem('orbit',JSON.stringify([[w,x,y,z,angle,clock.value],...list].slice(0,30)));msg.textContent='Lokasi tersimpan'}
  catch{msg.textContent='Penyimpanan gagal'}
 })
 list.forEach(p=>action(names[p[0]]+' · '+p[2].toFixed(2)+'°, '+p[1].toFixed(2)+'°',()=>{
  ;[w,x,y,z,angle,clock.value]=p;update()
 }))
 }catch{article.textContent='Penyimpanan browser tidak tersedia.'}
 dialog.showModal()
}
draw()
