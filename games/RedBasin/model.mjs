import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {height,goals,PI,sin,cos,rnd} from './world.mjs'
const V=T.Vector3,cache=new Map()
export function mat(c,metal=.08,rough=.64){
 if(c.isMaterial)return c
 let k=c+' '+metal+' '+rough
 if(!cache.has(k))cache.set(k,new T.MeshStandardMaterial({color:c,metalness:metal,roughness:rough}))
 return cache.get(k)
}
const graphite=0x222529,dark=0x101418,tire=0x232224,trim=0x414447,chrome=mat(0x94938b,.68,.33),paint=mat(0xffaa12,.27,.31),glass=mat(0x192932,.42,.1),red=0xeb3c18
export function group(p,x=0,y=0,z=0){
 let o=new T.Group();p.add(o);o.position.set(x,y,z);return o
}
function obj(p,g,c,x,y,z){
 let o=new T.Mesh(g,mat(c));p.add(o);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o
}
export function box(p,c,x,y,z,w,h,d,r=0){
 return obj(p,r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z)
}
export function rod(p,c,a,b,r,n=10,r2=r){
 let A=new V(...a),B=new V(...b),o=obj(p,new T.CylinderGeometry(r2,r,A.distanceTo(B),n),c,...A.clone().lerp(B,.5).toArray())
 o.quaternion.setFromUnitVectors(new V(0,1,0),B.sub(A).normalize());return o
}
export function batch(p){
 let groups=new Map()
 p.updateWorldMatrix(true,true)
 let inv=p.matrixWorld.clone().invert()
 p.traverse(o=>{
  if(!o.isMesh)return
  let a=groups.get(o.material)||[]
  a.push((o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()).applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld)))
  groups.set(o.material,a)
 })
 p.clear()
 for(let [m,items] of groups){
  let g=mergeGeometries(items),o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;p.add(o)
 }
}
export function label(p,text,x,y,z,w,h,fg,bg,angle=0){
 let canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
 let c=canvas.getContext('2d');c.fillStyle=bg;c.fillRect(0,0,512,128);c.fillStyle=fg
 c.font='900 91px Arial';c.textAlign='center';c.fillText(text,256,98,476)
 let map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 let o=obj(p,new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map}),x,y,z);o.rotation.y=angle;return o
}
function buildWheel(){
 let o=new T.Group()
 const drum=(c,r,w,x=0,n=40)=>rod(o,c,[x-w/2,0,0],[x+w/2,0,0],r,n)
 drum(tire,.485,.333)
 for(let i of [-1,1]){
  let x=i*.171
  obj(o,new T.TorusGeometry(.375,.079,9,44),tire,x*.78,0,0).rotation.y=PI/2
  drum(dark,.325,.045,x);drum(trim,.279,.053,x);drum(dark,.245,.06,x)
  drum(chrome,.112,.097,x);drum(graphite,.085,.12,x)
  for(let a=0;a<6.28;a+=PI/4){
   box(o,trim,x*1.176,.165*cos(a),.165*sin(a),.041,.155,.066,.012).rotation.x=a
   rod(o,chrome,[i*.21,.089*cos(a),.089*sin(a)],[i*.235,.089*cos(a),.089*sin(a)],.015,6)
  }
  for(let j=0;j<40;j++){
   let a=j*PI/20
   let q=box(o,j%2?0x2c2a29:0x302e2a,.103*i,.484*cos(a),.484*sin(a),.216,.069,.062)
   q.rotation.set(a,.26*i*(j%2?1:-1),0)
   if(j%2===0)box(o,tire,.175*i,.434*cos(a),.434*sin(a),.052,.122,.064).rotation.x=a
  }
 }
 batch(o);return o
}
export function truck(scene){
 let root=group(scene),body=group(root),wheels=[],wheel=buildWheel()
 let lamp=new T.MeshStandardMaterial({color:0xce1406,emissive:0xff1e05,emissiveIntensity:.4})
 box(body,dark,0,.64,0,1.53,.31,4.04,.08)
 box(body,paint,0,1.236,0,1.955,.43,4.38,.11)
 box(body,paint,0,.917,0,1.97,.4,1.68,.04)
 box(body,paint,0,.92,1.995,1.965,.37,.435,.055)
 box(body,paint,0,1.457,-1.525,1.92,.143,1.305,.088)
 box(body,graphite,0,1.54,-1.48,1.12,.04,.88,.025)
 box(body,dark,0,1.813,.688,1.864,.799,2.846,.134)
 box(body,glass,0,1.829,-.734,1.777,.726,.119,.04).rotation.x=.339
 box(body,glass,0,1.815,2.112,1.69,.624,.067,.028)
 box(body,graphite,0,2.221,.633,1.962,.173,3.145,.085)
 box(body,paint,0,2.164,.63,1.934,.081,3.128,.04)
 for(let i of [-1,1]){
  let x=i*.949
  box(body,paint,x*.953,1.814,-.765,.108,.821,.131,.04).rotation.x=.335
  box(body,paint,x*.97,1.816,2.065,.131,.81,.159,.04)
  for(let [z,d] of [[-.11,1.02],[.955,.932],[1.755,.481]]){
   box(body,glass,x*.981,1.828,z,.05,.603,d,.023)
   if(z<1.1){
    box(body,graphite,i*.981,1.23,z+d*.5,.011,.449,.014)
    box(body,dark,i*.996,1.326,z+.309,.058,.059,.226,.018)
   }
  }
  box(body,paint,x,1.48,.662,.071,.082,2.853,.017)
  box(body,graphite,i*.99,1.112,.068,.022,.078,4.05)
  box(body,trim,i*1.037,.65,0,.204,.11,1.673,.03)
  box(body,dark,i*1.063,.72,1.963,.329,.664,.045).rotation.x=-.12
  rod(body,dark,[x,1.54,-.633],[i*1.171,1.708,-.681],.038)
  box(body,graphite,i*1.149,1.758,-.681,.248,.216,.135,.051)
  box(body,chrome,i*1.149,1.758,-.609,.2,.161,.012)
  label(body,'RANGE  //  07',i*.99,1.236,-.14,.689,.143,'#131516','#ffaa12',i*PI/2)
  for(let z of [-1.363,1.363]){
   for(let j=-3;j<=3;j++){
    let a=j*.433
    box(body,graphite,i*.974,.602+cos(a)*.648,z+sin(a)*.648,.325,.152,.342,.038).rotation.x=a
   }
   box(body,dark,i*.788,.862,z,.193,.589,1.141,.122)
  }
  box(body,dark,i*.82,1.194,2.193,.253,.481,.114,.043)
  box(body,lamp,i*.82,1.262,2.258,.186,.212,.045,.022)
  box(body,0xf2b149,i*.82,1.098,2.258,.186,.068,.04)
  box(body,0xf3ead1,i*.82,1.006,2.258,.186,.059,.04)
  box(body,dark,i*.69,1.266,-2.178,.468,.374,.137,.057)
  rod(body,chrome,[i*.69,1.266,-2.25],[i*.69,1.266,-2.28],.151,28)
  rod(body,0xfff4ca,[i*.69,1.266,-2.28],[i*.69,1.266,-2.29],.116,28)
  for(let j of [-1,1]){
   box(body,red,i*.623,.655,2.269*j,.11,.157,.164,.043)
   box(body,dark,i*.65,2.318,.62+j*.987,.129,.135,.175)
  }
 }
 for(let j of [-1,1])box(body,graphite,0,.794,j*2.194,2.072,.258,.302,.066)
 box(body,dark,0,1.2,-2.194,1.02,.39,.084)
 for(let i=-4;i<=4;i++)box(body,trim,i*.103,1.207,-2.235,.042,.33,.04)
 box(body,trim,0,.804,-2.37,.623,.241,.196,.045)
 rod(body,chrome,[-.238,.814,-2.477],[.24,.814,-2.477],.036)
 let spare=wheel.clone();spare.rotation.y=PI/2;spare.position.set(.179,1.433,2.394);body.add(spare)
 box(body,graphite,-.507,1.287,2.29,.393,.685,.201,.04)
 box(body,red,-.507,1.328,2.345,.335,.584,.201,.048)
 for(let a of [-.53,.53])box(body,0xba2b16,-.507,1.336,2.445,.041,.47,.021).rotation.z=a
 box(body,dark,-.507,1.615,2.334,.146,.075,.126)
 label(body,'RB • 702',-.244,.796,2.351,.521,.144,'#191612','#ffcd55')
 box(body,graphite,0,2.39,.638,1.81,.086,2.744,.036)
 for(let i of [-1,1]){
  for(let z of [-.644,.026,.7,1.338,1.957])rod(body,dark,[i*.88,2.4,z],[i*.88,2.571,z],.021)
  rod(body,trim,[i*.88,2.576,-.697],[i*.88,2.576,1.994],.029)
  rod(body,trim,[-.88,2.576,.648+i*1.345],[.88,2.576,.648+i*1.345],.029)
 }
 box(body,graphite,0,2.471,-.747,1.561,.141,.126,.031)
 for(let j=-9;j<=9;j++)box(body,0xf3f4df,j*.078,2.473,-.817,.059,.082,.02)
 for(let [x,z,w,d,c] of [[.305,.283,.972,1.366,0x505843],[-.474,.283,.501,1.366,0x7e724e],[.004,1.425,1.482,.752,0x394146]]){
  box(body,c,x,2.605,z,w,.367,d,.06);box(body,c,x,2.777,z,w+.018,.085,d+.016,.03)
  for(let s of [-1,1])box(body,dark,x+w*.312*s,2.633,z,.05,.418,d+.038,.019)
 }
 for(let s of [-1,1]){
  box(body,0xf04812,.883*s,2.566,.868,.078,.308,1.699,.032)
  for(let j=0;j<14;j++)box(body,0xca3611,.931*s,2.56,.123+j*.114,.03,.19,.036)
 }
 rod(body,graphite,[.815,1.387,2.155],[.815,3.396,2.465],.014,7,.007)
 box(body,red,.814,3.35,2.461,.027,.171,.027)
 batch(body)
 for(let z of [-1.363,1.363])for(let i of [-1,1]){
  let pivot=group(root,i*.991,.516,z),w=wheel.clone();pivot.add(w);wheels.push({pivot,w,i,z})
 }
 return {root,body,wheels,lamp}
}
export function sites(scene){
 let flags=[]
 for(let j=0;j<goals.length;j++){
  let [x,z]=goals[j];x+=3.1;if(!j)z-=2.6
  let g=group(scene,x,height(x,z),z),c=j>4?0x42cbaa:0xff5416
  for(let i=0;i<3;i++){
   let a=i*PI*2/3
   rod(g,chrome,[sin(a)*.697,-.35,cos(a)*.697],[0,1.71,0],.041)
  }
  rod(g,trim,[0,0,0],[0,4.826,0],.034)
  box(g,graphite,0,1.759,0,.523,.499,.42,.039)
  box(g,c,0,1.839,.219,.442,.151,.025)
  box(g,0x34465b,0,2.419,0,1.25,.072,.775).rotation.x=.46
  box(g,c,-.142,.433,.546,.815,.494,.61,.049)
  batch(g)
  let flag=group(g,0,4.773,0)
  box(flag,c,.672,-.378,0,1.337,.77,.022)
  label(flag,'0'+(j+1),.67,-.386,.014,.79,.425,'white',j>4?'#42cbaa':'#ff5416')
  flags.push(flag)
 }
 for(let x of [-94,-80,176,190,-208,-194])for(let z=36;z<92;z+=7){
  let y=height(x,z)
  if(y>1.7)continue
  rod(scene,0xeee7cf,[x,y-.12,z],[x,1.4,z],.063);rod(scene,red,[x,1.4,z],[x,1.69,z],.066)
 }
 return flags
}

// Field camps and instruments
export function equipment(scene){
 let moving=[]
 const base=(x,z)=>group(scene,x,height(x,z),z)
 function tent(x,z,c){
  let t=base(x,z)
  for(let i of [-1,1]){
   box(t,c,i*.862,.89,0,.103,2.672,3.328).rotation.z=i*.725
   for(let j of [-1,1]){
    rod(t,trim,[0,1.977,j*1.75],[i*1.799,-.092,j*1.75],.037)
    rod(t,0xe9ceae,[i*.887,.966,j*1.73],[i*2.53,-.19,j*2.22],.015)
   }
   box(t,0x675339,.91*i,-.31,0,1.84,.608,3.294)
  }
  for(let i=0;i<12;i++){
   let w=3.342-i*.274
   box(t,i<7?0x282822:c,0,i*.166,1.616,w,.177,.043)
   box(t,c,0,i*.166,-1.616,w,.177,.043)
  }
  rod(t,chrome,[0,1.963,-1.857],[0,1.963,1.857],.043)
  batch(t)
 }
 tent(-8,213,0xcc7927);tent(-9,219,0x979166);tent(230,-42,0xb48b47)
 for(let [x,z] of [[-5,213],[-6,223],[230,-39],[7,127],[48,-142],[198,-242]]){
  let g=base(x,z)
  for(let i=0;i<4;i++){
   let u=i%2*.874,y=.209+Math.floor(i/2)*.482
   box(g,i===3?0xb6622c:0x61654c,u,y,0,.849,.483,.62,.032)
   for(let a of [-.257,.257])box(g,graphite,u+a,y,0,.044,.494,.641)
  }
  batch(g)
 }
 let g=base(8,123)
 rod(g,chrome,[0,-.6,0],[0,6.01,0],.057)
 for(let j=0;j<7;j++)rod(g,j%2?0xf9f1d8:0xf94810,[j*.36,5.95-j*.049,0],[(j+1)*.36,5.95-(j+1)*.049,0],.398-j*.036,16,.362-j*.036)
 batch(g)
 let mast=base(211,-247)
 for(let i=0;i<4;i++){
  let a=i*PI/2+.785
  let point=(j,h)=>[cos(j)*(1.5-h*.071),h,sin(j)*(1.5-h*.071)]
  for(let j=0;j<7;j++){
   let color=j%2?0xf7ede0:0xc43b19,y=j*2
   rod(mast,color,point(a,y),point(a,y+2),.094)
   rod(mast,color,point(a,y),point(a+PI/2,y),.062)
   rod(mast,color,point(a,y),point(a+PI/2,y+2),.059)
  }
 }
 box(mast,trim,0,14,0,1.6,.25,1.6)
 rod(mast,graphite,[0,14,0],[0,17,0],.089)
 for(let i of [1,-1]){
  let o=obj(mast,new T.SphereGeometry(1.19,24,14,0,2*PI,0,1.26),0xf1e9d2,i*.76,11.59,0)
  o.scale.y=.36;o.rotation.z=PI*.55*i
 }
 batch(mast)
 let g2=base(-232,177)
 for(let i=0;i<3;i++)obj(g2,new T.TorusGeometry(.24+i*.24,.047,8,32),0xf1ce80,0,1.65,.806)
 box(g2,0x904b34,0,1,0,3.86,3.26,1.6,.26)
 batch(g2)
 for(let j=0;j<31;j++){
  let a=j*2.4,r=3+j%6,x=177+sin(a)*r,z=129+cos(a)*r
  let o=rod(scene,0xe9e3cb,[x,height(x,z)-.11,z],[x+sin(a)*.2,height(x,z)+.2+j%5*.097,z+cos(a)*.2],.19,5,.04)
 }
}
export function weatherCar(car,tex){
 let level={value:0},copy=new Map()
 car.root.traverse(o=>{
  if(!o.isMesh)return
  if(!copy.has(o.material)){
   let m=o.material.clone()
   if(o.material===car.lamp)car.lamp=m
   m.onBeforeCompile=s=>{
    s.uniforms.dirt={value:tex.rock};s.uniforms.mud=level
    s.vertexShader='varying vec3 vLocal;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLocal=position;')
    s.fragmentShader='varying vec3 vLocal;uniform float mud;uniform sampler2D dirt;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 p=vec2(vLocal.x+vLocal.z,vLocal.y);
     float a=texture2D(dirt,p*.65).r;
     float b=texture2D(dirt,p*3.8).r;
     float mask=clamp((.67+a*1.1+b*.86-vLocal.y)*1.38,0.,1.);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.147,.067)*(a+b),mask*clamp(mud*(.43+smoothstep(.37,.63,b)),.018,.78));
    `)
   }
   copy.set(o.material,m)
  }
  o.material=copy.get(o.material)
 })
 return level
}
