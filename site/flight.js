// Distances in AU, axes in J2000 ecliptic coordinates. One perspective
// camera drives the HYG points, ray-sphere intersections, and label positions.
const V=THREE.Vector3, Q=THREE.Quaternion
const pointCamera=new THREE.PerspectiveCamera(55,1,1e-10,1e12)
const scene=new THREE.Scene()
const renderer=new THREE.WebGLRenderer({canvas:$('#sky'),alpha:false,antialias:false,powerPreference:'high-performance'})
renderer.setClearColor(0x01030a)
const pos=pointCamera.position,rot=pointCamera.quaternion
const vec=(x=0,y=0,z=0)=>new V(x,y,z)
const center=b=>vec(b.X,-b.Y,b.Z)
const origin=vec()
const focusRadius=b=>b.radius/AU
const material=new THREE.ShaderMaterial({
 uniforms:{pixel:{value:1},exposure:{value:1}},
 vertexShader:`
 attribute vec2 photometry;
 uniform float pixel;
 varying vec3 tint;
 varying float luminosity;
 void main(){
  vec4 here=modelViewMatrix*vec4(position,1.);
  float pc=max(.0001,length(here.xyz)/206264.806);
  float m=photometry.x+5.*log(pc)/log(10.)-5.;
  float bv=photometry.y;
  tint=mix(vec3(.50,.70,1.),vec3(1.,.97,.89),smoothstep(-.34,.58,bv));
  tint=mix(tint,vec3(1.,.48,.22),smoothstep(.6,1.8,bv));
  luminosity=clamp(exp2((5.4-m)*.72),.0,32.);
  gl_Position=projectionMatrix*here;
  gl_PointSize=pixel*clamp(1.65+sqrt(luminosity)*2.65,1.,18.);
 }`,
 fragmentShader:`
 varying vec3 tint;
 varying float luminosity;
 uniform float exposure;
 void main(){
  vec2 uv=gl_PointCoord*2.-1.;
  float d=dot(uv,uv);
  float brightness=exp(-d*15.)*min(2.,luminosity)+exp(-d*4.)*.065*luminosity;
  gl_FragColor=vec4(tint*exposure*brightness,1.);
 }`,
 blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false
})
async function pointsFile(name){
 const res=await fetch(name+'.bin')
 if(!res.ok)throw Error(name)
 const data=new DataView(await res.arrayBuffer()),N=data.byteLength/14
 const coords=new Float32Array(3*N),phot=new Float32Array(2*N)
 for(let i=0;i<N;i++){
  for(let j=0;j<3;j++)coords[3*i+j]=data.getFloat32(i*14+4*j,true)*PC*(j===1?-1:1)
  phot[2*i]=data.getUint8(i*14+12)/8-11
  phot[2*i+1]=data.getUint8(i*14+13)/80-.5
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(coords,3))
 geo.setAttribute('photometry',new THREE.BufferAttribute(phot,2))
 const group=new THREE.Points(geo,material)
 group.frustumCulled=false;scene.add(group);draw()
}
let motion=0,focus=bodies[0],speed=0,settle=0,moving=false,quality=1.22
let W=0,H=0,lastRender=0,markers=[],tip='',tilted=false
let dir=vec(),up=vec(),right=vec()
const minHeight=b=>b.i===0?22.4:Math.max(50,b.radius*.1)
function eyeBasis(){
 dir.set(0,0,-1).applyQuaternion(rot)
 up.set(0,1,0).applyQuaternion(rot)
 right.set(1,0,0).applyQuaternion(rot)
}
function rayAt(u,v){
 return dir.clone().addScaledVector(right,(u-cx)/f).addScaledVector(up,(cy-v)/f).normalize()
}
function updateFrame(){
 const eps=23.43929111*rad
 const spin=Astronomy.SiderealTime(epoch)*15*rad
 for(const b of objects){
  b.axis=b.i===0?vec(0,Math.sin(eps),Math.cos(eps)):vec(0,0,1)
  b.zero=b.i===0?vec(Math.cos(spin),Math.sin(spin)*Math.cos(eps),-Math.sin(spin)*Math.sin(eps)):vec(1,0,0)
  b.east=b.axis.clone().cross(b.zero)
 }
}
function radial(b,lng,lat){
 const phi=lat*rad,t=lng*rad
 return b.zero.clone().multiplyScalar(Math.cos(t)*Math.cos(phi)).addScaledVector(b.east,Math.sin(t)*Math.cos(phi)).addScaledVector(b.axis,Math.sin(phi))
}
function facing(b,view){
 const north=b.axis.clone().addScaledVector(view,-view.dot(b.axis))
 if(north.lengthSq()<1e-9)north.copy(b.zero)
 return north.normalize()
}
function look(direction,north){
 pointCamera.up.copy(north)
 pointCamera.lookAt(pos.clone().add(direction))
 eyeBasis()
}
function setLocation(b,lng,lat,height){
 focus=b;w=b.i
 const out=radial(b,lng,lat)
 pos.copy(center(b)).addScaledVector(out,(height+b.radius)/AU)
 look(out.clone().negate(),facing(b,out))
}
function coords(b,out){
 return [Math.atan2(out.dot(b.east),out.dot(b.zero))/rad,Math.asin(clamp(out.dot(b.axis),-1,1))/rad]
}
function onSphere(b,r){
 const v=center(b).sub(pos),a=v.dot(r),d=focusRadius(b)
 const miss=v.addScaledVector(r,-a).lengthSq()
 if(a<=0||miss>d*d)return null
 return a-Math.sqrt(d*d-miss)
}
function cameraHeight(b){return pos.distanceTo(center(b))*AU-b.radius}
function metrics(){
 const h=cameraHeight(focus)
 w=focus.i;z=1.8*focus.radius/Math.max(.01,h)
 const hit=onSphere(focus,dir)
 const surface=pos.clone().sub(center(focus))
 if(hit)surface.addScaledVector(dir,hit)
 ;[x,y]=coords(focus,surface.normalize())
 angle=tilted?1:0
}
function draw(){
 if(!pending){pending=true;requestAnimationFrame(paint)}
}
function resize(){
 W=innerWidth;H=innerHeight
 const dpr=Math.min(devicePixelRatio,1.9,Math.sqrt(2300000/(W*H)))
 ratio=moving?Math.min(Math.round(quality*4)/4,dpr):dpr
 const width=Math.round(W*ratio),height=Math.round(H*ratio)
 if(c.width!==width||c.height!==height){
  c.width=width;c.height=height;g.viewport(0,0,width,height)
  renderer.setSize(width,height,false)
 }
 if(overlay.width!==Math.round(W*dpr)||overlay.height!==Math.round(H*dpr)){
  overlay.width=Math.round(W*dpr);overlay.height=Math.round(H*dpr)
 }
 ctx.setTransform(dpr,0,0,dpr,0,0)
 cx=W/2;cy=H/2
 f=Math.min(W*.99,H*.83)
 pointCamera.aspect=W/H;pointCamera.fov=2*Math.atan(H/(2*f))/rad
 pointCamera.updateProjectionMatrix()
}
function screen(v){
 const d=v.clone().sub(pos)
 const depth=d.dot(dir)
 if(depth<=0)return null
 return {u:cx+f*d.dot(right)/depth,v:cy-f*d.dot(up)/depth,depth}
}
function requestMap(b){
 if(!b.i||b.map||b.requested)return
 b.requested=true
 const image=new Image()
 image.onload=()=>{
  b.map=g.createTexture()
  g.activeTexture(g.TEXTURE6);g.bindTexture(g.TEXTURE_2D,b.map)
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,image)
  g.generateMipmap(g.TEXTURE_2D)
  draw()
 }
 image.onerror=()=>{b.requested=false}
 image.src='worlds/'+b.file+'.webp'
}
function planet(b){
 const delta=pos.clone().sub(center(b)),distance=delta.length(),r=focusRadius(b)
 const size=f*r/Math.sqrt(Math.max(1e-30,distance*distance-r*r))
 const point=screen(center(b))
 const near=distance<r*3.5
 if(!near&&(!point||point.u< -3*size||point.u>W+3*size||point.v< -3*size||point.v>H+3*size))return
 if(point)b.point={...point,size}
 if(size<.45&&!near){
  if(b.i===10&&point){
   const mag=clamp(10.5-1.4*Math.log10(distance),.6,7)
   ctx.save();ctx.shadowColor='#ffd396';ctx.shadowBlur=mag*3
   ctx.fillStyle='#fff1cd';ctx.beginPath();ctx.arc(point.u,point.v,mag,0,Math.PI*2);ctx.fill();ctx.restore()
  }
  return
 }
 requestMap(b)
 if(b.i&&!b.map)return
 if(b.i){g.activeTexture(g.TEXTURE6);g.bindTexture(g.TEXTURE_2D,b.map)}
 const out=delta.normalize(),north=facing(b,out),east=north.clone().cross(out)
 const [lon,lat]=coords(b,out)
 const basis=[]
 for(const v of [right,up,dir.clone().negate()])basis.push(east.dot(v),north.dot(v),out.dot(v))
 g.uniformMatrix3fv(loc('inverseView'),false,basis)
 g.uniform4f(loc('cam'),lon*rad,lat*rad,distance/r-1,0)
 g.uniform1f(loc('world'),b.i)
 if(!near&&point){
  const bound=size*2.6+4
  g.enable(g.SCISSOR_TEST)
  g.scissor(Math.floor((point.u-bound)*ratio),Math.floor((H-point.v-bound)*ratio),Math.ceil(2*bound*ratio),Math.ceil(2*bound*ratio))
 }
 g.drawArrays(g.TRIANGLES,0,3)
 g.disable(g.SCISSOR_TEST)
 if(b.i===6&&point&&size>3&&size<Math.max(W,H))rings(point.u,point.v,size,true)
}
let relief=[0,0,0,0],terrainJob=null
const heights=new Map()
function terrain(){
 if(w||z<44||tilted||Math.abs(y)>84){relief=[0,0,0,0];terrainJob=null;return}
 const latitude=y*rad
 const level=clamp(Math.floor(Math.log2(3.2*z*Math.cos(latitude))),6,11)
 const count=2**level
 const U=(x/360+.5)*count,V=(.5-Math.asinh(Math.tan(latitude))/(2*Math.PI))*count
 const a=clamp(Math.round(U)-2,0,count-4),b=clamp(Math.round(V)-2,0,count-4)
 const id=[level,a,b].join()
 if(terrainJob?.id===id)return
 const job=terrainJob={id,queue:[]}
 relief=[0,0,0,0]
 g.activeTexture(g.TEXTURE3)
 g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1024,1024,0,g.RGBA,g.UNSIGNED_BYTE,null)
 const extent=Math.max(W,H)/f*1.8/z*count/(4*Math.PI*Math.cos(latitude))
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  const d=Math.hypot(a+i+.5-U,b+j+.5-V)
  if(d<extent+.9)job.queue.push({i,j,d,key:level+'/'+(a+i)+'/'+(b+j)})
 }
 job.queue.sort((p,q)=>p.d-q.d)
 async function next(){
  while(terrainJob===job&&job.queue.length){
   const {key,i,j}=job.queue.shift()
   try{
    let image=heights.get(key)
    if(!image){
     const response=await fetch('https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'+key+'.png')
     if(!response.ok)continue
     image=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'})
     if(terrainJob!==job){image.close();return}
     heights.set(key,image)
     if(heights.size>28){const first=heights.keys().next().value;heights.get(first).close();heights.delete(first)}
    }
    g.activeTexture(g.TEXTURE3)
    g.texSubImage2D(g.TEXTURE_2D,0,i*256,j*256,g.RGBA,g.UNSIGNED_BYTE,image)
    relief=[a,b,count,0];draw()
   }catch{/* Satellite imagery remains usable without DEM tiles. */}
  }
 }
 next();next();next()
}
function loadArea(){
 clearTimeout(timer)
 if(!w&&z>=5&&!chart&&!window.visit?.active){
  const fetchArea=()=>{detail();terrain()}
  if(performance.now()-lastPlan>=140)fetchArea()
  else timer=setTimeout(fetchArea,145)
 }else{
  for(const req of requests.values())req.abort()
  terrain()
 }
}
const lengthLabel=au=>au>=LY*.025?number(au/LY,4)+' th cahaya':au>=.02?number(au,4)+' AU':number(au*AU,5)+' km'
function starPosition(h){return vec(h.X,-h.Y,h.Z)}
function circle(u,v,r,color){
 ctx.fillStyle=color;ctx.beginPath();ctx.arc(u,v,r,0,Math.PI*2);ctx.fill()
}
const sanur=['Sanur · 1 m',115.26215,-8.6921]
function labelObjects(){
 markers=[]
 const boxes=[]
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3
 function label(name,p,size,opacity,onClick,priority=false){
  const {u,v}=p
  if(!opacity||u<8||v<.16*H||u>W-8||v>.84*H)return
  ctx.font=size+'px Arial'
  const half=ctx.measureText(name).width/2+6
  const at=clamp(u,half,W-half),top=v+15
  if(!priority&&boxes.some(q=>Math.abs(q[0]-at)<half+q[2]&&Math.abs(q[1]-top)<size+9))return
  boxes.push([at,top,half])
  ctx.globalAlpha=opacity;ctx.strokeStyle='#010617ee';ctx.fillStyle=priority?'#b4f3ff':'#dee9ff'
  ctx.strokeText(name,at,top);ctx.fillText(name,at,top)
  ctx.globalAlpha=1
  markers.push({u:at,v:top,half,onClick})
 }
 if(stellar()){
  const cameraDistance=pos.length()/LY
  const list=selected?[selected,...systems.slice(0,200)]:systems.slice(0,200)
  for(const h of list){
   if(boxes.length>=9)break
   const point=screen(starPosition(h))
   if(!point||h===selected&&boxes.length)continue
   const weight=h===selected?1:clamp(1-Math.log10(1+h.pc/5)*.78,0,1)*clamp(2-Math.log10(1+cameraDistance/10),0,1)
   if(weight>.12){
    if(h===selected){
     ctx.strokeStyle='#87f4ff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(point.u,point.v,5,0,2*Math.PI);ctx.stroke();ctx.lineWidth=3
    }
    label(h.host,point,9+4*weight,weight,()=>detailPanel(h,h===selected?focusPlanet:undefined),h===selected)
   }
  }
 }
 for(const b of objects){
  if(!b.point||b.point.size>58)continue
  if(b!==focus){
   const axis=center(b).sub(pos)
   const occulted=onSphere(focus,axis.clone().normalize())
   if(occulted!==null&&occulted<axis.length())continue
  }
  const d=pos.distanceTo(center(b))
  const strength=b.i===10?clamp(1-Math.log10(1+d/LY)/2.8,0,1):clamp(1-Math.log10(1+d/Math.max(.002,(b.a||.003)*1.8)),0,1)
  label(b.name,{u:b.point.u,v:b.point.v+b.point.size},9+5*strength,strength,()=>goBody(b),b===focus)
 }
 if(w===0&&z>3){
  for(const [name,lng,lat] of [sanur,...sites]){
   const out=radial(focus,lng,lat),site=center(focus).addScaledVector(out,focusRadius(focus))
   const p=screen(site)
   if(!p||out.dot(pos.clone().sub(site))<0)continue
   const landing=name===sanur[0]
   if(landing)circle(p.u,p.v,3.5,'#95fff0')
   label(name,p,landing?14:12,clamp((z-3)/4,0,1),landing?()=>window.visit.start():()=>destination(lng,lat),landing)
  }
 }
}
function stellar(){return pos.length()>.008*LY||!!selected}
function hud(){
 const distant=stellar(),far=pos.distanceTo(center(focus))>focusRadius(focus)*20
 document.body.classList.toggle('far',far||!!chart)
 document.body.classList.toggle('inStars',distant||!!chart)
 $('#light').hidden=w!==0||far
 $('#land').hidden=!!(w||far||chart||selected)
 $('#turn').hidden=!!chart
 $('#system').hidden=!selected||!axes(selected).length
 $('#system').textContent='Lihat skala orbit　↗'
 $('#sky').style.opacity=chart?'.16':'1'
 if(chart){drawChart(W,H);return}
 labelObjects()
 const distance=selected?pos.distanceTo(starPosition(selected)):distant?pos.length():cameraHeight(focus)/AU
 $('small').textContent=(distant?'RUANG ANTARBINTANG':'TATA SURYA')+' · '+epoch.toISOString().slice(11,16)+' UTC'
 $('h1').textContent=selected?.host||(distant?'Matahari':focus.name)
 $('output').textContent=(selected||distant?'Jarak ':'Ketinggian ')+lengthLabel(Math.max(0,distance))+'  ·  '+(speed<1e-9?'0 km':lengthLabel(speed))+'/s'
 $('#light').textContent=atlasLight?'◉　Peta terang':'☀　Cahaya sesuai waktu'
 if(tip)msg.textContent=tip
 else if(w||z<5)msg.textContent=distant?'Geser untuk melihat · Cubit untuk terbang':far?'Dua jari untuk bergeser · ⟳ untuk membidik':'Cubit untuk terbang · Geser untuk melihat'
 else if(active&&relief[2]&&msg.textContent.includes('WELD'))msg.textContent='Landsat WELD · Relief Mapzen'
}
function paint(now){
 pending=false
 if(window.visit?.active){window.visit.paint(now);return}
 if(moving&&lastRender){
  const frame=now-lastRender
  if(frame>40&&frame<240)quality=Math.max(.78,quality-.12)
  if(frame<23)quality=Math.min(1.6,quality+.035)
 }
 lastRender=moving?now:0
 resize();eyeBasis();metrics()
 ctx.clearRect(0,0,W,H)
 c.style.visibility=chart?'hidden':'visible'
 if(!chart){
  material.uniforms.pixel.value=ratio
  material.uniforms.exposure.value=1.1
  renderer.render(scene,pointCamera)
  g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT)
  g.useProgram(program);g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
  g.uniform4f(loc('view'),cx*ratio,cy*ratio,f*ratio,0)
  g.uniform2f(loc('solar'),sunLon,sunLat)
  g.uniform1i(loc('reference'),atlasLight?1:0)
  g.uniform4f(loc('tiles'),...region);g.uniform4f(loc('previous'),...old);g.uniform4f(loc('dem'),...relief)
  const sorted=[...objects].sort((a,b)=>pos.distanceTo(center(b))-pos.distanceTo(center(a)))
  for(const b of sorted){b.point=null;planet(b)}
 }
 hud()
}
let previousTime=0,lastPos=vec(),inertia=0
function stopMotion(){
 motion++;clearTimeout(settle);cancelAnimationFrame(inertia);speed=0;moving=false;previousTime=0
}
function moved(){
 const t=performance.now()
 if(!previousTime||t-previousTime>7){
  const v=pos.distanceTo(lastPos)*1000/Math.max(8,t-previousTime)
  speed=previousTime ? .28*speed+.72*v : 0
  previousTime=t;lastPos.copy(pos)
 }
 moving=true;clearTimeout(settle)
 settle=setTimeout(()=>{moving=false;speed=0;previousTime=0;metrics();loadArea();draw()},165)
 metrics();loadArea();draw()
}
function safePosition(from){
 // Stop at the first clearance sphere crossed even during a large zoom step.
 const path=pos.clone().sub(from),length=path.length()
 if(length>0)path.normalize()
 for(const b of objects){
  const c=center(b),limit=(b.radius+minHeight(b))/AU,delta=c.clone().sub(from)
  const along=delta.dot(path),offset=delta.addScaledVector(path,-along)
  if(along>0&&offset.lengthSq()<limit*limit){
   const hit=along-Math.sqrt(limit*limit-offset.lengthSq())
   if(hit>=-1e-12&&hit<length&&hit<=from.distanceTo(pos)){
    pos.copy(from).addScaledVector(path,Math.max(0,hit))
    focus=b
   }
  }
  if(pos.distanceTo(c)<limit)pos.sub(c).normalize().multiplyScalar(limit).add(c)
 }
}
function travelDistance(){
 let near=Infinity
 for(const b of objects){
  const h=Math.max(minHeight(b),cameraHeight(b))/AU
  near=Math.min(near,h)
 }
 if(selected)near=Math.min(near,Math.max(1,pos.distanceTo(starPosition(selected))))
 return near
}
function dolly(logFactor,u=cx,v=cy){
 if(window.visit?.active)return
 // Only continue past the orbital floor if the user is targeting Sanur.
 if(logFactor>0&&w===0&&z>510&&!chart&&!tilted&&Math.abs(x-sanur[1])<.011&&Math.abs(y-sanur[2])<.011){
  window.visit.start(true)
  return
 }
 if(chart){zoomChart(Math.exp(logFactor));return}
 const from=pos.clone(),r=rayAt(u,v)
 const distance=travelDistance()
 const boost=clamp(1+.65*Math.log10(1+distance/(focusRadius(focus)*3)),1,4)
 const stretch=Math.exp(-clamp(logFactor*boost,-2.5,2.5))
 pos.addScaledVector(r,distance*(1-stretch))
 safePosition(from)
 if(pos.length()>Math.max(60*LY,selected?2*selected.pc*PC:0)&&pos.length()>from.length())pos.copy(from)
 if(pos.length()>.003*LY&&!catalogue)loadCatalog()
 moved()
}
function pan(dx,dy){
 if(window.visit?.active)return
 if(chart){chart.offset=clamp(chart.offset-dx/chart.px,0,Math.max(0,chart.max-chart.range*.75));draw();return}
 const from=pos.clone()
 const amount=travelDistance()/f
 pos.addScaledVector(right,dx*amount).addScaledVector(up,dy*amount)
 safePosition(from);moved()
}
function turn(dx,dy){
 if(window.visit?.active)return
 if(chart){pan(dx,dy);return}
 // The camera looks along -Z. A rightward turn is negative local yaw.
 pointCamera.rotateY(-dx/f);pointCamera.rotateX(dy/f);eyeBasis();moved()
}
function aim(){
 const goal=selected?starPosition(selected):center(focus)
 const outward=pos.clone().sub(goal).normalize()
 look(outward.clone().negate(),facing(focus,outward));tilted=false
}
function animate(ms,fn,done){
 stopMotion()
 const id=motion,t0=performance.now()
 previousTime=t0;lastPos.copy(pos)
 const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:ms
 function tick(t){
  if(motion!==id)return
  const u=duration?clamp((t-t0)/duration,0,1):1
  fn(u*u*(3-2*u))
  if(motion!==id)return
  eyeBasis();moved()
  if(u<1)requestAnimationFrame(tick)
  else if(done&&motion===id)done()
 }
 requestAnimationFrame(tick)
}
function goBody(b,height=b.radius*1.8,lng,lat,done){
 chart=selected=null;focus=b;tilted=false
 const target=center(b),start=pos.clone(),initial=rot.clone()
 const from=Math.max(minHeight(b),cameraHeight(b)),dist=Math.max(minHeight(b),height)
 const oldOut=start.clone().sub(target).normalize()
 const desired=lng==null?oldOut:radial(b,lng,lat)
 const arc=new Q().setFromUnitVectors(oldOut,desired)
 requestMap(b)
 animate(clamp(700+Math.abs(Math.log(dist/from))*105,750,3200),q=>{
  const ray=oldOut.clone().applyQuaternion(new Q().slerp(arc,q))
  const h=from*(dist/from)**q
  pos.copy(target).addScaledVector(ray,(b.radius+h)/AU)
  look(ray.clone().negate(),facing(b,ray))
  rot.slerp(initial,(1-q)**6)
 },done)
}
function flyTo(h,p=null){
 loadCatalog();chart=null;selected=h;focusPlanet=p;tilted=false
 const initial=rot.clone()
 const base=center(focus),ray=pos.clone().sub(base).normalize()
 const height=Math.max(minHeight(focus),cameraHeight(focus))/AU
 const end=h?starPosition(h).length()*1.1:8*LY
 const direction=h?starPosition(h).normalize():ray.clone()
 let turnTo=new Q().setFromUnitVectors(ray,direction)
 animate(2900,q=>{
  const out=ray.clone().applyQuaternion(new Q().slerp(turnTo,q))
  const d=height*(end/height)**q
  pos.copy(base).addScaledVector(out,focusRadius(focus)+d)
  const target=h?starPosition(h).multiplyScalar(.83):base.clone()
  if(h){
   const side=direction.clone().cross(Math.abs(direction.z)>.95?vec(0,1,0):vec(0,0,1)).normalize()
   pos.addScaledVector(side,d*q).addScaledVector(direction,-d*.5*q)
  }
  look(target.sub(pos).normalize(),facing(focus,out))
  rot.slerp(initial,Math.max(0,1-q*3))
 })
}
function home(){atlasLight=false;goBody(bodies[0],11468,118,-3)}
function destination(lng,lat){atlasLight=true;goBody(bodies[0],55,lng,lat)}
function solarView(){goBody(bodies[10],35*AU,0,88)}
function starHelp(){
 showPanel('<small>THE COSMIC</small><h2>Ruang tiga dimensi</h2><p>Jarak dan radius planet memakai skala fisik. Titik cahaya dan nama membantu navigasi. Kecepatan adalah laju kamera virtual. Cubit untuk bergerak ke titik di antara dua jari dan geser dua jari untuk bergeser menyamping.</p><p>Bintang dari <a href="https://github.com/astronexus/HYG-Database">HYG 4.1 · David Nash</a> (<a href="stars-license.txt">CC BY-SA 4.0</a>). Warna diperkirakan dari indeks B−V, dengan warna netral jika tidak tersedia. Terang memakai magnitudo absolut dan jarak ke kamera dengan kontras artistik. Katalog tidak mencakup semua bintang. Posisi mengacu pada koordinat J2000 tanpa gerak diri.</p><p>Sistem eksoplanet dari <a href="'+archive+'docs/API_PS_columns.html">NASA Exoplanet Archive</a> '+(catalogue?.date||'')+'. Garis skala orbit menampilkan sumbu semi-mayor, tanpa menebak fase planet.</p>')
 go('Cari planet',()=>openSearch());action('Kembali ke Tata Surya',solarView)
}
const fingers=new Map()
let start=null,lastTap=0,velocity=null
function pinch(){
 const [a,b]=fingers.values()
 return {u:(a.clientX+b.clientX)/2,v:(a.clientY+b.clientY)/2,r:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
}
c.onpointerdown=e=>{
 stopMotion();c.setPointerCapture(e.pointerId)
 fingers.set(e.pointerId,e)
 start=fingers.size===1?e:null;velocity=null
 lastPos.copy(pos);previousTime=performance.now()
}
c.onpointermove=e=>{
 const old=fingers.get(e.pointerId);if(!old)return
 const before=fingers.size===2?pinch():null
 fingers.set(e.pointerId,e)
 const dt=Math.max(12,e.timeStamp-old.timeStamp)
 if(fingers.size===1){
  const dx=e.clientX-old.clientX,dy=e.clientY-old.clientY
  turn(dx,dy)
  velocity={dx:dx/dt,dy:dy/dt,t:e.timeStamp}
 }else if(before){
  const after=pinch()
  if(before.r<5||after.r<5)return
  const k=Math.log(after.r/before.r)
  const dx=after.u-before.u,dy=after.v-before.v
  dolly(k,after.u,after.v);pan(dx,dy)
  velocity={dx:dx/dt,dy:dy/dt,k:k/dt,t:e.timeStamp,u:after.u,v:after.v}
 }
}
function coast(v){
 if(window.visit?.active||!v||chart||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 let t=performance.now(),elapsed=0
 function tick(now){
  const dt=clamp(now-t,0,30);elapsed+=dt;t=now
  const decay=dt*Math.exp(-elapsed/77)
  if(v.k===undefined)turn(v.dx*decay,v.dy*decay)
  else{dolly(clamp(v.k,-.003,.003)*decay,v.u,v.v);pan(v.dx*decay,v.dy*decay)}
  if(elapsed<270&&!window.visit?.active)inertia=requestAnimationFrame(tick)
 }
 inertia=requestAnimationFrame(tick)
}
function tap(u,v,t){
 if(chart){
  const hit=chart.targets.find(k=>Math.abs(k.a-u)<k.b&&Math.abs(k.v-v)<18)
  if(hit){focusPlanet=hit.p;detailPanel(selected,hit.p);draw()}
  return
 }
 const mark=markers.find(k=>Math.abs(k.u-u)<k.half&&Math.abs(k.v-v)<15)
 if(mark){mark.onClick();return}
 if(t-lastTap<330&&lastTap)zoomBy(2,u,v)
 lastTap=t
}
c.onpointerup=e=>{
 fingers.delete(e.pointerId)
 if(start&&Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<7)tap(e.clientX,e.clientY,e.timeStamp)
 else if(!fingers.size&&velocity&&e.timeStamp-velocity.t<95)coast(velocity)
 start=null
}
c.onpointercancel=e=>{fingers.delete(e.pointerId);start=velocity=null;stopMotion();draw()}
c.onwheel=e=>{e.preventDefault();stopMotion();dolly(clamp(-e.deltaY*.0016,-.45,.45),e.clientX,e.clientY)}
function zoomBy(factor,u=cx,v=cy){
 if(chart){zoomChart(factor);return}
 let last=0
 animate(325,q=>{dolly(Math.log(factor)*(q-last),u,v);last=q})
}
$('#plus').onclick=()=>zoomBy(2.15)
$('#minus').onclick=()=>zoomBy(1/2.15)
$('#turn').onclick=()=>{stopMotion();aim();moved()}
$('#tilt').onclick=()=>{
 stopMotion();const old=rot.clone(),wasTilted=tilted;aim();tilted=!wasTilted
 if(tilted)pointCamera.rotateX(Math.asin(focusRadius(focus)/pos.distanceTo(center(focus)))*.87)
 const goal=rot.clone()
 animate(520,q=>rot.slerpQuaternions(old,goal,q))
}
$('#reset').onclick=home
$('#light').onclick=()=>{atlasLight=!atlasLight;draw()}
$('#system').onclick=()=>chart?exitChart():openChart(selected,focusPlanet)
$('#explore').onclick=()=>flyTo(null)
$('#find').onclick=()=>openSearch()
$('#info').onclick=()=>{
 if(stellar()||chart){starHelp();return}
 const b=focus
 showPanel('<h2>'+b.name+'</h2><p>Jari-jari '+number(b.radius,7)+' km · Dari pusat Bumi '+number(earthDistance(b),6)+' km</p><p>Geser satu jari untuk menoleh, dua jari untuk bergeser. Cubit untuk terbang. ◎ kembali ke Indonesia. Cari nama planet lewat kaca pembesar bila terlalu kecil untuk terlihat.</p>')
 action('Sanur · Foto drone dan taman 3D',()=>window.visit.start())
 action('Bintang dan sumber data',starHelp)
 for(const [name,lng,lat] of sites)action('Jelajahi '+name,()=>destination(lng,lat))
 article.insertAdjacentHTML('beforeend','<p>Posisi dihitung dari waktu perangkat dengan <a href="https://github.com/cosinekitty/astronomy">Astronomy Engine</a>. Tekstur dan orientasi planet selain Bumi bersifat ilustratif. Peta <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, warna dan ukuran disesuaikan). Citra <a href="https://www.earthdata.nasa.gov/centers/gibs">NASA GIBS</a> Blue Marble 2004 dan Landsat WELD 2000. Relief berdasarkan <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen Terrain Tiles</a>, termasuk SRTM, GMTED dan sumber lokal. Bayangan lereng dan kedalaman visual merupakan pendekatan. Ketinggian kamera dihitung dari radius rata-rata planet.</p>')
}
$('#star').onclick=()=>{
 showPanel('<h2>Lokasi favorit</h2>Tersimpan di browser ini.')
 try{
  const list=JSON.parse(localStorage.getItem('orbit')||'[]')
  action('＋ Simpan posisi sekarang',()=>{
   try{localStorage.setItem('orbit',JSON.stringify([[w,x,y,z,angle,atlasLight],...list].slice(0,30)))}catch{msg.textContent='Penyimpanan gagal'}
  })
  for(const p of list)if(bodies[p[0]])action(names[p[0]]+' · '+p[2].toFixed(2)+'°, '+p[1].toFixed(2)+'°',()=>{
   atlasLight=p[5]===true;goBody(bodies[p[0]],1.8*bodies[p[0]].radius/p[3],p[1],p[2])
  })
 }catch{article.textContent='Penyimpanan browser tidak tersedia.'}
}
window.onresize=()=>{if(window.visit?.active){draw();return}resize();moved()}
function tickSky(){
 if(document.hidden||moving||window.visit?.active)return
 const previous=center(focus)
 refreshSky();updateFrame()
 if(pos.distanceTo(previous)<.01)pos.add(center(focus).sub(previous))
 draw()
}
setInterval(tickSky,10000)
document.addEventListener('visibilitychange',tickSky)
updateFrame();resize();setLocation(focus,118,-3,11468);draw()
let orbitLoaded=false
function loadOrbit(){
 if(orbitLoaded)return
 orbitLoaded=true
 loadEarthMaps()
 pointsFile('near').then(()=>pointsFile('deep')).catch(()=>{tip='Katalog bintang belum lengkap'})
}
if(location.hash!=='#sanur')loadOrbit()
