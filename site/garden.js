// A fictional walkable garden inspired by the coast of Bali. All units are metres.
function buildGarden(refresh){
 const T=THREE,world=new T.Scene(),eye=new T.PerspectiveCamera(65,1,.045,850)
 world.fog=new T.FogExp2(0xdce7e6,.014)
 const {sin,cos,PI,pow}=Math,TAU=PI*2
 let seed=560873
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const range=(a,b)=>a+(b-a)*random(),pick=a=>a[Math.floor(random()*a.length)]
 const collisions=[],loader=new T.TextureLoader(),sheets={},materials={},groups=new Map()
 const cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,10),boulder=new T.IcosahedronGeometry(1,0)
 const dummy=new T.Object3D(),color=new T.Color()
 const vec=(...v)=>new T.Vector3(...v)
 function map(id){
  if(sheets[id])return sheets[id]
  const t=loader.load('land/'+id+'.webp',()=>{
   if(id==='fern')world.userData.shadow=true
   refresh()
  })
  t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return sheets[id]=t
 }
 function material(name,id,props={}){
  return materials[name]=new T.MeshLambertMaterial({map:id?map(id):null,...props})
 }
 material('plain');material('wood','fine_grained_wood')
 material('bark','palm_tree_bark');material('lawn','grass_ground')
 material('rock','concrete_moss');material('stone','stone_pavers')
 material('wall','mossy_stone_wall');material('thatch','reed_roof_04',{side:T.DoubleSide})
 material('roof','clay_roof_tiles_02',{side:T.DoubleSide})
 material('leaf','island_leaf',{side:T.DoubleSide});material('fern','fern',{side:T.DoubleSide,alphaTest:.5})
 materials.glass=new T.MeshPhongMaterial({color:0x203c42,shininess:95,specular:0xbddce3})
 materials.glow=new T.MeshBasicMaterial({color:0xffe2a1})
 const sky=new T.Mesh(new T.SphereGeometry(530,48,32),new T.MeshBasicMaterial({map:map('sky'),side:T.BackSide,fog:false}))
 sky.rotation.y=.5;world.add(sky)
 const sun=new T.DirectionalLight(0xffe9ca,3.05)
 sun.position.set(-23,33,27);sun.target.position.set(0,0,0);sun.castShadow=true
 sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-23,right:23,top:24,bottom:-24,near:.5,far:100})
 sun.shadow.normalBias=.018;sun.shadow.bias=-.00013;sun.shadow.radius=2
 world.add(sun,sun.target,new T.HemisphereLight(0xfff9ee,0xb5a988,2.05))
 // Batch transforms by geometry/material so the amount of detail does not
 // determine the number of WebGL draw calls.
 function place(geometry,m,tint,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
  // Keep distant foliage out of the near shadow pass.
  const distant=Math.hypot(x,z)>30
  const key=geometry.uuid+m+distant
  if(!groups.has(key))groups.set(key,{geometry,m,distant,instances:[]})
  dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ')
  dummy.scale.set(w,h,d);dummy.updateMatrix()
  groups.get(key).instances.push([dummy.matrix.clone(),tint])
 }
 const box=(m,t,x,y,z,w,h,d,yaw=0)=>place(cube,m,t,x,y,z,w,h,d,0,yaw)
 function beam(m,t,a,b,r){
  const v=b.clone().sub(a)
  dummy.quaternion.setFromUnitVectors(vec(0,1,0),v.clone().normalize())
  const {x,y,z}=a.clone().lerp(b,.5)
  place(cylinder,m,t,x,y,z,r,v.length()+.02,r,dummy.rotation.x,dummy.rotation.y,dummy.rotation.z)
 }
 function surface(vertices,uv,indices,colors){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(colors)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices);geo.computeVertexNormals();return geo
 }
 const stone=0xc7c1ad,shadow=0x3f3427,brick=0xb65732,white=0xfff5df
 const wood=0xd49b6c,dark=0x784024,gold=0xefba68
 // Four sloping roof faces. Form a curved eave and lift the corners.
 const roofs=new Map()
 function roof(x,y,z,w,d,h,type='roof',peak=.22){
  const id=[w,d,h,type,peak].join()
  if(!roofs.has(id)){
   const pts=[],uv=[],tri=[]
   for(let side=0;side<4;side++){
    const nx=side%2?d:w,nz=side%2?w:d,theta=side*PI/2
    const base=pts.length/3
    for(let j=0;j<=5;j++)for(let i=0;i<=10;i++){
     const a=i/5-1,b=j/5
     const X=a*nx*.5*(1-b+b*peak),Z=nz*.5*(1-b+b*peak)
     const Y=h*(.68*b+.32*b*b+.11*pow(a,6)*(1-b))
     pts.push(X*cos(theta)-Z*sin(theta),Y,Z*cos(theta)+X*sin(theta))
     uv.push((X+nx*.5)/2.4,b*nz*.29)
     if(i&&j){const n=base+j*11+i;tri.push(n-12,n-11,n,n-12,n,n-1)}
    }
   }
   roofs.set(id,surface(pts,uv,tri))
  }
  place(roofs.get(id),type,type==='thatch'?0xa18c74:0xeccbb6,x,y,z)
  box('wood',dark,x,y-.05,z,w*.98,.16,d*.98)
  box('wood',shadow,x,y+h,z,w*peak+.07,.14,d*peak+.07)
  for(const s of [-1,1])for(const q of [-1,1]){
   beam('wood',type==='thatch'?shadow:0x9e4929,vec(x+s*w/2,y+h*.115,z+q*d/2),vec(x+s*w*peak/2,y+h,z+q*d*peak/2),.062)
   place(boulder,'plain',gold,x+s*w/2,y+h*.115+.045,z+q*d/2,.07,.155,.07)
  }
 }
 function plinth(x,z,w,d,height=.64){
  box('wall',stone,x,height*.5,z,w,height,d)
  for(const [h,r,t] of [[.1,.13,0x776952],[height-.08,.2,0xa39178],[height,.08,0xe9dec2]])
   box('rock',t,x,h,z,w+r,.12,d+r)
 }
 function pavilion(x,z,temple=false,far=false){
  const w=temple?5:8,d=temple?5:6
  if(!far)collisions.push([x,z,w/2+.15,d/2+.1,temple?13:7])
  plinth(x,z,w+1,d+1,.76)
  box('wood',wood,x,.85,z,w+1,.16,d+1)
  if(!temple){
   box('plain',white,x,2.36,z,w-.98,3,d-1.5)
   for(const side of [-1,1])for(let i=0;i<4;i++){
    const xw=x+(i-1.5)*1.61,zw=z+side*(d*.5-.73)
    box('glass',white,xw,2.24,zw,1.51,2.57,.09)
    if(!far)for(const t of [-1,0,1])box('wood',wood,xw+t*.76,2.24,zw+side*.05,.055,2.59,.08)
    box('wood',dark,xw,3,zw+side*.08,1.55,.066,.08)
   }
   for(const side of [-1,1]){
    box('glass',white,x+side*(w*.5-.46),2.34,z,.12,2.6,3.9)
    if(!far)for(let i=-12;i<=12;i++)box('wood',wood,x+side*(w*.5-.32),2.35,z+i*.16,.15,2.73,.046)
   }
  }else{
   box('wood',0xcc8953,x,2.15,z,3,2.6,3)
   box('plain',shadow,x,2,z+1.51,1.9,2.18,.12)
   for(const s of [-1,1]){
    box('wood',wood,x+s*.39,2.02,z+1.6,.74,2.05,.12)
    for(let k=0;k<4;k++)box('plain',gold,x+s*.4,1.34+k*.44,z+1.68,.53,.04,.06)
   }
  }
  for(const s of [-1,1])for(let k=-1;k<=1;k++){
   const u=x+w*k/2,v=z+s*d/2
   box('wood',wood,u,2.32,v,.21,3.04,.21)
   for(const h of [1.12,3.52,3.73])box('plain',h===3.52?gold:dark,u,h,v,.3,.1,.3)
   if(k!==0)box('rock',stone,u,1.03,v,.44,.34,.44)
  }
  box('wood',dark,x,3.8,z,w+.76,.28,d+.76)
  if(temple){
   for(let k=0;k<5;k++){
    const a=7-k*1.04,b=3.99+1.49*k
    box('wood',dark,x,b+.53,z,a*.45,1.39,a*.45)
    roof(x,b,z,a,a,1.11,'thatch',.35)
    box('plain',gold,x,b-.1,z,a,.045,a)
   }
   for(let j=0;j<5;j++)place(boulder,'plain',gold,x,11.2+j*.23,z,.32-.054*j,.23,.32-.054*j)
  }else{
   roof(x,4,z,10.5,8.4,2.36,'roof')
   if(!far)for(let i=0;i<17;i++)box('wood',dark,x+(i-8)*.59,3.85,z,.09,.14,8.24)
  }
  if(!far)for(let k=0;k<6;k++)box('rock',stone,x,.075*(k+1),z+d/2+.68+(5-k)*.28,2.44,.15*(k+1),.32)
 }
 function lamp(x,z,h=1.35){
  for(const [a,w,b] of [[.04,.52,.08],[.17,.36,.2],[.59,.23,.72],[.942,.42,.1],[1.35,.5,.08]])
   box('rock',0x928670,x,a*h/1.35,z,w,b*h/1.35,w)
  box('glow',0xffb85d,x,1.16*h/1.35,z,.29,.35*h/1.35,.29)
  for(const a of [-1,1])for(const b of [-1,1])box('wood',dark,x+a*.15,1.16*h/1.35,z+b*.15,.038,.36*h/1.35,.038)
  place(boulder,'rock',stone,x,h+.12,z,.33,.19,.33)
  collisions.push([x,z,.3,.3,h+.2])
 }
 // A reflecting garden pool and the covered walk around it.
 const lawn=new T.PlaneGeometry(360,360)
 const lawnUV=lawn.attributes.uv
 for(let i=0;i<lawnUV.count;i++)lawnUV.setXY(i,lawnUV.getX(i)*68,lawnUV.getY(i)*68)
 place(lawn,'lawn',0x94b46b,0,-.055,0,1,1,1,-PI*.5)
 box('plain',0x83796c,0,-.005,0,2.32,.124,55)
 for(let i=-26;i<=26;i++){
  for(const s of [-1,1]){
   box('stone',0xfff5dd,s*.564,.008,1.06*i,1.118,.118,1.035,range(-.009,.009))
   box('rock',0x968875,s*1.19,.006,1.06*i,.108,.102,1.04)
   if(Math.abs(i)<=10)box('rock',stone,s*8.94,.015,1.06*i,.3,.16,1.06)
  }
 }
 for(const s of [-1,1])for(let i=-19;i<=19;i++){
  if(Math.abs(i)>1)box('stone',white,i*1.07,.005,s*12.2,1.055,.12,2.19)
  if(Math.abs(i)>1&&Math.abs(i)<9)box('rock',stone,i*1.04,.012,s*10.98,1.04,.17,.22)
 }
 pavilion(0,-17.9,true)
 pavilion(-13.89,-3);pavilion(14.12,-5)
 pavilion(13.8,18);pavilion(-13.5,19)
 for(const s of [-1,1])for(const j of [-13,12,6,0,-6,17,22])lamp(s*1.59,j,.96)
 for(let i=0;i<23;i++){
  const a=i*2.4,r=range(30,55)
  pavilion(r*cos(a),r*sin(a),false,true)
 }
 // Palm fronds share a cutout of individually tapered leaflets.
 function palmMask(){
  const sheet=document.createElement('canvas');sheet.width=768;sheet.height=256
  const c=sheet.getContext('2d')
  c.fillStyle='#8caa45';c.fillRect(0,125,765,5)
  for(const s of [-1,1])for(let i=0;i<84;i++){
   const x=30+i*8.3,p=i/84,width=118*pow(sin(p*PI),.46)*range(.68,1),k=range(18,67)
   c.fillStyle='hsl('+range(77,105)+', '+range(39,70)+'%, '+range(28,56)+'%)'
   c.beginPath();c.moveTo(x,128);c.quadraticCurveTo(x+8,128+s*width*.7,x+k,128+s*width)
   c.quadraticCurveTo(x+26,128+s*width*.6,x+11,128);c.fill()
  }
  const tx=new T.CanvasTexture(sheet);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4
  return tx
 }
 materials.palm=new T.MeshLambertMaterial({map:palmMask(),alphaTest:.38,side:T.DoubleSide})
 function blade(curve,fern=false,segments=8){
  const points=[],uv=[],tri=[]
  for(let j=0;j<=segments;j++)for(let a=0;a<3;a++){
   const t=j/segments,v=a-1
   points.push(t,curve*t-.6*t*t-.085*Math.abs(v)*sin(PI*t),.202*v)
   if(fern)uv.push(.125+v*.118,t)
   else uv.push(t,a/2)
   const n=3*j+a
   if(a&&j)tri.push(n-4,n-1,n,n-4,n,n-3)
  }
  return surface(points,uv,tri)
 }
 const fronds=[.36,.65,1.11].map(a=>blade(a))
 const smallFronds=[.36,.65,1.11].map(a=>blade(a,false,3))
 const fern=blade(.82,true,4)
 const palmColors=[0xe7f6b4,0xeef9ce,0xffee96,0xb5db9e,0xeffad8]
 function palm(x,z,H,near=true){
  const dx=range(-1.1,1.1),dz=range(-.8,1.1)
  const p=t=>vec(x+dx*sin(1.6*t),H*t-.15,z+dz*sin(1.6*t))
  const n=near?8:3
  for(let j=0;j<n;j++)beam('bark',0xe0cbab,p(j/n),p((j+1)/n),H*.027*(1-.32*j/n))
  const top=p(1)
  for(let j=0;j<(near?24:10);j++){
   const k=j%3,length=range(3,4.9)*(1-.09*k)*clamp(H/7,.65,1.15)
   place(near?fronds[k]:smallFronds[k],'palm',pick(palmColors),top.x,top.y,top.z,length,length,length,range(-.34,.31),j*2.4+x,range(-.37,.11))
  }
  if(!near)return
  collisions.push([x,z,.4,.4,H])
  for(let j=0;j<8;j++)place(boulder,'plain',pick([0x697924,0x977233,0x71813a]),top.x+sin(j)*.26,top.y-.25,top.z+cos(j)*.28,.15,.187,.15)
 }
 for(const s of [-1,1]){
  for(const j of [-9,0,9])palm(s*range(7.9,8.6),j+range(-.85,.85),range(7,11))
  for(const j of [-14,14,23,-23])palm(s*range(3.3,5.6),j+range(-1,1),range(6.2,9.6))
  for(let j=0;j<12;j++)palm(s*range(17.5,28),range(-26,26),range(6,14))
 }
 for(let j=0;j<52;j++){
  const a=range(0,TAU),r=range(32,96)
  palm(r*sin(a),r*cos(a),range(7,16),false)
 }
 // Curled, pointed broad leaves, flower spikes and ferns.
 const leaf=(()=>{
  const v=[],uv=[],tri=[],rgb=[]
  for(let i=0;i<=6;i++)for(let k=-1;k<=1;k++){
   const t=i/6,s=sin(PI*t)
   v.push(.85*t,.95*t-.46*t*t-.04*k*k*s,k*s*.16)
   uv.push(.5+.385*k*s,.04+t*.93)
   const l=(.3+.7*t)*(k===0?1:k>0?.68:.79)
   rgb.push(l,l,l)
   const n=3*i+1+k
   if(i&&k>-1)tri.push(n-4,n-1,n,n-4,n,n-3)
  }
  materials.leaf.vertexColors=true
  return surface(v,uv,tri,rgb)
 })()
 function shrub(x,z,size,flower){
  const c=pick([0xffffab,0xbaffd4,0xccffa9,0xffff98,0xb8efad])
  for(let i=0;i<10;i++){
   const d=size*range(.53,1.5)
   place(leaf,'leaf',c,x,.01,z,d,d,d,range(-.3,.3),i*2.4,range(-.35,.8))
  }
  if(flower){
   for(let j=0;j<3;j++){
    const t=range(.56,1.05)*size,u=x+range(-.35,.35),v=z+range(-.3,.3)
    beam('plain',0x458430,vec(x,0,z),vec(u,t,v),.012)
    for(let k=0;k<5;k++)place(boulder,'plain',k===4?0xffcb46:0xff4527,u+.055*sin(k*2.5),t+k*.052,v+.055*cos(k*2.5),.05,.094,.05,0,k,.63)
   }
  }
 }
 for(let i=0;i<154;i++){
  const x=pick([-1,1])*range(2.2,19),z=range(-25,25)
  if(Math.abs(z)<11&&Math.abs(x)<8.9||Math.abs(Math.abs(z)-12)<1.4)continue
  shrub(x,z,range(.45,1.54),i%4===0)
 }
 for(const side of [-1,1]){
  for(let i=0;i<80;i++){
   const x=side*range(7.8,9.2),z=range(-10.5,10.5),r=range(.19,.83)
   place(boulder,'rock',pick([0xa9a08a,0x706a54,0x565947]),x,r*.1,z,r,r*.72,r*.9,0,i)
   if(i%3===0)shrub(x,z,r*1.6,i%2===0)
  }
  for(const base of [-12,-6,0,6,12]){
   for(let i=0;i<9;i++){
    const x=side*(1.65+range(.3,.98)),z=base+range(-.7,.7)
    place(boulder,'rock',0x8f8974,x,-.03,z,.5,.34,.43,0,i)
    if(i%2===1)shrub(x,z,.59,i===1)
    for(let j=0;j<4;j++)place(fern,'fern',0xfbf8cb,x,.24,z,.6,.75,.68,0,j*1.61,.1)
   }
  }
 }
 // Uneven foothills and multiple layers of tropical canopy.
 const hills=new T.PlaneGeometry(460,460,88,88)
 hills.rotateX(-PI/2)
 const pts=hills.attributes.position,uvs=hills.attributes.uv
 for(let i=0;i<pts.count;i++){
  const x=pts.getX(i),z=pts.getZ(i),r=Math.hypot(x,z)
  const t=clamp((r-40)/115,0,1)
  const elevation=27+14*sin(x*.046+cos(z*.085))+12*cos(z*.09)+5*sin(x*.21+z*.13)+range(-3,3)
  pts.setY(i,-1.4+t*elevation)
  uvs.setXY(i,x/12,z/12)
 }
 hills.computeVertexNormals()
 place(hills,'lawn',0x669253,0,0,0)
 const tuft=new T.IcosahedronGeometry(1,1)
 // Displace the crown consistently across shared vertex positions.
 const crown=tuft.attributes.position
 for(let i=0;i<crown.count;i++){
  const a=crown.getX(i),b=crown.getY(i),c=crown.getZ(i)
  const r=1+.19*sin(20*a+4*b)*cos(10*c-3*a)
  crown.setXYZ(i,a*r,b*r,c*r)
 }
 tuft.computeVertexNormals()
 for(let j=0;j<170;j++){
  const a=j*2.4,r=range(32,64),x=r*cos(a),z=r*sin(a)
  const h=range(3,10)
  place(cylinder,'bark',stone,x,h*.45,z,.23,h,.23)
  for(let k=0;k<3;k++){
   const scale=range(1.5,4.3)
   place(tuft,'lawn',pick([0x578138,0x386933,0x678034,0x769043]),x+range(-2,2),h+range(-1.5,1.5),z+range(-2,2),scale,scale*.86,scale,0,a)
  }
 }
 for(let i=0;i<80;i++){
  const x=pick([-1,1])*range(2.25,8.4),z=pick([-1,1])*range(14.5,21)
  if(Math.abs(x)>3.6)shrub(x,z,range(.8,1.7),i%4===0)
 }
 for(let j=0;j<45;j++){
  const a=j*2.4,r=range(25,36)
  place(tuft,'lawn',pick([0x66854a,0x437132,0x689136]),r*cos(a),.35,r*sin(a),2.8,1.7,2.3,0,a)
 }
 for(const {geometry,m,distant,instances} of groups.values()){
  const mesh=new T.InstancedMesh(geometry,materials[m],instances.length)
  instances.forEach(([mt,t],i)=>{mesh.setMatrixAt(i,mt);mesh.setColorAt(i,color.set(t))})
  mesh.castShadow=!distant&&geometry!==lawn&&geometry!==hills&&m!=='glow'
  mesh.receiveShadow=!distant&&geometry!==hills
  if(geometry===lawn)world.userData.floor=mesh
  world.add(mesh)
 }
 const reflected=new T.PerspectiveCamera(),mirror=new T.WebGLRenderTarget(512,512)
 const movingMirror=new T.WebGLRenderTarget(224,224)
 const reflectionMap={value:mirror.texture}
 let skipMirror=false
 const matrix=new T.Matrix4(),waterMat=new T.MeshPhongMaterial({color:0xffffff,shininess:60,specular:0x7dcdaa})
 waterMat.onBeforeCompile=s=>{
  s.uniforms.refl=reflectionMap;s.uniforms.mirrorVP={value:matrix}
  s.vertexShader='uniform mat4 mirrorVP; varying vec4 reflection; varying vec2 waterXZ;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   vec4 place=modelMatrix*vec4(transformed,1.);
   waterXZ=place.xz;reflection=mirrorVP*place;`)
  s.fragmentShader='uniform sampler2D refl; varying vec4 reflection; varying vec2 waterXZ;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   vec2 pt=waterXZ, coord=.5+.5*reflection.xy/reflection.w;
   float wave=sin(pt.x*12.+sin(pt.y*18.))+sin(pt.y*33.+sin(pt.x*7.))*.45+sin(pt.x*64.+pt.y*39.)*.18;
   vec3 skyLight=texture2D(refl,coord+vec2(.001,.0035)*wave).rgb;
   float fresnel=pow(1.-abs(normalize(vViewPosition).y),2.);
   vec3 blue=mix(vec3(.015,.30,.29),vec3(.006,.09,.105),.5+.48*cos(pt.x*.67+pt.y*.3));
   diffuseColor.rgb=mix(blue*(1.+.038*wave),skyLight,.27+.56*fresnel);
  `)
 }
 const water=new T.Mesh(new T.PlaneGeometry(17.7,21.95),waterMat)
 water.rotation.x=-PI/2;water.position.y=.001;water.receiveShadow=true;world.add(water)
 world.userData.shadow=true
 function render(x,h,z,yaw,pitch,quick){
  eye.aspect=innerWidth/innerHeight;eye.fov=eye.aspect<.93?83:60;eye.updateProjectionMatrix()
  eye.position.set(x,h,z);eye.rotation.set(pitch,yaw,0,'YXZ')
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=world.userData.shadow
  world.userData.shadow=false
  // Reproject the last reflection between updates while moving. Restore
  // the full texture when the camera comes to rest.
  skipMirror=quick&&!skipMirror&&!renderer.shadowMap.needsUpdate
  if(!skipMirror)reflect(x,h,z,quick?movingMirror:mirror)
  renderer.render(world,eye)
 }
 function reflect(x,h,z,targetBuffer){
  const target=eye.getWorldDirection(vec())
  target.y*=-1
  reflected.position.set(x,-h,z);reflected.up.set(0,-1,0)
  reflected.lookAt(target.add(reflected.position));reflected.updateMatrixWorld()
  reflected.projectionMatrix.copy(eye.projectionMatrix)
  matrix.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse)
  reflectionMap.value=targetBuffer.texture
  renderer.setRenderTarget(targetBuffer)
  water.visible=world.userData.floor.visible=false
  renderer.render(world,reflected)
  renderer.setRenderTarget(null)
  water.visible=world.userData.floor.visible=true
 }
 return {render,collisions}
}
