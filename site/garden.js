// A fictional walkable garden inspired by the coast of Bali. All units are metres.
function buildGarden(){
 const T=THREE,world=new T.Scene(),eye=new T.PerspectiveCamera(65,1,.055,850)
 const {sin,cos,PI,pow}=Math,TAU=PI*2
 let seed=560873
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 const range=(a,b)=>a+(b-a)*random(),pick=a=>a[Math.floor(random()*a.length)]
 const collisions=[],groups=new Map()
 const rock=new T.IcosahedronGeometry(1,1),cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,10),boulder=new T.IcosahedronGeometry(1,0)
 const dummy=new T.Object3D(),color=new T.Color()
 const vec=(...v)=>new T.Vector3(...v)
 const {materials,make,render,lighting}=gardenLight(T,world,eye)
 // Batch transforms by geometry/material so the amount of detail does not
 // determine the number of WebGL draw calls.
 function place(geometry,m,tint,x,y,z,w=1,h=1,d=1,rx=0,ry=0,rz=0){
  // Keep distant foliage out of the near shadow pass.
  if(tint===gold)m='gold'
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
     const Y=h*(.58*b+.42*b*b+.176*pow(a,6)*(1-b))
     pts.push(X*cos(theta)-Z*sin(theta),Y,Z*cos(theta)+X*sin(theta))
     uv.push((X+nx*.5)/2.4,b*nz*.29)
     if(i&&j){const n=base+j*11+i;tri.push(n-12,n-11,n,n-12,n,n-1)}
    }
   }
   roofs.set(id,surface(pts,uv,tri))
  }
  place(roofs.get(id),type,type==='thatch'?0x5a5347:0xeccbb6,x,y,z)
  box('wood',dark,x,y-.05,z,w*.98,.16,d*.98)
  if(type==='thatch'){
   // Hand-cut horizontal lips cast a narrow shadow between the grass layers.
   for(const s of [-1,1]){
    box('thatch',0x745735,x,y-.03,z+s*d*.496,w,.23,.09)
    box('thatch',0x745735,x+s*w*.496,y-.03,z,.09,.23,d)
   }
  }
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
   ornament(x,z)
   for(let k=0;k<5;k++){
    const a=8.4-k*1.39,b=3.99+1.64*k
    box('wood',dark,x,b+.53,z,a*.45,1.39,a*.45)
    roof(x,b,z,a,a,1.34,'thatch',.35)
    box('wood',dark,x,b-.105,z,a,.15,a)
    box('wood',gold,x,b-.19,z,a-.02,.024,a-.02)
    for(const s of [-1,1]){
     const count=Math.ceil(a/.25)
     for(let j=0;j<count;j++){
      const i=(j+.5)/count-.5
      box('wood',0x432816,x+a*i,b-.212,z+s*a*.44,.092,.132,a*.19)
      box('wood',0x432816,x+s*a*.44,b-.212,z+a*i,a*.19,.132,.092)
     }
     for(const q of [-1,1]){
      for(let j=0;j<4;j++)place(boulder,'wood',j%2===0?gold:shadow,x+s*(a*.5+j*.038),b+.171+j*.102,z+q*(a*.5+j*.038),.142-j*.03,.146,.142-j*.03)
     }
    }
   }
   for(let j=0;j<5;j++)place(boulder,'plain',gold,x,12.0+j*.23,z,.32-.054*j,.23,.32-.054*j)
  }else{
   roof(x,4,z,10.5,8.4,2.36,'roof')
   if(!far)for(let i=0;i<17;i++)box('wood',dark,x+(i-8)*.59,3.85,z,.09,.14,8.24)
  }
  if(!far)for(let k=0;k<6;k++)box('rock',stone,x,.075*(k+1),z+d/2+.68+(5-k)*.28,2.44,.15*(k+1),.32)
 }
 // Layered stone mouldings and a split gateway at the foot of the steps.
 const ash=0x53534a,basalt=0x45433d,sand=0x937d65
 function gate(x,z,side){
  const add=(y,w,h,d,t,off=0)=>box('rock',t,x+side*off,y,z,w,h,d)
  for(const [y,w,h,d,t] of [[.15,1.59,.3,1.21,ash],[.34,1.48,.09,1.13,sand],[.52,1.32,.29,1.04,basalt],[.7,1.49,.12,1.17,sand],[.81,1.34,.1,1.1,basalt],[1.33,1.09,.98,.89,ash],[1.79,1.31,.09,1.05,sand],[1.9,1.53,.16,1.2,basalt]])add(y,w,h,d,t)
  for(let i=0;i<5;i++){
   const w=1.25-i*.19,h=1.98+i*.41,off=(w-1.22)*.5
   add(h+.16,w,.32,w*.67,ash,off)
   add(h+.31,w+.13,.095,w*.7+.07,basalt,off)
   add(h+.39,w+.20,.079,w*.7+.16,sand,off)
   for(const t of [-1,1]){
    place(boulder,'rock',ash,x+side*(off+w*.52),h+.47,z+t*w*.27,.142,.33,.14,0,0,-side*.45)
    box('rock',basalt,x+side*off,h+.18,z+t*w*.35,.13,.15,.09,.75)
   }
  }
  for(const t of [-1,1])for(let j=-2;j<=2;j++){
   place(cube,'rock',sand,x+j*.18,1.27,z+t*.455,.145,.145,.12,0,0,.785)
   box('rock',basalt,x+j*.18,1.27,z+t*.52,.068,.068,.04)
  }
  add(4.09,.36,.13,.36,basalt,-.38)
  place(boulder,'rock',ash,x-side*.38,4.34,z,.21,.37,.21)
  collisions.push([x,z,.81,.66,4.55])
 }
 function ornament(x,z){
  // Raised panels, gilded door surround, and radial flower carvings.
  const red=0x952c13
  for(const s of [-1,1]){
   for(const [off,w,t] of [[.89,.18,red],[.73,.084,gold],[1.03,.06,gold]]){
    box('wood',t,x+s*off,2.07,z+1.726,w,2.28,.15)
    box('wood',t,x+s*off,2.07,z-1.526,w,2.28,.12)
   }
   for(let j=0;j<9;j++)place(boulder,'gold',gold,x+s*.896,1.11+j*.229,z+1.824,.096,.106,.05,0,0,j)
   for(let j=0;j<3;j++){
    const u=x+s*.36,y=1.37+j*.59
    box('wood',red,u,y,z+1.71,.62,.535,.068)
    box('wood',0x4d200e,u,y,z+1.756,.51,.43,.055)
    place(cube,'gold',gold,u,y,z+1.80,.25,.25,.05,0,0,.785)
    for(let k=0;k<8;k++){
     const a=k*PI/4
     place(boulder,'wood',0xd98f36,u+.112*sin(a),y+.112*cos(a),z+1.848,.038,.096,.036,0,0,-a)
    }
    place(boulder,'gold',gold,u,y,z+1.89,.071,.071,.071)
   }
   box('wood',red,x+s*2.5,2.19,z+2.52,.22,2.12,.24)
   for(let i=0;i<5;i++){
    const w=.28+i*.088
    box('wood',i%2===0?gold:dark,x+s*2.5,3.11+.125*i,z+2.52,w,.107,w)
   }
   for(let i=0;i<8;i++){
    const a=i*PI/8
    place(cube,'wood',gold,x+s*(.26+i*.14),3.28+.21*sin(a),z+1.82,.14,.36,.18,0,0,-s*a*.57)
   }
   gate(x+s*2.13,z+5.43,s)
  }
  box('wood',gold,x,3.11,z+1.74,2.61,.13,.21)
  box('wood',red,x,3.29,z+1.73,2.29,.21,.28)
  for(let i=-12;i<=12;i++){
   place(cube,'wood',i%2?gold:red,x+i*.23,3.64,z+2.63,.148,.26,.25,0,0,.63)
   box('wood',dark,x+i*.24,3.833,z+3.27,.109,.15,1.57)
  }
 }
 const cap=new T.CylinderGeometry(.16,1,1,4)
 function lamp(x,z,h=1.28){
  for(const [y,w,b,t] of [[.066,.55,.131,ash],[.161,.49,.07,sand],[.28,.42,.19,basalt],[.398,.45,.055,sand],[.58,.26,.33,basalt],[.77,.34,.07,ash],[.827,.44,.054,sand],[.89,.55,.08,basalt],[.942,.39,.037,ash],[1.309,.44,.076,ash],[1.375,.61,.085,basalt]]){
   box('rock',t,x,y,z,w,b,w)
  }
  box('glow',0xffbd79,x,1.116,z,.316,.35,.316)
  for(const a of [-1,1])for(const b of [-1,1]){
   box('wood',shadow,x+a*.17,1.121,z+b*.17,.043,.36,.043)
   box('wood',shadow,x+a*.06,1.121,z+b*.168,.012,.36,.012)
   box('wood',shadow,x+a*.168,1.121,z+b*.06,.012,.36,.012)
   box('wood',shadow,x,1.11+.075*a,z+b*.17,.35,.012,.013)
   box('wood',shadow,x+b*.17,1.11+.075*a,z,.013,.012,.35)
  }
  place(cap,'rock',ash,x,1.52,z,.45,.235,.45,0,PI/4)
  box('rock',basalt,x,1.657,z,.138,.064,.138)
  place(boulder,'rock',sand,x,1.745,z,.092,.115,.092)
  collisions.push([x,z,.312,.312,h+.55])
 }
 // A reflecting garden pool and the covered walk around it.
 const lawn=new T.PlaneGeometry(360,360)
 const lawnUV=lawn.attributes.uv
 for(let i=0;i<lawnUV.count;i++)lawnUV.setXY(i,lawnUV.getX(i)*68,lawnUV.getY(i)*68)
 place(lawn,'lawn',0x94b46b,0,-.055,0,1,1,1,-PI*.5)
 box('plain',0x83796c,0,-.005,0,2.32,.124,55)
 for(let i=-26;i<=26;i++){
  for(const s of [-1,1]){
   box('stone',pick([0x807267,0x6a6058,0x77695d,0x655f57]),s*.564,.008,1.06*i,1.118,.118,1.035,range(-.009,.009))
   box('rock',0x968875,s*1.19,.006,1.06*i,.108,.102,1.04)
   if(Math.abs(i)<=10)box('rock',stone,s*8.94,.015,1.06*i,.3,.16,1.06)
  }
 }
 for(const s of [-1,1])for(let i=-19;i<=19;i++){
  if(Math.abs(i)>1)box('stone',0x897d70,i*1.07,.005,s*12.2,1.055,.12,2.19)
  if(Math.abs(i)>1&&Math.abs(i)<9)box('rock',stone,i*1.04,.012,s*10.98,1.04,.17,.22)
 }
 pavilion(0,-17.9,true)
 pavilion(-13.89,-3);pavilion(14.12,-5)
 pavilion(13.8,18);pavilion(-13.5,19)
 for(const s of [-1,1])for(const j of [-13,12,6,0,-6,17,22])lamp(s*1.51,j,1.28)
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
   const x=19+i*8.55,p=i/84,width=115*pow(sin(p*PI),.62)*range(.73,1),k=range(52,83)
   c.fillStyle='hsl('+range(77,105)+', '+range(39,70)+'%, '+range(28,56)+'%)'
   c.beginPath();c.moveTo(x,128);c.quadraticCurveTo(x+8,128+s*width*.7,x+k,128+s*width)
   c.quadraticCurveTo(x+19,128+s*width*.7,x+6.9,128);c.fill()
  }
  const tx=new T.CanvasTexture(sheet);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4
  return tx
 }
 const mask=palmMask()
 make('palm',8,mask);make('fern',11,mask)
 function blade(curve,fern=false,segments=8){
  const points=[],uv=[],tri=[]
  for(let j=0;j<=segments;j++)for(let a=0;a<3;a++){
   const t=j/segments,v=a-1
   points.push(t,curve*t-.83*t*t-(.075+.055*t)*Math.abs(v)*sin(PI*t),.149*v+.034*t*t)
   uv.push(t,a/2)
   const n=3*j+a
   if(a&&j)tri.push(n-4,n-1,n,n-4,n,n-3)
  }
  return surface(points,uv,tri)
 }
 const fronds=[.36,.84,1.31].map(a=>blade(a))
 const smallFronds=[.36,.84,1.31].map(a=>blade(a,false,3))
 const fern=blade(1.13,true,4)
 const palmColors=[0xe7f6b4,0xeef9ce,0xffee96,0xb5db9e,0xeffad8]
 function palm(x,z,H,near=true){
  const dx=range(-1.55,1.55),dz=range(-.85,1.55)
  const p=t=>vec(x+dx*sin(1.68*t),H*t-.15,z+dz*sin(1.92*t))
  const n=near?8:3
  for(let j=0;j<n;j++)beam('bark',0x948066,p(j/n),p((j+1)/n),H*.022*(1-.34*j/n))
  const top=p(1)
  for(let j=0;j<(near?24:10);j++){
   const k=j%3,length=range(3.4,5.2)*(1-.10*k)*clamp(H/7,.65,1.15)
   place(near?fronds[k]:smallFronds[k],'palm',pick(palmColors),top.x,top.y,top.z,length,length,length,range(-.56,.55),j*2.4+x,range(-.39,.14))
  }
  if(!near)return
  collisions.push([x,z,.4,.4,H])
  for(let j=0;j<8;j++)place(boulder,'plain',pick([0x697924,0x977233,0x71813a]),top.x+sin(j)*.26,top.y-.25,top.z+cos(j)*.28,.15,.187,.15)
 }
 for(const s of [-1,1]){
  for(const j of [-9,0,9])palm(s*range(7.9,8.6),j+range(-.85,.85),range(8.4,12.1))
  for(const j of [-14,14,23,-23])palm(s*range(6.7,8.25),j+range(-1,1),range(6.2,9.6))
  for(let j=0;j<12;j++)palm(s*range(17.5,28),range(-26,26),range(6,14))
 }
 palm(-5.5,-3,10.1);palm(5.9,-5.2,10.75)
 for(let j=0;j<52;j++){
  const a=range(0,TAU),r=range(30,73)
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

  return surface(v,uv,tri,rgb)
 })()
 function shrub(x,z,size,flower){
  const c=pick([0x668826,0x417331,0x387435,0x78942f,0x285e31])
  for(let i=0;i<10;i++){
   const d=size*range(.53,1.5)
   place(leaf,'leaf',c,x,.01,z,d,d,d,range(-.3,.3),i*2.4,range(-.35,.8))
  }
  if(flower){
   for(let j=0;j<3;j++){
    const t=range(.56,1.05)*size,u=x+range(-.35,.35),v=z+range(-.3,.3)
    beam('plain',0x458430,vec(x,0,z),vec(u,t,v),.012)
    for(let k=0;k<8;k++){
     const r=(1.-k*.07)*.165
     place(leaf,'plain',k>5?0xffb526:0xe23813,u,t+k*.036,v,r,r*.72,r*.92,.08,k*2.47,.13+k*.082)
    }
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
   place(rock,'rock',pick([0xa9a08a,0x706a54,0x565947]),x,r*.1,z,r,r*.72,r*.9,0,i)
   if(i%3===0)shrub(x,z,r*1.6,i%2===0)
  }
  for(const base of [-12,-6,0,6,12]){
   for(let i=0;i<9;i++){
    const x=side*(1.65+range(.3,.98)),z=base+range(-.7,.7)
    place(rock,'rock',0x767261,x,-.03,z,.5,.34,.43,0,i)
    if(i%2===1)shrub(x,z,.59,i===1)
    for(let j=0;j<4;j++)place(fern,'fern',0xfbf8cb,x,.24,z,.6,.75,.68,0,j*1.61,.1)
   }
  }
 }
 // Droplets of colour at human scale. Each petal bends from the centre.
 const petal=(()=>{
  const v=[],uv=[],tri=[]
  for(let i=0;i<=4;i++)for(let j=-1;j<=1;j++){
   const t=i/4,b=Math.sin(PI*t)**.66
   v.push(.93*t,.35*t*t+.096*j*j*b,.31*j*b)
   uv.push((j+1)/2,t)
   if(i&&j>-1){const n=i*3+1+j;tri.push(n-4,n-1,n,n-4,n,n-3)}
  }
  return surface(v,uv,tri)
 })()
 const pad=(()=>{
  const v=[0,0,0],uv=[.5,.5],tri=[]
  for(let j=0;j<=21;j++){
   const a=j*6.04/21,c=cos(a),s=sin(a)
   v.push(c,.035+.023*sin(a*5.),s);uv.push(c*.5+.5,s*.5+.5)
   if(j)tri.push(0,j+1,j)
  }
  return surface(v,uv,tri)
 })()
 function bloom(x,y,z,scale,colors,lotus=false){
  for(let j=0;j<(lotus?15:7);j++){
   const a=j*2.4,r=scale*range(.91,1.12)
   place(petal,'plain',colors[j%colors.length],x,y,z,r,r,r,.22,a,
    lotus?.12+j*.063:range(-.42,.16))
  }
  place(boulder,'plain',0xffbc35,x,y+.08*scale,z,.21*scale,.17*scale,.21*scale)
 }
 // Scatter floating lily pads well clear of the walkway.
 const oldSeed=seed
 for(let j=0;j<38;j++){
  const x=pick([-1,1])*range(1.91,7.22),z=range(-10.4,10.4)
  for(let k=0;k<9;k++){
   const r=range(.075,.236)
   place(pad,'leaf',pick([0x65711e,0x40632d,0x667f27]),x+sin(k*2.4)*k*.103,.011+k*.002,z+cos(k*2.4)*k*.104,r,r,r,0,k)
  }
  bloom(x,.049,z,range(.102,.177),[0xffc9ba,0xff8d82,0xffeadc],true)
 }
 for(let j=0;j<78;j++){
  const x=range(-1.06,1.06),z=range(-12.,12.),r=range(.022,.053)
  if(j%7===0)bloom(x,.075,z,r,[0xffedb2,0xfff9d5])
  else place(petal,'plain',pick([0xf3a325,0xffdf7b,0xfffaf3,0xd75625]),x,.068,z,r,r*.21,r,0,j)
 }
 for(const s of [-1,1])for(const z of [-8.3,3.4,6.3]){
  const x=s*1.66
  place(rock,'rock',0x615c4c,x,-.06,z,.47,.27,.59)
  for(let j=0;j<15;j++){
   const size=range(.35,.98)
   place(leaf,'leaf',pick([0x488238,0x366226,0x658629]),x,.045,z,size,size,size,range(-.21,.31),j*2.4,range(.02,.72))
  }
  for(let k=0;k<6;k++){
   const y=range(.33,.81),u=x+.26*sin(k),v=z+.3*cos(k)
   beam('plain',0x425916,vec(x,0,z),vec(u,y,v),.006)
   bloom(u,y,v,range(.068,.122),k%3?[0xff7521,0xffb931]:[0xffede2,0xffffe2])
  }
 }
 seed=oldSeed
 // Uneven foothills and multiple layers of tropical canopy.
 const hills=new T.PlaneGeometry(460,460,88,88)
 hills.rotateX(-PI/2)
 const pts=hills.attributes.position,uvs=hills.attributes.uv
 for(let i=0;i<pts.count;i++){
  const x=pts.getX(i),z=pts.getZ(i),r=Math.hypot(x,z)
  const t=clamp((r-45)/130,0,1)
  const elevation=17+9*sin(x*.046+cos(z*.085))+7*cos(z*.09)+3*sin(x*.21+z*.13)+range(-1.5,1.5)
  pts.setY(i,-1.4+t*elevation)
  uvs.setXY(i,x/12,z/12)
 }
 hills.computeVertexNormals()
 place(hills,'lawn',0x4b7756,0,0,0)
 // A branch is drawn once from a recursive skeleton. Crossed crowns grow on
 // multiple real trunks. The small holes between leaflets let shafts of light through.
 function branchMask(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=768
  const p=canvas.getContext('2d')
  const color=()=> 'hsl('+range(69,105)+','+range(24,58)+'%,'+range(25,58)+'%)'
  function branch(x,y,a,l,k){
   const X=x+cos(a)*l,Y=y+sin(a)*l
   p.strokeStyle=k>2?'#685e40':'#758044';p.lineWidth=.6+pow(k,1.48)
   p.beginPath();p.moveTo(x,y);p.quadraticCurveTo(x+(X-x)*.51+5,y+(Y-y)*.38,X,Y);p.stroke()
   if(k>0){
    for(const t of [-1,0,1]){
     const step=t===0?1:range(.49,.94)
     branch(x+step*(X-x),y+step*(Y-y),a+range(-.25,.25)+t*range(.36,.96),l*range(.56,.73),k-1)
    }
    return
   }
   for(let j=0;j<19;j++){
    const b=range(0,TAU),d=range(0,46),u=X+cos(b)*d,v=Y+sin(b)*d*.67
    p.fillStyle=color();p.beginPath()
    p.ellipse(u,v,range(4,10),range(9,21),b+range(-1,1),0,TAU);p.fill()
   }
  }
  branch(384,784,-1.58,211,5)
  for(const t of [-1,1])branch(384,765,-1.57+t*.86,116,4)
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
  return tex
 }
 make('canopy',11,branchMask())
 const crown=new T.PlaneGeometry(1,1)
 for(let j=0;j<100;j++){
  const a=j*2.4,r=range(30,56),x=r*cos(a),z=r*sin(a)
  const h=range(7,17),w=range(7,13)
  place(cylinder,'bark',0x544738,x,h*.23,z,.19,h*.5,.19)
  for(let k=0;k<4;k++){
   const s=a+k*1.56
   place(crown,'canopy',pick([0x8fb181,0x799257,0x668a52,0x577657]),x+sin(s),h*.55+range(-1,1),z+cos(s),w,h,1,-range(.06,.85),s)
  }
 }
 for(let j=0;j<70;j++){
  const a=j*2.4,r=range(21,32)
  for(let s=0;s<2;s++)place(crown,'canopy',0x679553,r*cos(a),1.21,r*sin(a),6.2,range(3,7),1,-.12,a+1.53*s)
 }
 for(let i=0;i<100;i++){
  const x=pick([-1,1])*range(2.25,8.4),z=pick([-1,1])*range(14.5,21)
  if(Math.abs(x)>3.6)shrub(x,z,range(.8,1.7),i%4===0)
 }
 for(const {geometry,m,distant,instances} of groups.values()){
  const mesh=new T.InstancedMesh(geometry,materials[m],instances.length)
  instances.forEach(([mt,t],i)=>{mesh.setMatrixAt(i,mt);mesh.setColorAt(i,color.set(t))})
  mesh.castShadow=!distant&&geometry!==lawn&&geometry!==hills&&m!=='glow'
  mesh.renderOrder=distant?5:m==='canopy'||m==='palm'?3:m==='leaf'||m==='fern'?2:0
  if(geometry===lawn)world.userData.floor=mesh
  world.add(mesh)
 }
 return {render,collisions,lighting}
}
