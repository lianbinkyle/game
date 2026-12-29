import * as T from 'three'
import {H,D,M,N,S,unit,ruts,noise,rnd,height,at,river,goals,clamp,sin,cos,abs,hypot,sqrt,round,PI,min,max,floor,mix,smooth} from './world.mjs'
export const objects=[],anchors=[],chunks=[],props=[]
const V=T.Vector3,C=T.Color
const add=(parent,g,m,x=0,y=0,z=0)=>{let o=new T.Mesh(g,m);o.position.set(x,y,z);o.receiveShadow=o.castShadow=true;parent.add(o);return o}
export function landscape(scene,tex){
 for(let [x,z,r] of [[-8,213,1.8],[-9,219,1.8],[230,-42,1.8],[211,-247,1.45],[-232,177,1.52],[-5,213,.63],[-6,223,.62]])objects.push({x,z,r,stretch:1})
 goals.forEach(([x,z],i)=>objects.push({x:x+3.1,z:i?z:z-2.6,r:.46,stretch:1}))
 const soil=new T.MeshLambertMaterial({vertexColors:true})
 soil.onBeforeCompile=s=>{
  for(let k in tex)s.uniforms[k]={value:tex[k]}
  s.vertexShader='attribute vec3 mask; varying vec3 vP,vN,vM;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  vP=(modelMatrix*vec4(position,1.)).xyz;vN=normal;vM=mask;`)
  s.fragmentShader='uniform sampler2D sand,rock,stones;varying vec3 vP,vN,vM;\n'+s.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  vec2 st=vP.xz;
  vec3 n=normalize(vN);
  vec3 w=pow(abs(n),vec3(4.));w/=dot(w,vec3(1.));
  vec3 s1=texture2D(sand,st*.215).rgb;
  vec3 s2=texture2D(stones,st*.227).rgb;
  vec3 s3=texture2D(rock,vP.zy*.115).rgb*w.x+texture2D(rock,vP.xy*.115).rgb*w.z+texture2D(rock,st*.149).rgb*w.y;
  float a=texture2D(stones,st*.036).r;
  float b=texture2D(sand,st*.063).r;
  vec3 col=mix(s1*vec3(1.46,1.49,1.43),s2*vec3(1.42,1.26,1.39),clamp(vM.x+(a-.43)*1.5,0.,1.));
  col=mix(col,s3*vec3(1.55,1.28,1.17),smoothstep(.17,.58,1.-n.y+(b-.5)*.35+vM.z*.24));
  col*=.59+b*.79;
  col=mix(col,col*vec3(.51,.56,.55),vM.y);
  diffuseColor.rgb*=col*col;
  `)
 }
 function terrain(x,z,step){
  let pos=[],colors=[],mask=[],norm=[],idx=[],L=54/step
  for(let b=-1;b<=L+1;b++)for(let a=-1;a<=L+1;a++){
   let i=x+clamp(a,0,L)*step,j=z+clamp(b,0,L)*step,k=i+S*j,X=(i-N/2)*unit,Z=(j-N/2)*unit,h=H[k],d=D[k]
   let skirt=a<0||a>L||b<0||b>L
   pos.push(X,h-(skirt?step*.85:0),Z)
   let dx=(H[k-1]||h)-(H[k+1]||h),dz=(H[k-S]||h)-(H[k+S]||h),r=1/hypot(dx,dz,1.5)
   norm.push(dx*r,1.5*r,dz*r)
   let road=smooth(1.6,3.6,d+noise(X*.32,Z*.32)*.55)
   let ao=clamp(1.04-(H[k-3]+H[k+3]+H[k-S*3]+H[k+S*3]-4*h||0)*.147,.48,1.08)
   let band=.97+.06*sin(h*2.6)+.09*noise(h*.7,3)
   let l=ao*(1-.38*ruts[k])*(1.14-road*.19)*(1+.19*noise(X*.08,Z*.08))*band
   colors.push(l,l*(1.02-road*.085),l*.97)
   mask.push(.16+road*(.37+.51*noise(X*.05,Z*.05)),M[k],smooth(18,38,h)*road)
   let q=pos.length/3-1
   if(b>-1&&a>-1)idx.push(q-L-4,q-1,q,q-L-4,q,q-L-3)
  }
  let g=new T.BufferGeometry()
  for(let [name,data] of Object.entries({position:pos,normal:norm,color:colors,mask}))g.setAttribute(name,new T.Float32BufferAttribute(data,3))
  g.setIndex(idx);return g
 }
 for(let z=0;z<N;z+=54)for(let x=0;x<N;x+=54){
  let geo=terrain(x,z,6),o=add(scene,geo,soil)
  chunks.push({o,x:(x+27-N/2)*unit,z:(z+27-N/2)*unit,geos:{6:geo},make:s=>terrain(x,z,s)})
 }
 let mat=new T.MeshLambertMaterial({map:tex.rock,vertexColors:true,side:T.DoubleSide})
 mat.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   vec3 rc=texture2D(map,vMapUv).rgb;
   float a=texture2D(map,vMapUv*vec2(2.4,4.7)).r;
   float b=texture2D(map,vMapUv*vec2(.16,2.1)).r;
   diffuseColor.rgb*=rc*(.49+1.35*a)*(.59+b*1.05);
  `)
 }
 // Sandstone buttes built in eroded horizontal benches.
 function mesa(x,z,r,h,stretch,far){
  let pos=[],col=[],idx=[],uv=[],count=far?24:52,sy=far?-12:height(x,z)-min(12,h*.27)
  let offset=rnd()*80,steps=far?12:36
  for(let j=0;j<=steps;j++){
   let t=j/steps,layer=noise(t*19,offset),radius=(1.07-.38*smooth(0,.25,t)-.18*t-.122*smooth(.38,.42,t)+.024*layer+.009*sin(t*67)+.021*smooth(.94,1,t))
   for(let i=0;i<=count;i++){
    let a=i/count*PI*2,u=cos(a),v=sin(a)
    let n=noise(u*3+offset,v*3+t*.46),e=noise(u*11+offset,v*10+t*6)
    let size=r*radius*(1+n*.31+e*.19)/(abs(u)**4+abs(v)**4)**.25
    let y=h*t+n*h*.032+e*h*.01
    pos.push(u*size,y,v*size*stretch)
    uv.push(i/count*r*.62,y*.106)
    let c=(.84+layer*.32+.34*e+.38*n+.09*sin(y*2.43))*mix(.6,1,smooth(0,.45,t))
    col.push(c*1.34,c*.74,c*.51)
    let q=pos.length/3-1
    if(j&&i)idx.push(q-count-2,q-1,q,q-count-2,q,q-count-1)
   }
  }
  for(let i=1;i<count;i++)idx.push(steps*(count+1),steps*(count+1)+i+1,steps*(count+1)+i)
  let g=new T.BufferGeometry()
  for(let [name,data,num] of [['position',pos,3],['color',col,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,num))
  g.setIndex(idx);g.computeVertexNormals()
  let o=add(scene,g,mat,x,sy,z);o.castShadow=!far
  if(!far)objects.push({x,z,r:r*.73,stretch})
 }
 for(let i=0;i<62;i++){
  let a=i*2.4,d=443+rnd()*156
  mesa(cos(a)*d,sin(a)*d,44+rnd()*75,69+rnd()*61,.52+rnd(),true)
 }
 for(let p of [[-106,227,38,65,.9],[80,223,28,54,1.25],[-59,132,24,48,.88],[-85,120,18,38,.72],[74,101,27,42,1],[84,116,16,36,1],[-146,112,24,28,.88],[133,34,25,43,1],[-153,29,23,41,.74],[-68,-57,34,82,.89],[-91,-52,24,54,1],[43,-77,29,63,.77],[54,-62,16,44,1],[-120,-214,49,70,.88],[-18,-223,42,105,1.1],[7,-219,31,76,.8],[101,-203,22,57,1],[-226,-26,34,78,1],[-251,260,66,90,1],[236,165,34,54,1.4],[275,38,27,84,1],[248,-110,39,75,.81],[-274,-201,49,88,1]])mesa(...p,false)
 makeWater(scene,tex)
}
export function lod(x,z,high){
 for(let c of chunks){
  let d=hypot(c.x-x,c.z-z),s=d<55?1:d<(high?140:95)?3:6
  c.o.geometry=c.geos[s]??=c.make(s);c.o.castShadow=d<59
 }
 for(let p of props)p.visible=hypot(p.userData.x-x,p.userData.z-z)<p.userData.range*(high?1:.76)
}
let wave={value:0}
export function tickWater(t){wave.value=t}
function makeWater(scene,tex){
 let g=new T.PlaneGeometry(660,66,250,4);g.rotateX(-PI/2)
 let p=g.attributes.position
 for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)+river(p.getX(i)))
 let m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:wave,tex:{value:tex.sand},sky:{value:tex.sky}},vertexShader:`
 varying vec3 P;
 void main(){P=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
 varying vec3 P;uniform sampler2D sky,tex;uniform float time;
 void main(){
 vec2 q=P.xz;
 vec2 w=texture2D(tex,q*.07+time*vec2(.045,.006)).rg+texture2D(tex,q.yx*vec2(.52,.14)-time*vec2(.012,.06)).gr-vec2(.85);
 vec3 n=normalize(vec3(w.x*.32,1.,w.y*.33));
 vec3 v=normalize(cameraPosition-P),r=reflect(-v,n);
 vec3 refl=texture2D(sky,vec2(atan(r.z,r.x)*.159+.5,.51+asin(r.y)*.318)).rgb;
 float f=pow(1.-max(0.,dot(v,n)),4.);
 vec3 c=mix(vec3(.055,.224,.204),refl,.17+f*.72)+pow(max(0.,dot(r,normalize(vec3(-.78,.71,.4)))),125.)*2.;
 gl_FragColor=vec4(c,.63+.34*f);
 #include <colorspace_fragment>
 }`})
 scene.add(new T.Mesh(g,m))
}
export function populate(scene,tex,blob){
 let types={},brown=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 function species(id,fn,range=115){
  let p=[],c=[],uv=[],foliage=id==='tree'||id==='bush'
  function tri(a,b,d,h,t=h){
   p.push(...a,...b,...d);c.push(...h,...h,...t)
   if(foliage)uv.push(...(h===t?[0,0,0,0,0,0]:[0,0,1,0,.5,1]))
  }
  function stalk(start,end,r,R,co,n=6){
   let a=new V(...start),b=new V(...end),dir=b.clone().sub(a).normalize(),u=dir.clone().cross(new V(0,0,1)).normalize(),v=dir.clone().cross(u)
   let pt=(o,s,i)=>o.clone().addScaledVector(u,s*cos(i*2*PI/n)).addScaledVector(v,s*sin(i*2*PI/n)).toArray()
   for(let i=0;i<n;i++){
    let f=pt(a,r,i),g=pt(a,r,i+1),h=pt(b,R,i),j=pt(b,R,i+1)
    tri(f,g,h,co);tri(h,g,j,co);tri(h,j,end,co)
   }
  }
  fn(tri,stalk)
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.computeVertexNormals()
  if(foliage&&typeof document!=='undefined'){
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   let canvas=document.createElement('canvas');canvas.width=canvas.height=192
   let ctx=canvas.getContext('2d'),s=319
   const r=()=>{s=Math.imul(s,16807)>>>0;return s/4294967296}
   for(let j=0;j<330;j++){
    let a=r()*PI*2,d=r()**.69,x=96+cos(a)*d*52,y=128+sin(a)*d*58
    ctx.fillStyle='hsl(54, 12%, '+(61+r()*39)+'%)'
    ctx.beginPath();ctx.ellipse(x,y,4+r()*10,3+r()*4,a+r(),0,PI*2);ctx.fill()
   }
   ctx.fillStyle='#fff';ctx.fillRect(0,184,8,8)
   let leafMap=new T.CanvasTexture(canvas)
   types[id]={g,m:new T.MeshLambertMaterial({map:leafMap,alphaTest:.35,vertexColors:true,side:T.DoubleSide}),range}
  }else types[id]={g,m:brown,range}
 }
 species('grass',tri=>{
  for(let i=0;i<31;i++){
   let a=rnd()*6.28,s=sin(a),t=cos(a),r=rnd()*.22,h=.13+rnd()*.42,w=.018+rnd()*.03
   tri([s*r-w*t,-.075,t*r+w*s],[s*r+w*t,-.075,t*r-w*s],[s*(r+.06+h*.43),h*(1-r),t*(r+.06+h*.43)],[.128,.065,.02],[.91,.69,.25])
  }
 },75)
 species('yucca',tri=>{
  for(let i=0;i<43;i++){
   let a=i*2.4,s=sin(a),t=cos(a),r=.09+i/72,h=.88-r,w=.057
   tri([s*.06-w*t,-.09,t*.06+w*s],[s*.06+w*t,-.09,t*.06-w*s],[s*r,h*(.85+rnd()*.5),t*r],[.046,.06,.021],[.39,.49,.18])
  }
 })
 species('cactus',(tri,stalk)=>{
  let co=[.095,.216,.076]
  stalk([0,-.4,0],[0,3.48,0],.24,.156,co,11);stalk([0,3.48,0],[0,3.6,0],.156,.07,co)
  for(let s of [-1,1]){
   let y=1.42+s*.45
   stalk([0,y,0],[s*.52,y+.16,0],.16,.165,co)
   stalk([s*.52,y+.16,0],[s*.6,y+.39,0],.165,.155,co)
   stalk([s*.6,y+.39,0],[s*.6,y+1.26,0],.156,.107,co)
  }
 },260)
 for(let big of [0,1])species(big?'tree':'bush',(tri,stalk)=>{
  let trunk=[.12,.064,.035],l=big?2.3:.25
  stalk([0,-.4,0],[.18*l,l,0],big?.21:.055,big?.125:.04,trunk)
  for(let i=0;i<(big?13:6);i++){
   let a=i*2.4,r=(.25+rnd()*.6)*(big?2.7:.91),x=sin(a)*r,z=cos(a)*r,y=(big?4.2:1)-r*.66+rnd()*l*.31
   stalk([.06*l,l*.54,0],[x,y,z],big?.079:.025,.013,trunk,4)
   for(let j=0;j<(big?83:28);j++){
    let s=big?1:.33,b=x+s*(rnd()-.5)*2,d=z+s*(rnd()-.5)*2,h=y+s*(rnd()-.5)*1.22,w=s*(.35+rnd()*.7),v=rnd()*.15
    tri([b-w,h,d],[b+w*.7,h+v,d+w*.75],[b+s*(rnd()-.5),h+w*(rnd()-.4)*2,d-w],[.041+v*.53,.063+v*.55,.017],[.17+v,.235+v,.064+v*.2])
   }
  }
 },big?210:100)
 for(let i=0;i<4;i++){
  let g=new T.DodecahedronGeometry(1,i==0?0:1),p=g.attributes.position
  for(let j=0;j<p.count;j++){
   let x=p.getX(j),y=p.getY(j),z=p.getZ(j),v=1+.3*noise(x*2+i,z*2+y*1.4)
   p.setXYZ(j,x*v,clamp(y,-.66,.66)*(.86+.19*v),z*v)
   g.attributes.uv.setXY(j,(x*.64+y*.27)*1.4,(z*.61+y*.43)*1.4)
  }
  g.computeVertexNormals()
  types['r'+i]={g,m:new T.MeshLambertMaterial({map:tex.rock,color:0xd7a48a}),range:i?182:69}
 }
 types.sh={g:new T.PlaneGeometry(1,1).rotateX(-PI/2),m:new T.MeshBasicMaterial({map:blob,transparent:true,depthWrite:false,color:0x291208,opacity:.68}),range:100}
 let bins=new Map(),dummy=new T.Object3D()
 function put(key,x,y,z,w,h,d,angle,tint=1){
  let col=floor(x/72),row=floor(z/72),id=key+','+col+','+row
  if(!bins.has(id))bins.set(id,{key,x:col*72+36,z:row*72+36,list:[]})
  dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,angle,0);dummy.updateMatrix()
  bins.get(id).list.push([dummy.matrix.clone(),tint])
 }
 for(let i=0;i<81000;i++){
  let x=rnd()*610-305,z=rnd()*610-305,y=height(x,z),d=at(D,x,z),a=rnd()*6.28,t=rnd(),s=.58+rnd()*.85
  if(y<-.02||goals.some(g=>hypot(g[0]-x,g[1]-z)<4))continue
  let lush=noise(x*.079,z*.079),riverbank=abs(z-river(x))<22
  let key,w=s,h=s,r=s,hide=(abs(x+8)<3.8&&z>210&&z<222)||(abs(x-230)<3&&abs(z+42)<3)
  if(i<30000){
   if(d<1.7&&t>.35)continue
   w=(.05+1.46*t**6)*s*(d<3?.23:1)
   key=w<.39?'r0':'r'+(1+floor(rnd()*3));h=w*(.45+rnd()*.55);r=w*(.53+rnd()*.51)
   if(w>.63&&d>3.3&&!hide){objects.push({x,z,r:w*.79,stretch:.9});if(w>1)anchors.push({x,y:y+h*.42,z})}
   else if(w>.32&&d<3.3)continue
  }else{
   if(d<1.9||lush<-.38&&rnd()<.77)continue
   key=t<.66?'grass':t<.836?'yucca':t<.98?'bush':riverbank||lush>.36?'tree':'cactus'
   if(key==='tree'||key==='cactus'){
    if(d<3.6||y>49)continue
    if(hide){rnd();continue}
    objects.push({x,z,r:key==='tree'?.24:.17,stretch:1})
    anchors.push({x,y:y+.65,z})
   }
  }
  let tint=.69+rnd()*.58
  if(hide)continue
  put(key,x,y,z,w,h,r,a,tint)
  if(key!='grass'&&w>.28)put('sh',x,y+.053,z,w*2.9,1,r*2.9,a)
 }
 for(let {key,x,z,list} of bins.values()){
  let {g,m,range}=types[key],o=new T.InstancedMesh(g,m,list.length)
  list.forEach(([mat,tint],i)=>{o.setMatrixAt(i,mat);o.setColorAt(i,new C(tint,tint,tint))})
  o.castShadow=!['grass','sh','r0'].includes(key);o.receiveShadow=true;o.userData={x,z,range:range+36}
  props.push(o);scene.add(o)
 }
}

