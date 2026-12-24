// All garden materials are synthesized locally. R,G are slopes, B is height
// and A is fine grain. Periodic noise avoids seams at every mip level.
function noiseField(T){
 const size=512,field=new Float32Array(size*size),data=new Uint8Array(size*size*4)
 let seed=72920
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const fade=t=>t*t*(3-2*t)
 for(let n=8;n<=size;n*=2){
  const grid=Float32Array.from({length:n*n},rand),mask=n-1
  const weight=.48*(8/n)**.89
  for(let y=0;y<size;y++){
   const b=y*n/size,j=b|0,v=fade(b-j),r=j*n,t=((j+1)&mask)*n
   for(let x=0;x<size;x++){
    const a=x*n/size,i=a|0,u=fade(a-i),k=(i+1)&mask
    field[y*size+x]+=weight*((1-v)*((1-u)*grid[r+i]+u*grid[r+k])+v*((1-u)*grid[t+i]+u*grid[t+k]))
   }
  }
 }
 const amount=x=>clamp(Math.round(127+x*4500),0,255)
 for(let i=0;i<field.length;i++){
  const x=i%size,y=i-x
  data[i*4]=amount(field[y+(x+1)%size]-field[y+(x+size-1)%size])
  data[i*4+1]=amount(field[(i+size)%field.length]-field[(i-size+field.length)%field.length])
  data[i*4+2]=clamp(field[i]*246,0,255)
  data[i*4+3]=rand()*256
 }
 const t=new T.DataTexture(data,size,size)
 t.generateMipmaps=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.wrapS=t.wrapT=T.RepeatWrapping;t.needsUpdate=true
 return t
}

function gardenLight(T,world,eye){
 const V=T.Vector3,U=value=>({value})
 const target=(w,h=w,depth=false)=>{
  const buffer=new T.WebGLRenderTarget(w,h)
  if(depth)buffer.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
  return buffer
 }
 const shadow=target(2048,2048,true),mirror=target(512),draft=target(192)
 const main=target(2,2,true),lights=target(2)
 const sunCamera=new T.OrthographicCamera(-28,28,22,-22,1,150)
 const reflected=new T.PerspectiveCamera()
 const common={
  lightVP:U(new T.Matrix4()),reflectVP:U(new T.Matrix4()),
  depthMap:U(shadow.depthTexture),field:U(noiseField(T)),reflection:U(null),
  sun:U(new V()),radiance:U(new V()),zenith:U(new V()),horizon:U(new V()),
  phase:U(0),time:U(0),low:U(0),mirrored:U(0)
 }
 let dirty=true,skip=false,lastReflection=''
 function lighting(phase){
  common.phase.value=phase
  const day=phase===1,dusk=phase===2
  common.sun.value.set(...(day?[-.46,.98,-.35]:dusk?[-.31,.075,-1]:[.217,.312,-1])).normalize()
  common.radiance.value.set(...(day?[2.12,1.95,1.70]:dusk?[.40,.15,.08]:[3.65,2.13,.88]))
  common.zenith.value.set(...(day?[.045,.29,.65]:dusk?[.009,.016,.074]:[.018,.123,.325]))
  common.horizon.value.set(...(day?[.94,1.29,1.54]:dusk?[.52,.23,.28]:[1.51,.77,.306]))
  sunCamera.position.copy(common.sun.value).multiplyScalar(78)
  sunCamera.position.y+=5;sunCamera.lookAt(0,5,0);sunCamera.updateMatrixWorld()
  common.lightVP.value.multiplyMatrices(sunCamera.projectionMatrix,sunCamera.matrixWorldInverse)
  dirty=true
 }
 lighting(0)
 const shared=`
 uniform sampler2D field,depthMap;
 uniform vec3 sun,radiance,zenith,horizon;
 uniform mat4 lightVP;
 uniform float time,phase,low,mirrored;
 float fb(vec2 uv){return texture2D(field,uv).b;}
 float sat(float x){return clamp(x,0.,1.);}
 float sq(float x){return x*x;}
 float lightAt(vec3 p,vec3 n){
  vec3 s=(lightVP*vec4(p+n*.024,1.)).xyz*.5+.5;
  if(any(greaterThan(abs(s.xy-.5),vec2(.495))))return 1.;
  float z=s.z-.00019;
  vec2 px=s.xy*2048.-.5;
  vec2 f=fract(px),q=(floor(px)+.5)/2048.;
  vec2 d=vec2(1./2048.,0.);
  vec4 samples=step(vec4(z),vec4(texture2D(depthMap,q).r,texture2D(depthMap,q+d.xy).r,
    texture2D(depthMap,q+d.yx).r,texture2D(depthMap,q+d.xx).r));
  return mix(mix(samples.x,samples.y,f.x),mix(samples.z,samples.w,f.x),f.y);
 }
 // Film shoulder in display space. Reflections and the final pass share a curve.
 vec3 film(vec3 c){
  c=max(c,vec3(0.));
  return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(.47));
 }
 vec3 atmosphere(vec3 c,vec3 p,vec3 view){
  float d=distance(p,cameraPosition);
  float facingSun=max(dot(view,sun),0.);
  vec3 haze=mix(zenith*1.7,horizon,.18+.50*pow(facingSun,5.));
  float mist=(.0032+.003*exp(-max(0.,p.y)*.17))*max(0.,d-9.)*(.55+smoothstep(16.,88.,d));
  vec3 color=mix(c,haze,1.-exp(-mist));
  return color+radiance*(.030*pow(facingSun,14.)+.15*pow(facingSun,155.))*(1.-exp(-d*.013));
 }
 `
 const sky=new T.Mesh(new T.SphereGeometry(540,32,16),new T.ShaderMaterial({
  uniforms:common,side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 ray;
   void main(){ray=position;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);}`,
  fragmentShader:shared+`
   varying vec3 ray;
   void main(){
    vec3 d=normalize(ray);
    float h=max(0.,d.y),a=length(d-sun);
    float scatter=pow(1.-sat(h),4.6);
    vec3 col=mix(zenith,horizon,scatter);
    vec2 uv=d.xz/(.13+h);
    uv=mat2(.82,.57,-.57,.82)*uv*vec2(.47,.50);
    vec2 q=uv*.74+vec2(.03,-.17);
    float wisps=fb(uv*vec2(.48,1.7)+.038*fb(uv*2.));
    float n=fb(q)*.78+fb(uv*1.8)*.15+wisps*.22;
    float cloud=smoothstep(.60,.74,n)*smoothstep(.025,.14,h);
    float edge=clamp(.5+(n-fb(q+.007)-.09)*6.,0.,1.);
    vec3 clouds=mix(zenith*.95+horizon*.14,horizon*1.02+vec3(.19,.18,.13),edge);
    if(phase==2.)clouds*=.45;
    col=mix(col,clouds,.89*cloud);
    col+=horizon*.31*smoothstep(.56,.78,wisps);
    vec3 amber=phase==1.?vec3(1.,.98,.9):vec3(1.,.52,.17);
    col+=amber*(.041/(a+.045)+1.12*exp(-a*17.))*(1.-.76*cloud)*(phase==2.?.24:1.);
    col+=vec3(15.,10.,6.)*(1.-smoothstep(.016,.020,a));
    gl_FragColor=vec4(film(col),1.);
   }`
 }))
 sky.frustumCulled=false;sky.renderOrder=10;world.add(sky)
 const vs=`
 uniform float time;
 uniform int kind;
 varying vec3 p,n,tint;
 varying vec2 st;
 void main(){
  mat3 m=mat3(instanceMatrix);
  vec3 w=(instanceMatrix*vec4(position,1.)).xyz;
  if(kind==8||kind==9){
   float gust=sin(w.x*1.9+w.z*.65+time*1.47)+.3*sin(w.y*3.+time*2.3);
   w.xz+=vec2(1.,.43)*gust*(kind==8?.049*uv.x*uv.x:.019*uv.y);
  }
  n=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
  p=w;st=uv;tint=instanceColor;
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
 }`
 const fs=shared+`
 uniform int kind;
 uniform sampler2D mask;
 varying vec3 p,n,tint;
 varying vec2 st;
 void main(){

  vec3 ray=normalize(p-cameraPosition),N=normalize(n);
  if(dot(ray,N)>0.)N=-N;
  vec3 albedo=tint;
  #ifdef CUTOUT
  {
   vec4 blade=texture2D(mask,st);
   if(blade.a<.41)discard;
   albedo*=blade.rgb;
   if(kind==11 || length(p-cameraPosition)>25.){
    float back=max(0.,dot(sun,ray));
    vec3 canopy=albedo*(.14+max(0.,N.y)*.15+st.y*st.y*(.44+back*.34)*radiance);
    gl_FragColor=vec4(film(atmosphere(canopy,p,ray)),1.);return;
   }
  }
  #endif
  vec2 uv=abs(N.y)>.65?p.xz:(abs(N.x)>abs(N.z)?p.zy:p.xy);
  vec4 base=texture2D(field,uv*.42);
  float grain=texture2D(field,uv*2.9).b;
  float t=base.b+.31*(grain-.5);
  vec2 slope=(base.rg-.5);
  float occlusion=1.,spec=.025,shine=25.,transmit=0.,bump=.06;
  if(kind==8||kind==11){

   transmit=.61;spec=.09;bump=.17;
   occlusion=.63+.37*st.x;
  }else if(kind==9){
   float center=abs(st.x-.5);
   float veins=sin(148.*(st.y-.46*center+center*center*.34));
   albedo*=.66+.47*st.y+.16*veins+.36*(t-.5);
   albedo+=vec3(.06,.08,.012)*(1.-smoothstep(.005,.026,center));
   occlusion=.33+.67*st.y;transmit=.95;shine=54.;spec=.15;bump=.16;
  }else if(kind==1||kind==2){
   float vertical=abs(N.y)<.2?1.:0.;
   vec2 wood=vertical>.5?uv:uv.yx;
   float streak=fb(wood*vec2(4.,.29)+.021*base.b);
   float marks=kind==2?abs(sin(p.y*24.+sin(p.y*3.5)*2.+base.b*2.)):1.;
   albedo*=.38+streak*.8+.51*grain-.38*(1.-smoothstep(.0,.31,marks));
   spec=.045;bump=.19;
  }else if(kind==3){
   albedo*=.33+t*1.14+.38*(fb(uv*8.)-.5);
   albedo=mix(albedo,albedo*vec3(1.2,.69,.41),smoothstep(.45,.8,fb(uv*.09)));
   bump=.8;
  }else if(kind==4||kind==5){
   vec4 rock=texture2D(field,uv*1.21);
   float seam=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
   float chips=rock.a-.5;
   float fill=fb(uv*.19+rock.rg*.008);
   float wet=kind==5?1.-smoothstep(.32,.56,fill+.3*(grain-.5)):0.;
   float edge=1.-smoothstep(.0,.013+abs(chips)*.008,seam);
   float pores=smoothstep(.19,.31,rock.b+.24*chips);
   float detail=(.64+.54*t+.38*(rock.b-.5)+.25*chips)*(.63+.37*pores);
   albedo*=detail*(1.-.54*wet)*(1.-edge*.38);
   float moss=smoothstep(.51,.73,t*.6+rock.b*.4+.1*(.3-p.y))*float(kind==4);
   albedo=mix(albedo,vec3(.074,.095,.022)*detail,moss);
   slope+=.64*(rock.rg-.5)+edge*(st-.5);
   bump=.36-.29*wet;
   spec=.06+.65*wet;shine=32.+wet*135.;
  }else if(kind==6||kind==7){
   float thatch=fb(st*vec2(12.,.65)+t*.025);
   if(kind==6)albedo*=.89+.54*thatch;
   albedo*=.044+.56*thatch+.32*(grain-.5);
   if(kind==7)albedo*=.57+.43*smoothstep(.0,.32,fract(st.y*13.));
   bump=.44;spec=.03;
  }else if(kind==10){
   albedo=mix(vec3(.021,.055,.051),zenith,.3+.23*ray.y)*(.8+t*.3);
   spec=.72;shine=98.;
  }else if(kind==12){
   float grid=step(.08,fract(st.x*8.))*step(.04,fract(st.y*6.));
   vec3 glow=tint*vec3(4.6,1.91,.55)*(.49+.51*grid);
   gl_FragColor=vec4(film(glow),1.);return;
  }else if(kind==13){
   spec=.65;shine=52.;albedo*=.72+grain*.56;
  }
  vec3 tangent=abs(N.y)>.65?vec3(1.,0.,0.):normalize(cross(N,vec3(0.,1.,0.)));
  vec3 bitangent=cross(N,tangent);
  vec3 normal=normalize(N+bump*(slope.x*tangent+slope.y*bitangent));
  float lit=lightAt(p,N);
  float ndl=dot(sun,normal),sky=.49+.51*normal.y;
  float fresnel=pow(sat(1.+dot(normal,ray)),4.);
  vec3 halfV=normalize(sun-ray);
  vec3 ambient=phase==1.?vec3(.50,.62,.75):phase==2.?vec3(.105,.156,.34):vec3(.29,.34,.46);
  vec3 bounce=mix(vec3(.12,.085,.063),ambient,sky);
  float rim=pow(max(dot(ray,sun),0.),5.);
  float lanterns=0.;
  if(abs(p.x)<4.&&abs(p.z)<13.){
   vec3 offset=vec3(abs(p.x)-1.51,p.y-1.10,mod(p.z+3.,6.)-3.);
   lanterns=1./(.16+dot(offset,offset)*3.4);
  }
  if(kind==6||kind==1||kind==13)occlusion*=.52+.46*max(0.,N.y);
  vec3 diffuse=albedo*(bounce*occlusion+lit*radiance*(max(ndl,0.)+transmit*(.24+.76*rim)*abs(ndl)));
  diffuse+=lanterns*vec3(1.,.35,.086)*(phase==1.?.075:.74)*(albedo+.016);
  float highlight=pow(max(0.,dot(halfV,normal)),shine);
  vec3 c=diffuse+lit*radiance*(spec+.12*fresnel)*highlight;
  if(kind==5)c+=fresnel*spec*(.42+lit)*mix(ambient,horizon,rim);
  if(kind==13)c+=albedo*rim*.32;
  gl_FragColor=vec4(film(atmosphere(c,p,ray)),1.);
 }`
 const materials={},casters=new Map()
 function make(id,kind,mask=null){
  const uniforms={...common,kind:U(kind),mask:U(mask)}
  const mat=new T.ShaderMaterial({uniforms,defines:mask?{CUTOUT:1}:{},vertexShader:vs,fragmentShader:fs,side:T.DoubleSide})
  const caster=new T.ShaderMaterial({uniforms:{kind:U(kind),mask:U(mask),time:U(0)},vertexShader:vs,
    fragmentShader:`varying vec2 st;uniform int kind;uniform sampler2D mask;
    void main(){if((kind==8||kind==11)&&texture2D(mask,st).a<.45)discard;gl_FragColor=vec4(1.);}`,
    colorWrite:false,side:T.DoubleSide})
  casters.set(mat,caster);materials[id]=mat
 }
 ;['plain','wood','bark','lawn','rock','stone','thatch','roof',null,'leaf','glass',null,'glow','gold'].forEach((id,i)=>{if(id)make(id,i)})
 materials.wall=materials.rock
 const water=new T.Mesh(new T.PlaneGeometry(17.86,21.95),new T.ShaderMaterial({
  uniforms:common,
  vertexShader:`varying vec3 p;
   void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader:shared+`
   uniform mat4 reflectVP;
   uniform sampler2D reflection;
   varying vec3 p;
   void main(){
    vec2 q=p.xz;
    vec2 v1=texture2D(field,q*vec2(.082,.18)+time*vec2(.003,.008)).rg-.5;
    vec2 v2=texture2D(field,q*vec2(.21,.43)-time*vec2(.009,.013)).rg-.5;
    vec2 slope=.77*v1+.33*v2;
    vec3 N=normalize(vec3(.13*slope.x,1.,.13*slope.y));
    vec3 view=normalize(p-cameraPosition);
    float fresnel=.055+.89*pow(sat(1.+dot(view,N)),3.6);
    vec4 clip=reflectVP*vec4(p,1.);
    vec2 uv=clip.xy/clip.w*.5+.5;
    vec3 refl=texture2D(reflection,clamp(uv+slope*vec2(.013,.038),.002,.998)).rgb;
    float sunlit=lightAt(p,vec3(0.,1.,0.));
    float glint=pow(max(0.,dot(reflect(view,N),sun)),650.);
    float caustics=pow(1.-abs(fb(q*.7+.07*v1)-.5),15.);
    vec3 deep=mix(vec3(.016,.118,.11),vec3(.045,.50,.45),.14+sunlit*(.5+.24*caustics));
    if(phase==2.)deep*=.38;
    vec3 c=mix(deep,refl,.23+.77*fresnel)+glint*radiance*.36*sunlit;
    gl_FragColor=vec4(c,1.);
   }`
 }))
 water.rotation.x=-Math.PI/2;water.position.y=.001;world.add(water)
 // Extract bright surfaces on a smaller buffer for lamp halos and sun shafts.
 const quadVS=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
 const postUniforms={frame:U(main.texture),glow:U(lights.texture),depth:U(main.depthTexture),
  px:U(new T.Vector2()),sunScreen:U(new V()),low:common.low}
 const extract=new T.ShaderMaterial({vertexShader:quadVS,uniforms:postUniforms,fragmentShader:`
  uniform sampler2D frame;
  uniform vec2 px;
  varying vec2 v;
  void main(){
   vec3 c=vec3(0.);
   for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec3 l=texture2D(frame,v+vec2(float(x),float(y))*px*2.).rgb;
    c+=l*smoothstep(.68,.99,dot(l,vec3(.38,.45,.17)));
   }
   gl_FragColor=vec4(c/9.,1.);
  }`})
 const finish=new T.ShaderMaterial({vertexShader:quadVS,uniforms:postUniforms,fragmentShader:`
  varying vec2 v;
  uniform vec3 sunScreen;
  uniform sampler2D frame,glow,depth;
  uniform vec2 px;
  uniform float low;
  float zAt(vec2 q){return .055/(1.-texture2D(depth,q).r*(1.-.055/850.));}
  void main(){
   vec3 c=texture2D(frame,v).rgb;
   float z=zAt(v);
   vec3 bloom=vec3(0.);
   float ao=0.;
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
   vec2 r=vec2(cos(grain*6.28),sin(grain*6.28));
   float d=clamp(.098/z,.003,.035);
   for(int i=0;i<10;i++){
    float t=(float(i)+.5)/10.;
    vec2 q=r*vec2(px.x/px.y,1.);
    bloom+=texture2D(glow,v+q*(.005+.035*t*t)).rgb;
    if(low<.5&&z<45.){
     float v1=z-zAt(v+q*t*d);
     float v2=z-zAt(v-q*t*d);
     ao+=smoothstep(.005,.05,min(v1+.03,v2+.03))*smoothstep(.0,.11,v1+v2)*(1.-smoothstep(.28,.64,max(v1,v2)));
    }
    r=mat2(-.737,.676,-.676,-.737)*r;
   }
   c*=1.-ao*.055;
   vec2 dir=sunScreen.xy-v;
   float weight=max(0.,1.-length(dir*vec2(px.y/px.x,1.)));
   if(sunScreen.z<1.&&weight>.0){
    vec3 beam=vec3(0.);
    for(int i=0;i<14;i++){
     float t=(float(i)+grain)/14.;
     beam+=texture2D(glow,v+dir*t*.91).rgb*(.9-t*.5);
    }
    c+=beam*weight*weight*vec3(.018,.012,.006);
   }
   c+=bloom*.020;
   c=(c-.42)*1.065+.415;
   c*=1.-.36*dot(v-.5,v-.5);
   gl_FragColor=vec4(c+(grain-.5)*.012,1.);
  }`})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),extract)
 quad.frustumCulled=false
 const screen=new T.Scene()
 screen.add(quad)
 function bake(){
  const hidden=[],shown=[]
  for(const obj of world.children){
   if(obj.castShadow){
    shown.push([obj,obj.material])
    obj.material=casters.get(obj.material)
   }else{hidden.push(obj);obj.visible=false}
  }
  renderer.setRenderTarget(shadow);renderer.render(world,sunCamera)
  for(const [obj,m] of shown)obj.material=m
  for(const obj of hidden)obj.visible=true
 }
 function render(x,h,z,yaw,pitch,quick,seconds=0){
  const {width,height}=renderer.domElement
  const look=[width,height,x,h,z,yaw,pitch].join(',')
  eye.aspect=width/height;eye.fov=eye.aspect<.93?75:59;eye.updateProjectionMatrix()
  eye.position.set(x,h,z);eye.rotation.set(pitch,yaw,0,'YXZ');eye.updateMatrixWorld()
  common.time.value=seconds
  common.low.value=quick?1:0
  if(dirty)bake()
  skip=quick&&!skip&&!dirty
  if(!skip&&(dirty||lastReflection!==look)){
   const buffer=quick?draft:mirror
   const dir=eye.getWorldDirection(new V())
   dir.y*=-1;reflected.position.set(x,-h,z);reflected.up.set(0,-1,0)
   reflected.lookAt(dir.add(reflected.position));reflected.updateMatrixWorld()
   reflected.projectionMatrix.copy(eye.projectionMatrix)
   common.reflectVP.value.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse)
   common.reflection.value=buffer.texture
   water.visible=world.userData.floor.visible=false
   common.mirrored.value=1
   renderer.setRenderTarget(buffer);renderer.render(world,reflected)
   water.visible=world.userData.floor.visible=true
   common.mirrored.value=0
   lastReflection=quick?'':look
  }
  dirty=false
  main.setSize(width,height)
  lights.setSize(Math.ceil(width/6),Math.ceil(height/6))
  postUniforms.px.value.set(1/width,1/height)
  const s=postUniforms.sunScreen.value.copy(common.sun.value).multiplyScalar(400).add(eye.position).project(eye)
  s.x=s.x*.5+.5;s.y=s.y*.5+.5
  renderer.setRenderTarget(main);renderer.render(world,eye)
  quad.material=extract;renderer.setRenderTarget(lights);renderer.render(screen,eye)
  quad.material=finish;renderer.setRenderTarget(null);renderer.render(screen,eye)
 }
 return {materials,make,render,lighting}
}
