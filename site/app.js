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
uniform sampler2D dayMap,nightMap,cloud,rock,atlas,prior,other;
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
 vec3 air=mix(vec3(.17,.49,1.),vec3(.08,.95,.91),min(1.,world));
 if(world>1.5)air=world>9.5?vec3(1.,.52,.08):vec3(.32,.3,.28);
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
 if(world<.5){
  float shadow=texture(cloud,weather+vec2(-.0025,-.001)).r;
  base*=1.-shadow*.38*smoothstep(.05,.4,cam.z);
 }
 if(world>1.5){
  base=texture(other,uv).rgb;
  night=vec3(0.);clouds=0.;
  float detail=texture(rock,uv*13.).r+texture(rock,uv*63.).r-1.;
  base*=1.+detail*.27*(1.-smoothstep(.005,.35,cam.z));
  if(world>9.5){color=vec4(base*1.45*(world>10.5?vec3(.65,1.65,3.):vec3(1.)),1.);return;}
 }else if(world>.5){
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
const textures=['dayMap','nightMap','cloud','rock','atlas','prior','other'].map((name,i)=>{
 let t=g.createTexture()
 g.activeTexture(g.TEXTURE0+i)
 g.bindTexture(g.TEXTURE_2D,t)
 g.uniform1i(loc(name),i)
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,null)
 return t
})
let z=1,x=101,y=6,w=0,angle=0,ratio,f,cx,cy,timer,region=[0,0,0,0],pending=false
const rad=Math.PI/180, clamp=(a,b,c)=>Math.max(b,Math.min(c,a))
// Compressed orbital coordinates for interactive exploration.
const overlay=$('#space'),ctx=overlay.getContext('2d')
const bodies=[
 ['Bumi',124,-.62,'#69baff','',6371],
 ['Pelagia',137,.4,'#35ece6','',6200],
 ['Merkurius',47,2.6,'#c7b8a7','mercury',2440],
 ['Venus',84,1.25,'#ffcb7d','venus_atmosphere',6052],
 ['Mars',164,3.55,'#f97c45','mars',3390],
 ['Jupiter',214,2,'#e6b78d','jupiter',69911],
 ['Saturnus',268,5.12,'#ffe3a5','saturn',58232],
 ['Uranus',316,.48,'#99ecff','uranus',25362],
 ['Neptunus',370,4,'#547fff','neptune',24622],
 ['Bulan',31,.35,'#c9cbd0','moon',1737],
 ['Matahari',0,0,'#ffb538','sun',696340],
 ['Asteria',0,0,'#9adfff','sun',780000]
].map(([name,r,a,color,file,radius],i)=>{
 const base=i===1||i===11?[2460,-1830]:i===9?[124*Math.cos(-.62),124*Math.sin(-.62)]:[0,0]
 return {name,r,color,file,radius,i,base,X:base[0]+r*Math.cos(a),Y:base[1]+r*Math.sin(a)}
})
const names=bodies.map(b=>b.name)
let target=0,panX=0,panY=0,scale=1,flight=0,loadedWorld=0
const farHint='Geser untuk menjelajah · Ketuk objek untuk mendekat'
function textureFor(i){
 if(i===loadedWorld)return
 loadedWorld=i
 if(i<2)return
 const img=new Image()
 img.onload=()=>{if(loadedWorld===i)upload(6,img)}
 img.onerror=()=>{if(w===i)msg.textContent='Tekstur gagal dimuat'}
 img.src='worlds/'+bodies[i].file+'.webp'
}
function circle(X,Y,R,fill){
 ctx.beginPath();ctx.arc(X,Y,R,0,Math.PI*2)
 if(fill){ctx.fillStyle=fill;ctx.fill()}else ctx.stroke()
}
function layout(W,H){
 const b=bodies[target],anchor=target===1||target===11?bodies[11]:bodies[10]
 const k=clamp(Math.log(z/.033)/Math.log(.19/.033),0,1)
 scale=Math.min(W,H)*z/30
 const mx=anchor.X+(b.X-anchor.X)*k+panX,my=anchor.Y+(b.Y-anchor.Y)*k+panY
 for(const p of bodies){
  p.sx=W/2+(p.X-mx)*scale;p.sy=H*.52+(p.Y-my)*scale
 }
}
function scene(W,H){
 if(overlay.width!==c.width||overlay.height!==c.height){overlay.width=c.width;overlay.height=c.height}
 ctx.setTransform(ratio,0,0,ratio,0,0)
 ctx.clearRect(0,0,W,H)
 $('#spin').hidden=w>1||z>=45
 const far=z<.75
 document.body.classList.toggle('far',far)
 if(!far){
  if(w===6&&z<1.7)rings(cx,cy,f/Math.sqrt((1+1.8/z)**2-1),true)
  if(!w&&z>3&&!angle)landmarks()
  return
 }
 layout(W,H)
 const blend=clamp((.75-z)/.44,0,1)
 ctx.globalAlpha=blend
 ctx.strokeStyle='#9fc6f733';ctx.lineWidth=.8
 const sun=bodies[10]
 for(const p of bodies){
  if(p.r*scale>9&&p.r*scale<W*5)circle(sun.sx+p.base[0]*scale,sun.sy+p.base[1]*scale,p.r*scale)
 }
 if(z<.024){
  ctx.globalAlpha=clamp((.024-z)/.014,0,1)
  for(let j=1;j<3200;j++){
   const r=12500*(j/3200)**1.45,a=r*.00058+(j%4)*Math.PI/2+Math.sin(j*413)*.36
   const u=sun.sx+(-2350+r*Math.cos(a))*scale,v=sun.sy+(1240+r*Math.sin(a)*.68)*scale
   ctx.fillStyle=j%5?'#96bcff87':'#ffdeaea8'
   ctx.fillRect(u,v,j%7?1:2,1.4)
  }
  ctx.globalAlpha=blend
 }
 ctx.textAlign='center';ctx.font='12px Arial';ctx.shadowColor='#000';ctx.shadowBlur=4
 for(const p of bodies){
  const {sx:u,sy:v,color,i}=p
  if(!visible(p)||u< -60||u>W+60||v< -60||v>H+60)continue
  const R=Math.max(i>=10?10:3,Math.min(25,Math.sqrt(scale)*(i>=10?23:i===5||i===6?14:9)))
  if(i===w&&z>.12)continue
  if(i>=10){
   let halo=ctx.createRadialGradient(u,v,0,u,v,R*3.7)
   halo.addColorStop(0,color+'cc');halo.addColorStop(1,color+'00');circle(u,v,R*3.7,halo)
  }
  const grad=ctx.createRadialGradient(u-R*.38,v-R*.4,0,u,v,R)
  grad.addColorStop(0,'#fff');grad.addColorStop(.42,color);grad.addColorStop(1,i>=10?color:'#0a1222')
  circle(u,v,R,grad)
  if(i===6)rings(u,v,R,false)
  ctx.fillStyle='#e2eeff'
  if(i!==9||scale>1.2){
   const side=i===2||i===1||i===4
   ctx.textAlign=side?(i===2||i===4?'right':'left'):'center'
   ctx.fillText(i===10&&z<.018?'Tata Surya':p.name,side?u+(i===2||i===4?-1:1)*(R+5):u,side?v+4:i===10?v-R-7:v+R+15)
  }
 }
 ctx.globalAlpha=1;ctx.shadowBlur=0
}
function visible(p){return z>.018||p.i>=10}
function rings(u,v,r,front){
 ctx.save();ctx.translate(u,v);ctx.rotate(-.23)
 for(let k=0;k<12;k++){
  ctx.strokeStyle=k===8?'#38283688':'#e4c89790';ctx.lineWidth=r*.047
  ctx.beginPath();ctx.ellipse(0,0,r*(1.22+k*.052),r*(.29+k*.012),0,front?-.48:0,front?3.62:Math.PI*2);ctx.stroke()
 }
 ctx.restore()
}
function landmarks(){
 ctx.font='bold 12px Arial';ctx.textAlign='left';ctx.shadowColor='black';ctx.shadowBlur=5
 for(const [name,lng,lat] of sites){
  const a=(lng-x)*rad,b=lat*rad,d=1+1.8/z
  const nz=Math.cos(b)*Math.cos(a)*Math.cos(y*rad)+Math.sin(b)*Math.sin(y*rad)
  if(nz<1/d)continue
  const u=cx+f*Math.cos(b)*Math.sin(a)/(d-nz)
  const v=cy-f*(Math.sin(b)*Math.cos(y*rad)-Math.cos(b)*Math.cos(a)*Math.sin(y*rad))/(d-nz)
  circle(u,v,3,'#a8fff9');ctx.fillStyle='white';ctx.fillText(name,u+8,v-6)
 }
 ctx.shadowBlur=0
}
function nearest(u,v){
 return bodies.filter(visible).sort((a,b)=>Math.hypot(a.sx-u,a.sy-v)-Math.hypot(b.sx-u,b.sy-v))[0]
}
function approach(p){
 const id=++flight,from=z,begin=performance.now()
 const oldU=p.sx,oldV=p.sy
 // Preserve the current camera center when changing orbital anchor.
 target=p.i;panX=panY=0;layout(innerWidth,innerHeight)
 const dx=(p.sx-oldU)/scale,dy=(p.sy-oldV)/scale
 panX=dx;panY=dy
 const to=from<.018?.033:1
 function step(t){
  if(id!==flight)return
  const a=clamp((t-begin)/950,0,1),q=a*a*(3-2*a)
  z=from*(to/from)**q
  panX=dx*(1-q);panY=dy*(1-q)
  update()
  if(a<1)requestAnimationFrame(step)
 }
 requestAnimationFrame(step)
}

const sites=[['Bromo',112.95,-7.94],['Rinjani',116.46,-8.41],['Tambora',118,-8.25],['Merapi',110.45,-7.54],['Krakatau',105.42,-6.1],['Toba',98.53,2.62],['Everest',86.925,27.988],['Fuji',138.727,35.36]]
function paint(){
 pending=false
 let W=innerWidth,H=innerHeight,m=W<=850||W/H<=1.2
 ratio=Math.min(devicePixelRatio,1.8,Math.sqrt(2100000/W/H))
 if(c.width!==Math.round(W*ratio)||c.height!==Math.round(H*ratio)){
  c.width=Math.round(W*ratio);c.height=Math.round(H*ratio);g.viewport(0,0,c.width,c.height)
 }
 let home=clamp(2-z,0,1)*clamp((z-.23)/.52,0,1)
 cx=W*(.5+(m?0:.106)*home);cy=H*(.5-(m?.028:.073)*home)
 f=Math.min(W*(m?.427:.26),H*(m?.273:.316))*2.615
 scene(W,H)
 if(z<.75){
  const k=clamp((.75-z)/.52,0,1)
  cx+=(bodies[w].sx-cx)*k;cy+=(bodies[w].sy-cy)*k
 }
 c.style.opacity=clamp((z-.09)/.04,0,1)
 textureFor(w)
 let h=+clock.value
 g.uniform4f(loc('cam'),x*rad,y*rad,1.8/z,angle*Math.asin(1/(1+1.8/z))*.83)
 g.uniform4f(loc('view'),cx*ratio,(H-cy)*ratio,f*ratio,0)
 g.uniform4f(loc('tiles'),...region)
 g.uniform4f(loc('previous'),...old);g.uniform1f(loc('wind'),wind)
 g.uniform1f(loc('world'),w);g.uniform1f(loc('hour'),(h-720)*Math.PI/720)
 if(z>.09)g.drawArrays(g.TRIANGLES,0,3)
 const nextKey=[h,z,w,angle].join();if(uiKey===nextKey)return;uiKey=nextKey
 $('time').textContent=[Math.floor(h/60),h%60].map(n=>String(n).padStart(2,'0')).join(':')
 $('output').textContent='↑ '+Math.round(bodies[w].radius*1.8/z).toLocaleString('id')+' km'
 $('h1').textContent=z<.018?'Lengan galaksi':z<.14?(target===1||target===11?'Sistem Asteria':'Tata Surya'):names[w]
 if(z<.14)$('output').textContent='Skala dipadatkan'
 if(z<.75)msg.textContent=farHint
 $('#tilt').classList.toggle('active',!!angle)
 
}
function draw(){if(!pending){pending=true;requestAnimationFrame(paint)}}
function upload(i,img){
 g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,textures[i])
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img)
 g.generateMipmap(g.TEXTURE_2D)
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
 draw()
}
const hint='Cubit ke dalam untuk menjauh · Geser untuk melihat'
Promise.all(['daymap','nightmap','clouds','rock'].map(async(name,i)=>{
 let img=new Image();img.src=i===0?'earth.webp':name+'.jpg';await img.decode();upload(i,img)
})).then(()=>{if(z>=.75&&z<5)msg.textContent=hint}).catch(()=>msg.textContent='Gagal memuat peta. Muat ulang halaman.')
let uiKey=''
let engine,active=null,old=[0,0,0,0],lastPlan=-Infinity,wind=0,hold=0
const cache=new Map(), requests=new Map()
fetch('tiles.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(({instance})=>{
 engine=instance.exports
 if(z>=5&&!w)detail()
}).catch(()=>console.warn('Menggunakan perencana JS'))
function update(){
 x=((x+540)%360+360)%360-180;y=clamp(y,-89,89);z=clamp(z,.001,512)
 if(z>=.75){target=w;panX=panY=0}
 else angle=0
 hold=performance.now()+1800
 clearTimeout(timer)
 if(w||z<5){
  for(const req of requests.values())req.abort()
  msg.textContent=z<.75?farHint:w>0&&z>5?"Detail permukaan simulasi":hint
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
 spin.setAttribute('aria-label',spinning?'Jeda awan':'Gerakkan awan')
}
spin.onclick=()=>{spinning=!spinning;hold=0;mark()}
mark()
function tick(t){
 requestAnimationFrame(tick)
 if(t-lastFrame<32)return
 const dt=Math.min(.1,(t-lastFrame)/1000);lastFrame=t
 if(!spinning||document.hidden||points.size||w>1||z<.75||z>=45)return

 wind=(wind-dt*.002)%1
 draw()
}
requestAnimationFrame(tick)
const points=new Map()
let start,last=0,distance=0
function gap(){const [a,b]=points.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
function zoom(factor,u=innerWidth/2,v=innerHeight*.52){
 flight++
 if(z<.75&&factor<1){panX*=factor;panY*=factor}
 if(z<.75&&factor>1){
  const p=nearest(u,v)
  if(z<.14&&(Math.abs(panX)+Math.abs(panY)>1||Math.hypot(u-innerWidth/2,v-innerHeight*.52)>14)){
   if(Math.hypot(p.sx-u,p.sy-v)<70){
    if(p.i!==target){
     const U=p.sx,V=p.sy
     target=w=p.i;panX=panY=0
     layout(innerWidth,innerHeight)
     panX=(p.sx-U)/scale;panY=(p.sy-V)/scale
     clock.value=820
    }
   }
  }
  const fade=clamp((.75-z*factor)/(.75-z),0,1)/factor**1.8
  panX*=fade;panY*=fade
 }
 z*=factor;update()
}
function move(dx,dy){
 if(z<.75){
  panX=clamp(panX-dx/scale,-15000,15000);panY=clamp(panY-dy/scale,-15000,15000)
  update();return
 }
 x-=dx*1.8/(z*f*rad*Math.max(.23,Math.cos(y*rad)))
 y+=dy*1.8/(z*f*rad);update()
}
c.onpointerdown=e=>{
 flight++;c.setPointerCapture(e.pointerId);points.set(e.pointerId,e)
 start=points.size===1?e:null
 if(points.size===2)distance=gap()
}
c.onpointermove=e=>{
 const old=points.get(e.pointerId);if(!old)return
 points.set(e.pointerId,e)
 if(points.size===1)move(e.clientX-old.clientX,e.clientY-old.clientY)
 if(points.size===2){let next=gap();const [a,b]=points.values();if(distance>2&&next>2)zoom(next/distance,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);distance=next}
}
c.onpointercancel=e=>{points.delete(e.pointerId);start=null}
c.onpointerup=e=>{
 points.delete(e.pointerId)
 if(start&&Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<8){
  if(z<.75){
   const p=nearest(e.clientX,e.clientY)
   if(Math.hypot(p.sx-e.clientX,p.sy-e.clientY)<42){
    if(w!==p.i){x=p.i===0?101:0;y=0;clock.value=820}
    w=p.i;approach(p)
   }
   return
  }
  if(e.timeStamp-last<320&&last){move(cx-e.clientX,cy-e.clientY);z*=2;update();last=0}
  else last=e.timeStamp
 }
}
c.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY)}
clock.oninput=draw;window.onresize=()=>{paint();update()}
$('#plus').onclick=()=>zoom(1.65)
$('#minus').onclick=()=>zoom(1/1.65)
$('#tilt').onclick=()=>{angle=1-angle;if(angle&&z<5)z=10;update()}
function home(){flight++;w=0;x=101;y=6;angle=0;z=1;clock.value=1050;update()}
$('#reset').onclick=home
const dialog=$('dialog'),article=$('article')
$('#close').onclick=()=>dialog.close()
function action(title,fn){
 const button=document.createElement('button');button.textContent=title
 button.onclick=()=>{dialog.close();fn()};article.append(button)
}
$('#info').onclick=()=>{
 article.innerHTML='<h2>Jelajah orbit</h2>Ketuk dua kali untuk mendekat. Gunakan ◒ untuk melihat cakrawala, ◎ untuk kembali, dan ☀ untuk mengatur waktu.<p>Ketinggian, cahaya, dan awan disimulasikan. Pelagia dan pulau terapungnya fiktif. Peta Bumi dan bintang dari <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), diperkecil dan diolah warnanya. Relief orbit rendah dari <a href="https://www.earthdata.nasa.gov/centers/gibs">NASA GIBS</a>, Blue Marble (2004) dan Landsat WELD (2000). Citra historis mungkin memiliki celah. Geser di ruang angkasa lalu ketuk objek untuk terbang mendekat. Jarak, ukuran, posisi orbit, detail halus, dan galaksi disimulasikan. Asteria adalah bintang fiksi. Tekstur planet lain, Bulan dan Matahari juga dari Solar System Scope.</p>'
 for(const [name,lng,lat] of sites){
  action('Jelajahi '+name,()=>{flight++;w=angle=0;x=lng;y=lat;z=192;clock.value=800;update()})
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
