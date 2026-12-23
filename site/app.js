const $=s=>document.querySelector(s),c=$('canvas'),g=c.getContext('webgl2',{antialias:false}),msg=$('#msg')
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
uniform sampler2D dayMap,nightMap,cloud,atlas,prior,other;
uniform vec4 previous;
uniform vec2 solar;
uniform bool reference;
uniform vec4 cam,view,tiles;
uniform float world;
out vec4 color;
const float pi=3.14159265;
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
 float light=reference||world>.5?.82:sin(lat)*sin(solar.y)+cos(lat)*cos(solar.y)*cos(lon+cam.x-solar.x);
 float lit=smoothstep(-.14,.22,light);
 vec3 base=texture(dayMap,uv).rgb;
 vec3 night=texture(nightMap,uv).rgb*2.3;
 vec2 weather=uv;
 float clouds=texture(cloud,weather).r;
 if(world<.5&&!reference){
  float shadow=texture(cloud,weather+vec2(-.0025,-.001)).r;
  base*=1.-shadow*.38*smoothstep(.05,.4,cam.z);
 }
 if(reference)clouds=0.;
 if(world>1.5){
  base=texture(other,uv).rgb;
  night=vec3(0.);clouds=0.;
  if(world>9.5){color=vec4(base*1.16,1.);return;}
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
const overlay=$('#space'),ctx=overlay.getContext('2d')
const epoch=new Date(),days=epoch.getTime()/86400000-10957.5
// Preserve saved IDs. Skip retired fictional objects.
const bodies=[
 ['Bumi','',6371.0084,2],null,
 ['Merkurius','mercury',2439.4,0],
 ['Venus','venus_atmosphere',6051.8,1],
 ['Mars','mars',3389.5,3],
 ['Jupiter','jupiter',69911,4],
 ['Saturnus','saturn',58232,5],
 ['Uranus','uranus',25362,6],
 ['Neptunus','neptune',24622,7],
 ['Bulan','moon',1737.4],
 ['Matahari','sun',695700]
].map((row,i)=>{
 if(!row)return null
 const [name,file,radius,index]=row
 return {name,file,radius,i,...(index===undefined?{X:0,Y:0}:planetOrbit(index,days))}
})
const objects=bodies.filter(Boolean)
const AU=149597870.7,LY=63241.077084,PC=206264.806247
const astroNames=['Earth',null,'Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Moon','Sun']
let sunLat=0,sunLon=0,atlasLight=false
function refreshSky(){
 epoch.setTime(Date.now())
 const rot=Astronomy.Rotation_EQJ_ECL()
 for(const p of objects){
  const vector=Astronomy.HelioVector(astroNames[p.i],epoch)
  const e=Astronomy.RotateVector(rot,vector)
  Object.assign(p,{X:e.x,Y:-e.y,Z:e.z})
 }
 const s=Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(epoch),Astronomy.GeoVector('Sun',epoch,true))
 sunLat=Math.atan2(s.z,Math.hypot(s.x,s.y))
 sunLon=Math.atan2(s.y,s.x)-Astronomy.SiderealTime(epoch)*15*rad
}
refreshSky()
function updateSky(){
 if(document.hidden)return
 refreshSky();uiKey='';draw()
}
setInterval(updateSky,10000)
document.addEventListener('visibilitychange',updateSky)
function earthDistance(p){
 const a=bodies[0]
 return Math.hypot(p.X-a.X,p.Y-a.Y,p.Z-a.Z)*AU
}
const number=(n,d=4)=>n.toLocaleString('id-ID',{maximumSignificantDigits:d})
const starsAt=.0037
function span(level){return 70*(.03/level)**3.6}
function zoomFor(width){return .03*(70/width)**(1/3.6)}
function widthText(width){
 return width>LY?number(width/LY,3)+' th cahaya':width<.1?number(width*AU,3)+' km':number(width,3)+' AU'
}
const names=bodies.map(b=>b?.name)
// Project a textured sphere once per object. Keep only the small rendered disc.
function makeDisc(p){
 const img=new Image()
 img.onload=()=>{
  const surface=document.createElement('canvas'),N=160
  surface.width=512;surface.height=256
  const pen=surface.getContext('2d',{willReadFrequently:true})
  pen.drawImage(img,0,0,512,256)
  const map=pen.getImageData(0,0,512,256).data
  surface.width=surface.height=N
  const frame=pen.createImageData(N,N)
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const X=(i+.5)*2/N-1,Y=1-(j+.5)*2/N
   if(X*X+Y*Y>1)continue
   const Z=Math.sqrt(1-X*X-Y*Y)
   const u=Math.floor(512*(.5+Math.atan2(X,Z)/(2*Math.PI)+(p.i===0?.29:0)))%512
   const v=Math.floor(256*(.5-Math.asin(Y)/Math.PI))
   const light=p.i===10?1.12:.16+1.06*Math.sqrt(Math.max(0,Z*.78-X*.53+Y*.29))
   const dest=4*(j*N+i)
   for(let k=0;k<3;k++)frame.data[dest+k]=map[4*(v*512+u)+k]*light
   frame.data[dest+3]=255
  }
  pen.putImageData(frame,0,0);p.disc=surface;draw()
 }
 img.src='discs/'+(p.file||'earth')+'.webp'
}
objects.forEach(makeDisc)
let readyWorld=0
let target=0,panX=0,panY=0,scale=1,flight=0,loadedWorld=0
const farHint='Geser untuk menjelajah · Ketuk objek untuk mendekat'
function textureFor(i){
 if(i===loadedWorld)return
 loadedWorld=i
 if(i<2)return
 const img=new Image()
 img.onload=()=>{if(loadedWorld===i){readyWorld=i;upload(6,img)}}
 img.onerror=()=>{if(w===i)msg.textContent='Tekstur gagal dimuat'}
 img.src='worlds/'+bodies[i].file+'.webp'
}
function circle(X,Y,R,fill){
 ctx.beginPath();ctx.arc(X,Y,R,0,Math.PI*2)
 if(fill){ctx.fillStyle=fill;ctx.fill()}else ctx.stroke()
}
function layout(W,H){
 const b=bodies[target],anchor=bodies[10]
 const k=clamp((z-.03)/.012,0,1)
 scale=Math.min(W,H)/span(z)
 const mx=anchor.X+(b.X-anchor.X)*k+panX,my=anchor.Y+(b.Y-anchor.Y)*k+panY
 for(const p of objects){
  p.sx=W/2+(p.X-mx)*scale;p.sy=H*.52+(p.Y-my)*scale
 }
}
function innerGroup(){
 return z>=.016&&z<.12&&scale<17
}
function innerView(){
 const id=++flight,from=z,t0=performance.now(),to=zoomFor(4)
 const dx=panX,dy=panY
 target=w=10
 function frame(t){
  if(id!==flight)return
  const q=clamp((t-t0)/650,0,1)
  const k=q*q*(3-2*q)
  z=from*(to/from)**k
  panX=dx*(1-k)*span(z)/span(from)
  panY=dy*(1-k)*span(z)/span(from)
  update()
  if(q<1)requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}
function scene(W,H){
 if(overlay.width!==c.width||overlay.height!==c.height){overlay.width=c.width;overlay.height=c.height}
 ctx.setTransform(ratio,0,0,ratio,0,0)
 ctx.clearRect(0,0,W,H)
 $('#light').hidden=!!w
 document.body.classList.toggle('inStars',z<starsAt)
 $('#turn').hidden=z>=starsAt
 const far=z<.75
 document.body.classList.toggle('far',far)
 if(!far){
  if(w===6&&z<1.7)rings(cx,cy,f/Math.sqrt((1+1.8/z)**2-1),true)
  if(!w&&z>3&&!angle)landmarks()
  return
 }
 layout(W,H)
 if(z<starsAt){drawStars(W,H);return}
 const blend=clamp((.75-z)/.44,0,1)
 ctx.globalAlpha=blend
 ctx.strokeStyle='#9fc6f733';ctx.lineWidth=.8
 const sun=bodies[10],zoom=Math.min(2,z/.032)
 ctx.globalAlpha=blend*clamp(z/.018,0,1)
 for(const p of objects){
  if(!p.path)continue
  ctx.beginPath()
  for(const [a,b] of p.path)ctx.lineTo(sun.sx+a*scale,sun.sy+b*scale)
  ctx.closePath();ctx.stroke()
 }
 const labels=[],occupied=[]
 const font=clamp(12+3*Math.log2(zoom),7,15)
 ctx.font=font+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 const fade=clamp((z-.012)/.016,0,1)
 for(const p of objects){
  const {sx:u,sy:v,i}=p
  p.label=null
  if(!visible(p)||u< -80||u>W+80||v< -80||v>H+80)continue
  const near=objects.reduce((d,b)=>b===p||!visible(b)?d:Math.min(d,Math.hypot(u-b.sx,v-b.sy)),Infinity)
  const R=Math.max(.8,Math.min(Math.max(1.3,near*.43),31,(i===10?17:9*(p.radius/6371)**.25)*zoom**.86*(z>.064?Math.sqrt(z/.064):1)))
  const box=i===6?R*1.85:R
  occupied.push([u-box,v-R,u+box,v+R])
  labels.push({p,u,v,R,box})
  ctx.globalAlpha=blend*(i===w?clamp((.132-z)/.042,0,1):1)
  if(i===10){
   const halo=ctx.createRadialGradient(u,v,0,u,v,R*3.6)
   halo.addColorStop(0,'#ffd77e');halo.addColorStop(.3,'#ff9e3577');halo.addColorStop(1,'#f8721600')
   circle(u,v,R*3.6,halo)
  }
  if(i===6)rings(u,v,R,false)
  if(p.disc)ctx.drawImage(p.disc,u-R,v-R,2*R,2*R)
  if(i===6)rings(u,v,R,true)
 }
 ctx.shadowColor='#000';ctx.shadowBlur=4
 ctx.fillStyle='#eef7ff'
 for(const {p,u,v,R,box} of labels){
  if(!fade||p.i===w&&z>.11)continue
  const title=p.i===10&&innerGroup()?'Planet dalam':p.name
  const b=ctx.measureText(title).width/2+3,h=font*.65
  const dx=box+b+3,dy=R+h+4
  for(const [a,d] of [[0,dy],[0,-dy],[dx,0],[-dx,0],[dx,dy],[-dx,-dy]]){
   const X=u+a,Y=v+d
   if(X-b<2||X+b>W-2||Y-h<0||Y+h>H)continue
   if(occupied.some(([l,t,r,bottom])=>X+b>l&&X-b<r&&Y+h>t&&Y-h<bottom))continue
   p.label=[X-b,Y-h,X+b,Y+h];occupied.push(p.label)
   ctx.globalAlpha=blend*fade
   ctx.fillText(title,X,Y);break
  }
 }
 ctx.globalAlpha=1;ctx.shadowBlur=0
}
function visible(p){
 if(z<.016)return p.i===10
 if(innerGroup()&&p.a<2)return false
 return p.i!==9||scale>8200&&Math.hypot(p.sx-bodies[0].sx,p.sy-bodies[0].sy)>18}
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
 const label=objects.find(p=>p.label&&p.label[0]<=u&&p.label[2]>=u&&p.label[1]<=v&&p.label[3]>=v)
 if(label)return label
 return objects.filter(visible).sort((a,b)=>Math.hypot(a.sx-u,a.sy-v)-Math.hypot(b.sx-u,b.sy-v))[0]
}
function approach(p){
 const id=++flight,from=z,begin=performance.now()
 const oldU=p.sx,oldV=p.sy
 // Preserve the current camera center when changing orbital anchor.
 target=p.i;panX=panY=0;layout(innerWidth,innerHeight)
 const dx=(p.sx-oldU)/scale,dy=(p.sy-oldV)/scale
 panX=dx;panY=dy
 const to=from<.016?.03:1
 function step(t){
  if(id!==flight)return
  const a=clamp((t-begin)/950,0,1),q=a*a*(3-2*a)
  z=from*(to/from)**q
  panX=dx*(1-q)*span(z)/span(from);panY=dy*(1-q)*span(z)/span(from)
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
 c.style.opacity=w&&readyWorld!==w?0:clamp((z-.09)/.04,0,1)
 textureFor(w)
 g.uniform2f(loc('solar'),sunLon,sunLat);g.uniform1i(loc('reference'),atlasLight?1:0)
 g.uniform4f(loc('cam'),x*rad,y*rad,1.8/z,angle*Math.asin(1/(1+1.8/z))*.83)
 g.uniform4f(loc('view'),cx*ratio,(H-cy)*ratio,f*ratio,0)
 g.uniform4f(loc('tiles'),...region)
 g.uniform4f(loc('previous'),...old)
 g.uniform1f(loc('world'),w)
 if(z>.09)g.drawArrays(g.TRIANGLES,0,3)
 if(z<starsAt)return
 const nextKey=[atlasLight,z,w,angle,innerGroup()].join();if(uiKey===nextKey)return;uiKey=nextKey
 $('small').textContent=z<.75?'PETA ORBIT · '+epoch.toISOString().slice(11,16)+' UTC':w?'ATLAS PLANET':'BUMI · '+epoch.toISOString().slice(11,16)+' UTC'
 $('#light').textContent=atlasLight?'◉　Peta terang':'☀　Cahaya sesuai waktu'
 $('output').textContent=z<.75?'Skala layar · '+widthText(span(z))+' / sisi pendek':w?'Dari Bumi ≈ '+number(earthDistance(bodies[w]),6)+' km':'Kamera ↑ '+number(11468/z,5)+' km'
 $('h1').textContent=z<.14?'Tata Surya':names[w]
 $('h1').style.opacity=z<.14?1:clamp((z-.14)/.16,0,1)
 $('h1').style.transformOrigin='left'
 $('h1').style.transform='scale('+(z<.14?1:clamp(z/.75,.55,1))+')'
 if(z<.14)$('output').textContent=widthText(span(z))+' / sisi pendek · ikon diperbesar'
 if(z<.75)msg.textContent=innerGroup()?'Ketuk pusat untuk melihat planet dalam':farHint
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
const hint='Cubit untuk zoom · Geser untuk melihat'
Promise.all(['daymap','nightmap','clouds'].map(async(name,i)=>{
 let img=new Image();img.src=i===0?'earth.webp':name+'.jpg';await img.decode();upload(i,img)
})).then(()=>{if(z>=.75&&z<5)msg.textContent=hint}).catch(()=>msg.textContent='Gagal memuat peta. Muat ulang halaman.')
let uiKey=''
let engine,active=null,old=[0,0,0,0],lastPlan=-Infinity
const cache=new Map(), requests=new Map()
fetch('tiles.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(({instance})=>{
 engine=instance.exports
 if(z>=5&&!w)detail()
}).catch(()=>console.warn('Menggunakan perencana JS'))
function update(){
 x=((x+540)%360+360)%360-180;y=clamp(y,-89,89);z=clamp(z,.00016,w?12:512)
 if(z>=.75){target=w;panX=panY=0}
 else angle=0
 clearTimeout(timer)
 if(w||z<5){
  for(const req of requests.values())req.abort()
  msg.textContent=z<.75?farHint:w>0&&z>5?"Tekstur ilustrasi · Solar System Scope":hint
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
$('#light').onclick=()=>{atlasLight=!atlasLight;draw()}
const points=new Map()
let start,last=0,distance=0
function gap(){const [a,b]=points.values();return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
function zoom(factor,u=innerWidth/2,v=innerHeight*.52){
 flight++
 if(z<starsAt){starZoom(factor,u,v);return}
 if(z*factor<starsAt){enterStars();z*=factor;update();return}
 if(z<.75&&factor<1){panX*=factor;panY*=factor}
 if(z<.75&&factor>1){
  const p=nearest(u,v)
  if(z<.14&&((Math.abs(panX)+Math.abs(panY))*scale>10||Math.hypot(u-innerWidth/2,v-innerHeight*.52)>14)){
   if(Math.hypot(p.sx-u,p.sy-v)<70){
    if(p.i!==target){
     const U=p.sx,V=p.sy
     target=w=p.i;panX=panY=0
     layout(innerWidth,innerHeight)
     panX=(p.sx-U)/scale;panY=(p.sy-V)/scale
     atlasLight=false
    }
   }
  }
  const fade=clamp((.75-z*factor)/(.75-z),0,1)/factor**4.2
  panX*=fade;panY*=fade
 }
 z*=factor;update()
}
function move(dx,dy){
 if(z<starsAt){starMove(dx,dy);return}
 if(z<.75){
  const limit=span(z)*.8+32;panX=clamp(panX-dx/scale,-limit,limit);panY=clamp(panY-dy/scale,-limit,limit)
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
  if(z<starsAt){hitStar(e.clientX,e.clientY);return}
  if(z<.75){
   const p=nearest(e.clientX,e.clientY)
   if(Math.hypot(p.sx-e.clientX,p.sy-e.clientY)<Math.max(42,p.label?68:0)){
    if(p.i===10&&innerGroup()){innerView();return}
    if(w!==p.i){x=p.i===0?101:0;y=0;atlasLight=false}
    w=p.i;approach(p)
   }
   return
  }
  if(e.timeStamp-last<320&&last){move(cx-e.clientX,cy-e.clientY);z*=2;update();last=0}
  else last=e.timeStamp
 }
}
c.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY)}
window.onresize=()=>{paint();update()}
let zoomGoal=null
function zoomButton(factor){
 if(z<starsAt||matchMedia('(prefers-reduced-motion: reduce)').matches){
  zoom(factor);return
 }
 const from=z,t0=performance.now(),id=++flight
 const to=clamp((zoomGoal?.id===id-1?zoomGoal.to:z)*factor,.00016,w?12:512)
 zoomGoal={id,to}
 const dx=panX,dy=panY
 function frame(t){
  if(id!==flight)return
  const q=clamp((t-t0)/240,0,1)
  const old=z
  z=from*(to/from)**(1-(1-q)**3)
  if(q===1)z=to
  if(old>=starsAt&&z<starsAt)enterStars()
  const fade=z>from?(from/z)**4.2:z/from
  panX=dx*fade;panY=dy*fade
  update()
  if(q<1)requestAnimationFrame(frame)
  else zoomGoal=null
 }
 requestAnimationFrame(frame)
}
$('#plus').onclick=()=>zoomButton(1.65)
$('#minus').onclick=()=>zoomButton(1/1.65)
$('#tilt').onclick=()=>{angle=1-angle;if(angle&&z<5)z=10;update()}
function home(){flight++;w=0;x=101;y=6;angle=0;z=1;atlasLight=false;update()}
$('#reset').onclick=home
const dialog=$('dialog'),article=$('article')
$('#close').onclick=()=>dialog.close()
function action(title,fn){
 const button=document.createElement('button');button.textContent=title
 button.onclick=()=>{dialog.close();fn()};article.append(button)
}
$('#info').onclick=()=>{
 if(z<starsAt){starHelp();return}
 const b=bodies[w]
 article.innerHTML='<h2>Atlas planet</h2><p>'+b.name+' · Jari-jari '+number(b.radius,7)+' km'+(b.a?' · Sumbu semi-mayor orbit '+number(b.a,5)+' AU':'')+'</p><p>Jarak dari pusat Bumi ≈ '+number(earthDistance(b),6)+' km<br>Jarak dari Matahari ≈ '+number(Math.hypot(b.X,b.Y,b.Z),6)+' AU</p><p>Posisi dihitung setiap 10 detik dari waktu perangkat dengan <a href="https://github.com/cosinekitty/astronomy">Astronomy Engine</a>. Garis orbit memakai <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html">elemen JPL</a>. Peta diproyeksikan ke bidang ekliptika, dengan ikon diperbesar. Jarak angka dihitung dalam tiga dimensi.</p><p>Waktu Matahari menentukan sisi terang Bumi. Tekstur awan, bintang dan planet adalah ilustrasi <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, ukuran dan warna disesuaikan). Peta terang dan planet lain memakai pencahayaan rata. Citra arsip <a href="https://www.earthdata.nasa.gov/centers/gibs">NASA GIBS</a> berasal dari Blue Marble 2004 dan Landsat WELD 2000. Ini bukan video langsung.</p>'
 action('Buka katalog NASA',()=>openSearch())
 for(const [name,lng,lat] of sites){
  action('Jelajahi '+name,()=>{flight++;w=angle=0;x=lng;y=lat;z=192;atlasLight=true;update()})
 }
 dialog.showModal()
}
$('#star').onclick=()=>{
 article.innerHTML='<h2>Lokasi favorit</h2>Tersimpan di browser ini.'
 try{
 const list=JSON.parse(localStorage.getItem('orbit')||'[]')
 action('＋ Simpan posisi sekarang',()=>{
  try{localStorage.setItem('orbit',JSON.stringify([[w,x,y,z,angle,atlasLight],...list].slice(0,30)));msg.textContent='Lokasi tersimpan'}
  catch{msg.textContent='Penyimpanan gagal'}
 })
 list.filter(p=>bodies[p[0]]).forEach(p=>action(names[p[0]]+' · '+p[2].toFixed(2)+'°, '+p[1].toFixed(2)+'°',()=>{
  flight++;[w,x,y,z,angle]=p;atlasLight=p[5]===true;update()
 }))
 }catch{article.textContent='Penyimpanan browser tidak tersedia.'}
 dialog.showModal()
}
draw()
