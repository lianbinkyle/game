import {T,group,mesh,mat,box,orb,cyl,tube,ring,bake,geometry,instances,PI,TAU,sin,cos,abs,V,clamp,lerp,plain,wind,clock,rng,road,slope,path,height,smooth,min,max,floor,hypot,pos} from './lib.js'

export function sky(scene){
 // The sky is a procedural directional field. Curl the paint coordinates around cloud vortices.
 const m=new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{time:clock},
  vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`
  varying vec3 ray;uniform float time;
  float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);}
  vec2 spin(vec2 p,vec2 center,float rad,float amount){
    vec2 d=p-center;float a=amount*exp(-dot(d,d)/(rad*rad));
    return center+mat2(cos(a),sin(a),-sin(a),cos(a))*d;
  }
  void main(){
    vec3 r=normalize(ray);
    float h=r.y;
    vec2 p=vec2(atan(r.x,-r.z),asin(h));
    if(p.x>2.82)p.x=2.82+.18*sin((p.x-2.82)*5.);
    if(p.x< -2.82)p.x=-2.82-.18*sin((-p.x-2.82)*5.);
    vec2 q=p+vec2(.019*sin(.16*time),.015*sin(p.x*9.+time*.31));
    q=spin(q,vec2(.245,.14),.16,6.4);
    q=spin(q,vec2(-.45,.24),.18,-4.6);
    q=spin(q,vec2(.94,.31),.19,-4.7);
    q=spin(q,vec2(1.89,.25),.24,4.1);
    q=spin(q,vec2(-1.46,.35),.29,5.8);
    q=spin(q,vec2(-2.44,.22),.21,-5.);
    q.y+=.034*sin(q.x*7.)+.034*noise(q*9.);
    float v=noise(q*vec2(4.,20.))*.62+noise(q*vec2(7.,46.))*.31+.19*noise(q*vec2(18.,112.));
    float b=noise(q*vec2(57.,475.)),k=noise(q*vec2(19.,173.));
    vec3 col=mix(vec3(.97,.91,.72),vec3(.20,.69,.97),smoothstep(-.03,.195,h));
    col=mix(col,vec3(.026,.169,.641),smoothstep(.035,.36,h));
    float cloud=smoothstep(.34,.83,v+k*.04-.085)*smoothstep(.022,.14,h);
    col=mix(col,vec3(.93,.985,1.),cloud*cloud);
    col+=((b-.5)*.118+(k-.5)*.146)*smoothstep(.01,.15,h);
    vec2 sol=vec2(.652,.166);
    float d=distance(p,sol),a=atan(p.y-sol.y,p.x-sol.x);
    col=mix(col,vec3(1.,.91,.51),.7*exp(-8.*d));
    float line=noise(vec2(a*6.,d*450.));
    col+=vec3(1.,.72,.13)*(.29*exp(-11.*d)*(1.2+cos(d*210.+line*3.)));
    col=mix(col,vec3(1.,.98,.72),1.-smoothstep(.047,.051,d));
    col=mix(col,vec3(.25,.56,.9),smoothstep(2.82,3.,abs(p.x))*smoothstep(.01,.16,h));
    gl_FragColor=vec4(col,1.);
  }`})
 const dome=mesh(scene,new T.SphereGeometry(640,48,24),m);dome.castShadow=dome.receiveShadow=false;dome.renderOrder=-500
 return dome
}
export function lights(scene){
 scene.fog=new T.FogExp2(0xffebca,.00665)
 const hemi=new T.HemisphereLight(0xfff5ff,0x9985d4,1.32)
 const sun=new T.DirectionalLight(0xffedc4,3.12)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00025;sun.shadow.normalBias=.018
 Object.assign(sun.shadow.camera,{left:-32,right:32,bottom:-32,top:32,near:.5,far:161})
 sun.shadow.camera.updateProjectionMatrix()
 scene.add(hemi,sun,sun.target)
 const fill=new T.DirectionalLight(0xffebc3,.58);fill.position.set(-3,6,7);scene.add(fill)
 const day=new T.Color(0xfff6ff),dusk=new T.Color(0xc0a6ef),fog=new T.Color(0xffebca),haze=new T.Color(0xffd79d)
 return (x,s)=>{
  const n=smooth(10,19,road(s)-x)
  scene.fog.color.lerpColors(fog,haze,n);scene.fog.density=.00665+.009*n
  hemi.color.lerpColors(day,dusk,n)
  const ax=Math.round(x*4)*.25,az=-Math.round(s*4)*.25
  sun.position.set(ax+48,31,az-24);sun.target.position.set(ax,0,az)
 }
}
function groundMat(){
 const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 m.onBeforeCompile=sh=>{
  sh.vertexShader='varying vec3 soil;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsoil=position;')
  sh.fragmentShader=`varying vec3 soil;
  float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float bristle(vec2 p){vec2 q=floor(p);vec2 a=fract(p);float h=hash12(q);return h*mix(.68,1.,smoothstep(.08,.13,a.x))*(.72+.28*sin(3.14*a.y));}
  `+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 u=soil.xz;u.x+=.3*sin(u.y*.82+u.x*.51);
   float d=length(vViewPosition);
   float fleck=bristle(u*vec2(7.,1.6))-.36;
   float rind=bristle(u*vec2(43.,6.3))-.35;
   diffuseColor.rgb*=1.+(.31*fleck+.27*rind)*(1.-smoothstep(5.,60.,d));`).replace('#include <opaque_fragment>',`
   float shade=1.-smoothstep(.29,.64,dot(outgoingLight,vec3(.39,.49,.12)));
   float ochre=smoothstep(.17,.51,diffuseColor.r-diffuseColor.b);
   outgoingLight=mix(outgoingLight,outgoingLight*vec3(.71,.78,1.05)+vec3(.038,.026,.128),ochre*shade*.89);
   #include <opaque_fragment>`)
 }
 return m
}
const earth=groundMat()
function surface(parent,begin,end){
 let verts=[],idx=[],col=[],rand=rng(55+begin*11)
 const high=new T.Color(0x91a348),low=new T.Color(0x637634),amber=new T.Color(0xdc8424),under=new T.Color(0xb56822)
 const color=new T.Color()
 function add(x,s,c,lift=0,noise=.1){
  verts.push(x,height(x,s)+lift,-s)
  let l=1+noise*(rand()-.5);col.push(c.r*l,c.g*l,c.b*l)
 }
 function quad(i,n){idx.push(i-n-1,i-n,i,i-n-1,i,i-1)}
 function push(){let o=mesh(parent,geometry(verts,col,idx),earth);o.castShadow=false;verts=[];col=[];idx=[]}
 let n=141
 for(let s=begin;s<=end;s++)for(let i=0;i<n;i++){
  let x=i*2-120,a=x-road(s)
  color.lerpColors(low,high,.5+.24*cos(x*.63)+.26*sin(s*.42))
  if(a<0)color.lerp(new T.Color().lerpColors(amber,under,.5+.5*sin(s*.3+x*.67)),smooth(8,16,-a))
  add(x,s,color,0,.32)
  if(i&&s>begin)quad(verts.length/3-1,n)
 }
 push()
 // Strips follow the exact elevation sampled by the wheels.
 function strip(from,to,fn,offsets,tones,lift){
  let colors=tones.map(t=>new T.Color(t))
  for(let i=0;i<offsets.length-1;i++){
   for(let s=from;s<=to;s+=.5){
    for(let j=0;j<2;j++)add(fn(s,offsets[i+j]),s,colors[i],lift,.095)
    if(s>from)quad(verts.length/3-1,2)
   }
  }
 }
 const center=(s,q)=>road(s)+q
 strip(begin,end,center,[-5.75,-5.18,-5,-4.81,-4.69,-2.5,0,2.5,4.69,4.81,5,5.18,5.75],
  [0xc0a054,0xe6bc6d,0x4f5368,0xffedb4,0x526389,0x5f7090,0x5f7090,0x606881,0xffedb4,0x4f5368,0xe6bc6d,0xc0a054],.046)
 for(let s=begin;s<end;s+=8)strip(s,s+3,center,[-.077,.077],[0xffecae],.061)
 strip(begin,end,(s,q)=>path(s)+q*(1+.086*sin(s*1.44)),[-2.31,-1.85,-.7,.6,1.85,2.31],[0xc68430,0xe5aa50,0xf3bf6f,0xe5a449,0xbc7027],.067)
 push()
}
// Geometric petals and folded leaves. Farther patches use a simpler solid flower.
function sunflower(detail){
 const xyz=[],rgb=[],tri=[],colors={}
 function point(x,y,z,tone){
  xyz.push(x,y,z);let c=colors[tone]??=new T.Color(tone);rgb.push(c.r,c.g,c.b)
  return xyz.length/3-1
 }
 const tr=(...v)=>tri.push(...v)
 if(!detail){
  let b=point(-.034,0,0,0x324f1a)
  point(.038,0,.012,0x456a13);point(0,1.46,0,0x588422);tr(b,b+1,b+2)
  point(-.34,1.1,.081,0x647f15);point(.36,1.23,0,0x7b8d22);tr(b,b+3,b+4)
  let center=point(0,1.43,.06,0x3b1204)
  for(let i=0;i<10;i++){
   let a=i*TAU/10
   let k=point(.321*cos(a),1.43+.298*sin(a),-.107*sin(a),i%2?0xffe128:0xffbf00)
   tr(center,k,center+1+(i+1)%10)
  }
  return geometry(xyz,rgb,tri)
 }
 let n=5
 for(let i=0;i<n;i++){
  let a=i*TAU/n,b=(i+1)*TAU/n
  let k=point(.023*cos(a),0,.023*sin(a),0x294520)
  point(.023*cos(b),0,.023*sin(b),0x436922)
  point(.021*cos(b),1.39,.021*sin(b),0x678a1d)
  point(.021*cos(a),1.39,.021*sin(a),0x799d23);tr(k,k+1,k+2,k,k+2,k+3)
 }
 for(let i=0;i<(detail?6:2);i++){
  let a=i*2.35,y=1.16-i*(detail?.155:.41),w=.39-i*.019
  let leaf=(r,q,dy,t)=>point(r*cos(a)+q*sin(a),y+dy,r*sin(a)-q*cos(a),t)
  let k=leaf(0,0,0,0x48691a)
  leaf(.22,.141,.051,0x51741b);leaf(w,0,-.024,0x77961a);leaf(.185,-.134,.072,0x446a24)
  leaf(.226,0,.129,0x96ab2e);tr(k,k+1,k+4,k+4,k+1,k+2,k+4,k+2,k+3,k+4,k+3,k)
 }
 const head=(r,a,h,c)=>point(r*cos(a),1.43+r*sin(a)*.929+h*.37,h*.929-r*sin(a)*.37,c)
 for(let i=0,n=detail?17:9;i<n;i++){
  let a=i*TAU/n,b=(i+1)*TAU/n,d=TAU/n,tip=i%2?0xffdd0b:0xffc20e
  let k=head(.13,a,.031,0x742f09);head(.13,b,.031,0x8c4109);head(0,0,.074,0x371818)
  tr(k,k+1,k+2)
  if(detail){
   head(.24,a-d*.25,.056,tip);head(.307-i%3*.011,a+d*.4,.018,0xffe747);head(.249,b+d*.21,.044,tip);head(.217,a+d*.46,.085,0xffc500)
   tr(k,k+3,k+6,k+6,k+3,k+4,k+6,k+4,k+5,k+6,k+5,k+1,k,k+6,k+1)
   let j=head(.116,a,.072,0x431704);head(.116,b,.072,0x59240a);head(0,0,.1,0x2a0e0a);tr(j,j+1,j+2)
   head(.132,b,-.017,0x5b791b);head(.132,a,-.017,0x63811f);head(0,0,-.055,0x537118)
   tr(j+3,j+4,j+5,k,k+1,j+3,k,j+3,j+4)
  }else{
   head(.267,a-.12,.013,0xffd318);head(.284,b+.05,.011,0xffe638)
   tr(k,k+3,k+4,k,k+4,k+1)
  }
 }
 return geometry(xyz,rgb,tri)
}
const flowerMat=wind(.034,1.6),treeMat=wind(.0047,10)
function tree(i,lod=false){
 const g=group(),rand=rng(i*888+91),white=i%2===0
 const bark=white?0xeec895:0x643539
 const t=V((rand()-.5)*1.1,7.62+rand()*1.8,0),foot=V()
 tube(g,bark,foot,t,.226,.071,8)
 tube(g,0x432337,foot,t.clone().multiplyScalar(.105),.312,.211,8)
 if(!lod)for(let j=0;j<14;j++){
  let p=t.clone().multiplyScalar(.06+.054*j)
  cyl(g,white?0x754139:0x402038,p.x,p.y,p.z,.226-j*.01,.23-j*.01,.033+.113*rand(),7).rotation.z=(rand()-.5)*.62
 }
 const tones=[0xed6511,0xffb216,0xe1510e,0xffcd2e,0xe6840a,0xf29c20]
 for(let a=0;a<7;a++){
  let dir=2.4*a+i,p=t.clone().multiplyScalar(.35+a*.078)
  let q=p.clone().add(V(cos(dir)*1.67,2.45+.5*rand(),sin(dir)*1.6))
  tube(g,bark,p,q,.095,.032,5)
  orb(g,tones[(a+i)%6],q.x,q.y,q.z,1.3+rand(),1.1+.79*rand(),1.32+rand()*.6,0).rotation.y=dir
  if(!lod)for(let j=0;j<5;j++){
   let ang=rand()*TAU
   orb(g,tones[floor(rand()*6)],q.x+cos(ang)*1.26,q.y+rand()*2.6-1.3,q.z+sin(ang)*1.34,.51,.27,.46,0)
  }
 }
 return bake(g).geometry
}
function clump(leaves){
 let xyz=[],rgb=[],rand=rng(leaves?758:66)
 const palette=(leaves?[0xfcd345,0xe4870d,0xc5420e,0xfc7111,0xffc927]:[0x536718,0x7d951e,0xabaa32,0xe6c12a]).map(c=>new T.Color(c))
 for(let i=0;i<22;i++){
  let x=rand()*1.8-.9,z=rand()*1.8-.9,h=rand()*.26+.08,w=rand()*.08+.027
  let y=leaves?.08+rand()*.031:0
  if(leaves)xyz.push(x,y,z,x+w,y,z+w*1.8,x+h*.61,y+.025,z-w)
  else xyz.push(x,y-.055,z,x+w,y-.055,z,x+h*.27,h,z+w)
  let c=palette[i%palette.length]
  for(let j=0;j<3;j++)rgb.push(c.r,c.g,c.b)
 }
 return geometry(xyz,rgb)
}
export function countryside(scene){
 const near=sunflower(true),far=sunflower(false),trees=[0,1,2,3].map(i=>tree(i)),treeLod=[0,1,2,3].map(i=>tree(i,true)),grass=clump(false),leaves=clump(true)
 const chunks=[],woods=[],groves=[],grassMat=wind(.22,.35)
 for(let a=-96;a<1312;a+=32){
  const g=group(scene),rand=rng(448+a*11)
  surface(g,a,a+32)
  const lawn=[],floorLeaves=[],stems=trees.map(()=>[])
  for(let k=0;k<270;k++){
   let s=a+rand()*32,x=road(s)+(rand()<.51?1:-1)*(6.23+rand()*5.3)
   lawn.push([x,height(x,s),-s,.68+rand(),rand()*TAU])
   s=a+rand()*32;x=path(s)+(rand()-.5)*31
   floorLeaves.push([x,height(x,s),-s,.76+rand()*.75,rand()*TAU])
  }
  instances(g,grass,grassMat,lawn);instances(g,leaves,plain,floorLeaves)
  for(let r=0;r<8;r++)for(let j=0;j<14;j++){
   let s=a+(r+rand()*.77)*4, x=road(s)-11.7-(j+rand()*.97)*4.7
   if(abs(x-path(s))<3.15||abs(s-40*Math.round(s/40))<2.25&&x>path(s))continue
   let scale=.66+.56*rand()
   woods.push({x,s,r:.21*scale,top:9*scale})
   stems[(j+r)%4].push([x,height(x,s)-.14,-s,scale,rand()*6,scale*(.85+.4*rand())])
  }
  const canopy=trees.map((t,i)=>instances(g,t,treeMat,stems[i],true))
  const back=treeLod.map((t,i)=>instances(g,t,treeMat,stems[i]))
  chunks.push({g,s:a+16,canopy,back})
  for(let b=-24;b<96;b+=16){
   const list=[],distant=[]
   for(let i=0;i<20;i++)for(let j=0;j<40;j++){
    let s=a+(j+rand()*.75)*.8,u=b+(i+rand()*.85)*.8
    if(abs(u)<6||u< -11.7||u<0&&abs(s-40*Math.round(s/40))<1.9)continue
    let x=road(s)+u,scale=.65+rand()*.58,yaw=(u<0?.62:-.59)+(rand()-.5)*2.8
    let f=[x,height(x,s)-.06,-s,scale,yaw,scale]
    list.push(f);if(i%2===0||j%2===0)distant.push(f)
   }
   if(!list.length)continue
   let hi=instances(g,near,flowerMat,list,true),lo=instances(g,far,flowerMat,distant)
   groves.push({hi,lo,s:a+16,x:road(a+16)+b+8})
  }
 }
 return {woods,update(x,s){
  for(let c of chunks){
   let dist=abs(c.s-s);c.g.visible=dist<285
   for(let o of c.canopy)if(o){o.visible=dist<38&&x<49;o.castShadow=o.visible}
   for(let o of c.back)if(o)o.visible=dist<128&&(dist>=38||x>=49)
  }
  for(let c of groves){
   let d=hypot(c.x-x,c.s-s)
   c.hi.visible=d<32;c.lo.visible=d>=32&&d<118
  }
 }}
}