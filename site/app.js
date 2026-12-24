const $=s=>document.querySelector(s),c=$('#planets'),g=c.getContext('webgl2',{antialias:false}),msg=$('#msg')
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
uniform mat3 inverseView;
uniform vec4 dem;
uniform sampler2D terrain;
float elevation(vec2 st){
 vec4 raw=texture(terrain,st);
 if(raw.a<.995||any(lessThan(st,vec2(0.)))||any(greaterThan(st,vec2(1.))))return 0.;
 return max(0.,dot(raw.rgb*255.,vec3(256.,1.,.00390625))-32768.);
}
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
 return mix(base,hi.rgb,hi.a*smoothstep(0.,.13,edge)*(1.-smoothstep(.97,1.,min(hi.r,min(hi.g,hi.b))))*step(.008,max(hi.r,max(hi.g,hi.b))));
}
void main(){
 vec2 p=(gl_FragCoord.xy-view.xy)/view.z;
 vec3 ray=inverseView*normalize(vec3(p,-1.));

 float d=1.+cam.z;
 float k=1.-dot(ray.xy,ray.xy)*d*d;
 vec3 air=mix(vec3(.17,.49,1.),vec3(.08,.95,.91),min(1.,world));
 if(world>1.5)air=world>9.5?vec3(1.,.52,.08):vec3(.025);
 float glow=exp(min(0.,k*(world>9.5?1.4:12.)))*(world>9.5?1.:.62);
 if(k<0.||ray.z>0.){
  color=ray.z>0.?vec4(0.):vec4(air*glow*.8,glow*.8)*smoothstep(0.,.21,-ray.z);return;
 }
 vec3 n=normalize(vec3(0.,0.,d)+ray*(-ray.z*d-sqrt(k)));
 float lat=asin(clamp(n.y*cos(cam.y)+n.z*sin(cam.y),-1.,1.));
 float lon=atan(n.x,n.z*cos(cam.y)-n.y*sin(cam.y));
 vec2 uv=vec2(.5+(lon+cam.x)/(2.*pi),.5-lat/pi);
 float light=reference||world>.5?.72:sin(lat)*sin(solar.y)+cos(lat)*cos(solar.y)*cos(lon+cam.x-solar.x);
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
  float shade=1.;
  if(dem.z>0. && cam.z<.042 && abs(lat)<1.48){
   vec2 merc=vec2(fract(uv.x),.5-log(tan(pi*.25+lat*.5))/(2.*pi));
   vec2 st=(merc*dem.z-dem.xy)*.25;
   float spacing=40075016.*cos(lat)/(dem.z*256.);
   float height=elevation(st);
   vec2 delta=ray.xy/max(.25,-ray.z)*vec2(1.,-1.);
   st-=delta*height/(spacing*1024.);
   height=elevation(st);
   uv-=delta*height/vec2(40075016.*cos(lat),20037508.);
   vec2 stepUV=vec2(1./1024.,0.);
   float a=elevation(st+stepUV)-elevation(st-stepUV);
   float b=elevation(st+stepUV.yx)-elevation(st-stepUV.yx);
   vec3 normal=normalize(vec3(-a,-b,2.*spacing));
   float slope=dot(normal,normalize(vec3(-.65,-.5,.72)));
   shade=mix(1.,clamp(.36+.98*slope,.36,1.33),smoothstep(.0,50.,height));
  }
  base=layer(atlas,tiles,uv,layer(prior,previous,uv,base))*shade;
 }
 base=mix(base,vec3(1.),min(1.,clouds*1.25)*smoothstep(.04,.52,cam.z));
 vec3 rgb=base*(.042+lit*(.17+sqrt(max(0.,light))))+night*(1.-lit);
 float rim=pow(max(0.,1.-sqrt(k)),2.);
 rgb+=air*(rim*.94+.045)*(.1+lit);
 if(world<.5)rgb+=vec3(.56,.79,1.)*pow(rim,4.)*lit;
 color=vec4(rgb,1.);
}`)
g.linkProgram(program)
if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program))
g.useProgram(program)
const loc=name=>g.getUniformLocation(program,name)
const textures=['dayMap','nightMap','cloud','terrain','atlas','prior','other'].map((name,i)=>{
 let t=g.createTexture()
 g.activeTexture(g.TEXTURE0+i)
 g.bindTexture(g.TEXTURE_2D,t)
 g.uniform1i(loc(name),i)
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,null)
 return t
})
let z=1,x=118,y=-3,w=0,angle=0,ratio,f,cx,cy,timer,region=[0,0,0,0],pending=false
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
function earthDistance(p){
 const a=bodies[0]
 return Math.hypot(p.X-a.X,p.Y-a.Y,p.Z-a.Z)*AU
}
const number=(n,d=4)=>n.toLocaleString('id-ID',{maximumSignificantDigits:d})
const names=bodies.map(b=>b?.name)
function rings(u,v,r,front){
 ctx.save();ctx.translate(u,v);ctx.rotate(-.23)
 for(let k=0;k<12;k++){
  ctx.strokeStyle=k===8?'#38283688':'#e4c89790';ctx.lineWidth=r*.047
  ctx.beginPath();ctx.ellipse(0,0,r*(1.22+k*.052),r*(.29+k*.012),0,front?-.48:0,front?3.62:Math.PI*2);ctx.stroke()
 }
 ctx.restore()
}
const sites=[['Bromo',112.95,-7.94],['Rinjani',116.46,-8.41],['Tambora',118,-8.25],['Merapi',110.45,-7.54],['Krakatau',105.42,-6.1],['Toba',98.53,2.62],['Everest',86.925,27.988],['Fuji',138.727,35.36]]
function upload(i,img){
 g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,textures[i])
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img)
 g.generateMipmap(g.TEXTURE_2D)
 g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
 draw()
}
const hint='Cubit untuk zoom · Geser untuk melihat'
function loadEarthMaps(){
 return Promise.all(['daymap','nightmap','clouds'].map(async(name,i)=>{
 let img=new Image();img.src=i===0?'earth.webp':name+'.jpg';await img.decode();upload(i,img)
})).then(()=>{if(z>=.75&&z<5)msg.textContent=hint}).catch(()=>msg.textContent='Gagal memuat peta. Muat ulang halaman.')
}
let uiKey=''
let engine,active=null,old=[0,0,0,0],lastPlan=-Infinity
const cache=new Map(), requests=new Map()
fetch('tiles.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(({instance})=>{
 engine=instance.exports
 if(z>=5&&!w&&f)detail()
}).catch(()=>console.warn('Menggunakan perencana JS'))
function detail(){
 lastPlan=performance.now()
 const dy=(tilted?6:1)*1.8/z/f/rad, width=innerWidth*dy/Math.max(.17,Math.cos(y*rad)),height=innerHeight*dy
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
 if(w||z<5||!active||chart||window.visit?.active)return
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
const dialog=$('dialog'),article=$('article')
$('#close').onclick=()=>dialog.close()
function action(title,fn){
 const button=document.createElement('button');button.textContent=title
 button.onclick=()=>{dialog.close();fn()};article.append(button)
}
