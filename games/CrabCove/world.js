import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const scene=new T.Scene, camera=new T.PerspectiveCamera(39,1,.1,180)
export const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
document.body.append(renderer.domElement)
const {sin,cos,PI,pow,abs}=Math, tau=PI*2,V=(...a)=>new T.Vector3(...a)
let seed=721
function r(a=0,b=1){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296}
const pick=a=>a[Math.floor(r(0,a.length))]
const mats=new Map(),geos=new Map()
function mat(c){
 if(c.isMaterial)return c
 if(!mats.has(c))mats.set(c,new T.MeshLambertMaterial({color:c,flatShading:true}))
 return mats.get(c)
}
function geo(k,fn){if(!geos.has(k))geos.set(k,fn());return geos.get(k)}
function at(o,p,x,y,z){p.add(o);o.position.set(x,y,z);return o}
function group(p,x=0,y=0,z=0){return at(new T.Group(),p,x,y,z)}
function mesh(p,g,c,x,y,z){
 const o=new T.Mesh(g,mat(c));o.castShadow=o.receiveShadow=true;return at(o,p,x,y,z)
}
const box=(p,c,x,y,z,w,h,d,b=0)=>{
 const o=mesh(p,b?geo([w,h,d,b].join(),()=>new RoundedBoxGeometry(w,h,d,1,b)):geo('cube',()=>new T.BoxGeometry()),c,x,y,z)
 if(!b)o.scale.set(w,h,d)
 return o
}
function ball(p,c,x,y,z,a,b=a,d=a,n=1){
 const o=mesh(p,geo('s'+n,()=>new T.DodecahedronGeometry(1,n)),c,x,y,z);o.scale.set(a,b,d);return o
}
function cyl(p,c,x,y,z,a,h,b=a,n=12){
 const o=mesh(p,geo('c'+[b/a,n],()=>new T.CylinderGeometry(1,b/a,1,n)),c,x,y,z);o.scale.set(a,h,a);return o
}
function bar(p,c,from,to,w,d=0,b=0){
 const a=V(...from),v=V(...to).sub(a),m=a.addScaledVector(v,.5)
 const o=d?box(p,c,...m.toArray(),w,v.length(),d,b):cyl(p,c,...m.toArray(),w,v.length(),w,8)
 o.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return o
}
function cord(p,c,pts,size=.028){
 return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>V(...a))),pts.length*4,size,6,false),c,0,0,0)
}
function ring(p,c,x,y,z,a,b,flat=false){
 let m=mesh(p,geo('r'+[a,b],()=>new T.TorusGeometry(a,b,7,28)),c,x,y,z)
 if(flat)m.rotation.x=PI/2
 return m
}
const batch=new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
function merge(p,shade=true){
 const list=[],remove=[]
 p.updateWorldMatrix(true,true)
 const inv=p.matrixWorld.clone().invert()
 p.traverse(o=>{
 if(!o.isMesh||!o.material.isMeshLambertMaterial||o.material.vertexColors)return
 const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
 g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,o.matrixWorld))
 let colors=new Float32Array(g.attributes.position.count*3)
 for(let i=0;i<colors.length;i+=3)o.material.color.toArray(colors,i)
 g.setAttribute('color',new T.BufferAttribute(colors,3))
 g.deleteAttribute('uv');list.push(g);remove.push(o)
 })
 for(const o of remove)o.removeFromParent()
 if(list.length){let o=mesh(p,mergeGeometries(list),batch,0,0,0);o.castShadow=o.receiveShadow=shade}
 return p
}
const dusk={value:0}
const sky=new T.Mesh(new T.SphereGeometry(135,48,32),new T.ShaderMaterial({uniforms:{dusk},side:T.BackSide,depthWrite:false,vertexShader:`
varying vec3 dir;
void main(){dir=position-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,fragmentShader:`
varying vec3 dir;
uniform float dusk;
void main(){float y=normalize(dir).y;vec3 c=mix(vec3(1.,.964,.79),vec3(.54,.867,.993),smoothstep(-.04,.085,y));c=mix(c,vec3(.096,.57,.977),smoothstep(-.057,.115,y));vec3 evening=mix(vec3(1.,.687,.369),vec3(.588,.396,.802),smoothstep(-.043,.175,y));c=mix(c,evening,dusk);gl_FragColor=vec4(c,1.);}`}))
scene.add(sky)
scene.fog=new T.FogExp2(0xfff3cf,.013)
const sun=at(new T.DirectionalLight(0xffe5ba,2.49),scene,6,10,5)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-10,right:10,top:9,bottom:-9,near:.1,far:32})
sun.shadow.normalBias=.024;sun.shadow.bias=-.00026;sun.shadow.radius=2
const hemi=new T.HemisphereLight(0xfff9f2,0xc4d7ff,1.59);scene.add(hemi)
scene.add(at(new T.DirectionalLight(0xffddad,1.05),scene,-5,5,-6))
const seaMat=new T.ShaderMaterial({uniforms:{dusk,time:{value:0}},vertexShader:`
varying vec3 w;
void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:`
varying vec3 w;
uniform float time;uniform float dusk;
float hash(vec2 p){vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float n(vec2 p){
vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
 vec2 p=w.xz;float t=time;float dist=distance(w,cameraPosition)-max(0.,length(cameraPosition)-17.23);
 float ripple=n(p*vec2(1.3,4.)+t*.36)+.45*n(p*vec2(2.4,9.)-t*.56);
 float sun=n(p*.42+vec2(t*.12,0.))*.45+.52+.12*sin(p.y*1.2+t*.23)+ripple*.08;
 vec3 deep=vec3(.026,.528,.751),shoal=vec3(.077,.846,.815);
 vec3 c=mix(deep,shoal,sun*(1.-smoothstep(13.,28.,dist)));
 c+=.024*floor(ripple*3.)-.059;
 float shade=smoothstep(-1.,.18,max(p.x+.8,p.y-2.1)+.45*ripple);
 c=mix(vec3(.018,.32,.48)+ripple*.06,c,shade);
 float edge=length(max(vec2(0.),abs(p+vec2(4.8,0.))-vec2(4.65,3.12)));
 float iris=sin(edge*15.-t*2.+ripple*6.);
 c+=vec3(.34,.25,.22)*smoothstep(.87,.99,iris)*(1.-smoothstep(.1,1.,edge))+.14*(1.-smoothstep(.03,.7,edge));
 vec2 q=p*vec2(1.4,2.6);
 float caustic=abs(n(q*.8+t*.24)+n(q*1.12-t*.24)-1.);
 c+=vec3(.135,.104,.075)*(1.-smoothstep(.0,.09,caustic))*(1.-smoothstep(11.,19.,dist))*.65;
 float f=n(p*vec2(1.5,12.)+vec2(0.,t*.58)+ripple*.68);
 c+=vec3(.16,.135,.095)*smoothstep(.73,.81,f);
 c+=.48*smoothstep(1.91,2.025,f+ripple);
 c=mix(c,vec3(.58,.854,.9),smoothstep(20.,87.,dist));
 float beacon=abs(normalize(w-cameraPosition).x-.017);
 float glint=(1.-smoothstep(.015,.135,beacon))*smoothstep(.5,1.,ripple)*smoothstep(16.,24.,dist);
 c=mix(c,mix(c*vec3(.836,.48,.84)+vec3(.166,.002,.12),vec3(1.,.67,.36),glint),dusk);
 c=mix(c,vec3(1.,.722,.621),dusk*smoothstep(19.,60.,dist)*.816);
 gl_FragColor=vec4(c,1.);}`})
let ocean=new T.Mesh(new T.PlaneGeometry(240,240),seaMat);ocean.rotation.x=-PI/2;scene.add(ocean)
const cream=0xfff2c3,white=0xfffceb,red=0xf33c25,iron=0x344251,black=0x251c28,rope=0xe8aa59,gold=0xffb11c,wood=0xaf5526,bark=0x68321e,teak=0xe08739,dark=0x472639,teal=0x128e95
const cloudMat=new T.MeshBasicMaterial({color:0xfffdf2})
const isles=group(scene)
function isle(x,z,s,beacon=false){
 let p=group(isles,x,0,z);p.scale.setScalar(s)
 ball(p,0xffdc93,0,-.23,0,5.3,.73,2.7)
 ball(p,0x8abb54,0,.13,-.25,4.72,.96,2.3)
 for(let i=0;i<16;i++){
 let a=r(-4,4),b=r(-1.6,.8)
 ball(p,pick([0x458f69,0x68ae52,0x98c547]),a,.55,b,r(.55,1.22),r(.6,1.33),1,0)
 if(beacon&&abs(a)<1.5)continue
 let tree=group(p,a,.76,b);tree.scale.setScalar(r(.38,1.08))
 cyl(tree,wood,0,.6,0,.11,1.2)
 for(let j=0;j<3;j++)cyl(tree,pick([0x19816b,0x327e63,0x40965e]),0,1.08+j*.54,0,.024,1.6,.88-j*.135,7)
 }
 for(let i=0;i<9;i++)ball(p,0x668488,r(-6,6),0,r(1.3,2.4),r(.3,1.2),r(.27,.84),.69,0)
 if(beacon){
 let l=group(p,0,1.02,1)
 for(let i=0;i<4;i++)cyl(l,i%2?red:white,0,.53+i*1.01,0,.9-i*.1,1.02,1-i*.1)
 cyl(l,iron,0,4.05,0,1,.2)
 cyl(l,gold,0,4.6,0,.54,1)
 for(let j=0;j<8;j++)cyl(l,iron,.55*cos(j*PI/4),4.6,.55*sin(j*PI/4),.05,1)
 cyl(l,red,0,5.36,0,.12,.65,.91)
 cyl(l,iron,0,5.9,0,.042,.6)
 for(let i=0;i<3;i++)box(l,iron,0,1.2+i,.88-i*.1,.22,.38,.08)
 }
}
isle(9.7,-30,1.04,true);isle(-25,-30,1.65);isle(-12,-46,1.2);isle(28,-40,2.2)
for(let i=-7;i<6;i++)ball(isles,0x6bb6cc,i*12,-2,-65,11,r(4,9),10,0)
for(let i=0;i<12;i++){
 let x=r(-62,40),z=r(-50,-33),y=r(4.8,10.2)
 for(let j=0;j<5;j++)ball(isles,cloudMat,x+r(-4,4),y,z,r(1.5,3.7),r(.61,1.82),2)
}
merge(isles,false)
const boats=[]
function sailboat(x,z,s){
 let p=group(scene,x,0,z);p.scale.setScalar(s);boats.push(p)
 cyl(p,bark,0,.23,0,1.12,.47,.74,8).scale.z*=.41
 box(p,cream,0,.42,0,2.2,.13,.68)
 cyl(p,bark,0,1.51,0,.036,2.36)
 for(let i of [-1,1]){
 let shape=new T.Shape();shape.moveTo(.08*i,.68);shape.lineTo(i,.72);shape.lineTo(.08*i,i<0?2.52:2.1)
 let o=mesh(p,new T.ShapeGeometry(shape),i<0?cream:0xff7643,0,0,0);o.material.side=T.DoubleSide
 }
 merge(p,false);batch.side=T.DoubleSide
}
sailboat(1.7,-16,.64);sailboat(9,-9,.68);sailboat(-13,-12,.67)
const birds=[]
for(let j=0;j<6;j++){
 let p=group(scene);birds.push(p)
 for(let i of [-1,1]){let wing=group(p);bar(wing,0x395167,[0,0,0],[.26*i,.11,0],.035);bar(wing,0x395167,[.26*i,.11,0],[.52*i,.06,0],.024);merge(wing,false)}
}

const pier=group(scene)
const planks=[0xd28343,0xd9944a,0xe7a04d,0xc47439,0xe7964a]
function post(p,x,z,h=1.6){
 cyl(p,bark,x,h/2-.24,z,.19,h+.48,.218,10)
 cyl(p,0xf1ae5d,x,h+.015,z,.188,.034,.19)
 ring(p,wood,x,h+.034,z,.12,.009,true)
 for(let j=0;j<3;j++)ring(p,rope,x,h-.18-j*.072,z,.194,.044,true)
 cyl(p,iron,x,.67,z,.22,.11)
 ring(p,0xb1f9e6,x,.023,z,.29,.02,true)
}
for(let i=0;i<20;i++){
 let z=i*.32-3.04,cut=r(-6,-2.3)
 for(let [a,b] of [[-10,cut],[cut+.015,r(-.08,.06)]]){
 let y=r(.80,.832)
 box(pier,pick(planks),(a+b)/2,y,z,b-a,.205,.317,.025)
 for(let j=0;j<4;j++){
 let l=r(.18,.8)
 box(pier,pick([0xbc6935,0xf3af5f]),r(a+l*.5,b-l*.5),y+.103,z+r(-.135,.135),l,.003,r(.005,.019)).rotation.y=r(-.015,.015)
 }
 for(let x of [a+.13,b-.13])cyl(pier,bark,x,y+.106,z,.023,.013)
 }
}
for(let i=0;i<4;i++){
 let x=-i*2.96-.22
 box(pier,wood,x,.58,0,.32,.33,6.43,.04)
 post(pier,x,3.03,i===0?1.44:1.61);post(pier,x,-3.06)
 if(i>0&&i!=2)cord(pier,rope,[[x,1.46,3.05],[x+1.47,i==1?.99:1.16,3.27],[x+2.96,i==1?1.26:1.46,3.05]],.052)
}
box(pier,bark,-4.95,.47,3.05,9.82,.34,.25,.035)
post(pier,-.14,-.41,1.51)
cord(pier,rope,[[-.15,1.35,-.41],[-.06,1.09,-1.56],[-.2,1.41,-3]],.048)
function buoy(p,x,y,z,s){
 let a=group(p,x,y,z);a.scale.setScalar(s)
 ring(a,rope,0,0,-.04,.63,.029)
 ring(a,white,0,0,0,.446,.138)
 for(let i=0;i<4;i++){
 let b=mesh(a,new T.TorusGeometry(.446,.143,8,9,.78),red,0,0,0)
 b.rotation.z=i*PI/2+.37
 }
}
const house=group(pier,-4.77,.92,-1.12)
box(house,bark,0,1.34,0,4.2,2.68,3.66)
for(let i=0;i<13;i++){
 for(let s of [-1,1]){
 box(house,pick(planks),s*2.1,1.33,i*.28-1.68,.102,2.66,.275,.016)
 box(house,pick(planks),i*.32-1.92,1.34,s*1.835,.315,2.68,.108,.015)
 }
}
for(let s of [-1,1]){
 for(let k of [-1,1])box(house,bark,2.09*s,1.354,k*1.845,.22,2.708,.218,.024)
 box(house,wood,0,2.605,s*1.854,4.52,.2,.26)
 for(let i=0;i<8;i++){
 box(house,pick(planks),0,2.739+i*.184,s*1.841,4.3-i*.53,.18,.145,.012)
 }
}
const tiles=[0x177e86,0x148e90,0x1a6d7b,0x249899,0x249496,0x147781]
for(let s of [-1,1]){
 let side=group(house,0,4.31,0)
 side.rotation.z=-s*.609
 box(side,0x264250,s*1.54,0,0,3.09,.19,4.57)
 for(let row=0;row<8;row++){
 for(let j=0;j<10;j++){
 let z=-2.28+j*.51+(row%2)*.255
 if(z>=2.4)continue
 let tile=box(side,pick(tiles),s*(.105+row*.398),.139+r(-.013,.013),z,.55,.124,.503,.03)
 tile.rotation.z=.104*s
 }
 }
 for(let k of [-1,1])box(side,bark,s*1.546,.036,k*2.55,3.3,.31,.19,.038)
 box(side,teak,s*1.55,.06,2.653,3.31,.175,.05,.02)
}
for(let i=0;i<12;i++)cyl(house,0x1d666d,0,4.49,-2.33+i*.434,.196,.45,.196,8).rotation.x=PI/2
box(house,0xa24e34,-1.53,3.96,.42,.54,1.47,.56,.03)
for(let j=0;j<4;j++)box(house,j==3?bark:0xcc704c,-1.53,4+j*.21,.42,j==3?.73:.56,.104,j==3?.74:.58,.02)
const smoke=[]
for(let j=0;j<6;j++)smoke.push(ball(scene,new T.MeshBasicMaterial({color:0xfff9ec,transparent:true,opacity:.65,depthWrite:false}),0,0,0,.2))
const amber=new T.MeshBasicMaterial({color:0xffd05b})
function windowFrame(p,x,y,z,w,h){
 box(p,bark,x,y,z,w+.22,h+.22,.14,.032)
 box(p,amber,x,y,z+.08,w,h,.074)
 for(let i of [-1,0,1]){
 box(p,i?cream:wood,x+w/2*i,y,z+.145,.07,h+.06,.09)
 box(p,i?cream:wood,x,y+h/2*i,z+.142,w+.09,.072,.09)
 }
 box(p,bark,x,y-h/2-.11,z+.13,w+.32,.13,.32,.025)
}
windowFrame(house,-.98,1.43,1.932,1.28,1.09)
let side=group(house,2.14,0,-.2);side.rotation.y=PI/2
windowFrame(side,0,1.42,0,1.26,1.03)
box(house,bark,.81,1,1.914,1.35,2.25,.19,.05)
for(let j=0;j<6;j++)box(house,j%2?0x1d8584:0x217375,.355+j*.18,1.01,2.024,.173,2.02,.116,.012)
for(let i of [-1,1])box(house,0x124a54,.81,1+i*.83,2.103,1.08,.144,.08)
ball(house,gold,1.17,.95,2.16,.084)
for(let [y,z,a] of [[1.411,2.13,.235],[3.242,1.97,.38]]){
 let x=y>3?0:.81
 cyl(house,amber,x,y,z,a,.11).rotation.x=PI/2
 ring(house,bark,x,y,z+.043,a,.076)
 ring(house,gold,x,y,z+.098,a-.036,.023)
 if(y>3)for(let k=0;k<2;k++)box(house,bark,x,y,z+.1,a*1.92,.049,.04).rotation.z=k*PI/2
}
box(house,teak,.81,.064,2.24,1.53,.12,.55,.03)
buoy(side,-1.344,1.28,.232,.81)
function pot(p,x,y,z,s){
 let a=group(p,x,y,z);a.scale.setScalar(s)
 cyl(a,0xc94b26,0,.199,0,.265,.4,.176)
 cyl(a,0xef7341,0,.36,0,.296,.105)
 for(let i=0;i<12;i++){
 let an=i*2.4,h=r(.52,.93)
 let f=ball(a,pick([0x529323,0x84b529,0x418836]),.16*sin(an),h-.11,.16*cos(an),.106,.272,.097,0)
 f.rotation.z=-sin(an)*.66;f.rotation.x=cos(an)*.66
 if(i%3==0)ball(a,pick([0xff674b,gold,white]),.23*sin(an),h+.114,.23*cos(an),.094)
 }
}
box(house,wood,-.98,.59,2.19,1.53,.32,.37,.026)
for(let i=0;i<4;i++)pot(house,-1.54+i*.36,.502,2.18,.818)
pot(house,1.862,0,2.2,.98)
function lamp(p,x,y,z){
 cyl(p,iron,x,y,z,.19,.48,.175,6)
 cyl(p,amber,x,y,z,.187,.315,.18,6)
 cyl(p,iron,x,y+.292,z,.086,.164,.266,6)
 ring(p,iron,x,y+.404,z,.086,.019)
 for(let s of [-1,1])bar(p,iron,[x+s*.153,y-.2,z+.08],[x+s*.153,y+.2,z+.08],.017)
}
lamp(house,1.69,1.723,2.18)
bar(house,iron,[1.69,2.224,1.865],[1.69,2.224,2.218],.036)
function barrel(p,x,z,s){
 let a=group(p,x,.922,z);a.scale.setScalar(s)
 for(let i of [-1,1]){
 cyl(a,wood,0,.55+i*.275,0,i==1?.425:.5,.55,i==1?.5:.425,14)
 cyl(a,iron,0,.55+i*.334,0,i==1?.461:.48,.109,i==1?.48:.461,14)
 }
 for(let j=0;j<14;j++){
 let u=(j+.5)*tau/14
 for(let k of [0,1])bar(a,bark,[sin(u)*.426,k*1.1,cos(u)*.426],[sin(u)*.5,.55,cos(u)*.5],.011)
 }
 cyl(a,teak,0,1.1,0,.412,.019)
 ring(a,bark,0,1.104,0,.415,.039,true)
}
barrel(pier,-5.62,2.25,1.14);barrel(pier,-1.48,-.646,.874)
pot(pier,-6.35,.923,2.85,1.43)
for(let j=0;j<4;j++)ring(pier,rope,-1.48,1.92+j*.054,-.646,.277,.045,true)
function crate(p,x,y,z,s){
 let a=group(p,x,y,z);a.scale.setScalar(s);a.rotation.y=r(-.3,.3)
 box(a,wood,0,.4,0,.83,.8,.83)
 for(let k=0;k<4;k++){
 let b=group(a);b.rotation.y=k*PI/2
 for(let i of [-1,1])box(b,teak,i*.356,.4,.447,.119,.78,.07)
 bar(b,teak,[-.317,.09,.446],[.317,.71,.446],.134,.072)
 }
 for(let i of [0,1])box(a,teak,0,.05+i*.725,0,.965,.115,.95,.016)
}
crate(pier,-6.68,.9,1.72,1.14);crate(pier,-6.57,1.87,1.67,.82)
function flags(p,from,mid,to,n){
 let curve=new T.CatmullRomCurve3([from,mid,to].map(a=>V(...a)))
 cord(p,bark,[from,mid,to],.021)
 for(let i=0;i<n;i++){
 let u=(i+.5)/n,v=curve.getPoint(u),dir=curve.getTangent(u)
 let o=cyl(p,[red,gold,cream,teal,0xff692d][i%5],v.x,v.y-.171,v.z,.192,.36,.004,3)
 o.rotation.z=Math.atan2(dir.y,dir.x);o.rotation.x=r(-.15,.25)
 }
}
flags(pier,[-7.06,3.438,1.565],[-4.45,3.019,1.596],[-.748,4.59,.96],10)
const basket=group(pier,-2.73,.929,2.366)
box(basket,bark,0,.093,0,1.38,.162,.896,.034)
for(let i of [-1,1]){
 for(let j=0;j<3;j++){
 box(basket,j%2?wood:teak,0,.166+j*.174,i*.458,1.435,.154,.078,.024)
 box(basket,j%2?wood:teak,i*.678,.166+j*.174,0,.078,.154,.888,.018)
 }
 for(let k of [-1,1])box(basket,bark,.614*i,.32,.48*k,.102,.64,.092)
 box(basket,rope,0,.625,i*.454,1.45,.064,.102,.021)
}
ball(basket,cream,-.024,.363,.507,.208,.107,.02)
cyl(basket,cream,.19,.36,.51,.121,.197,.009,3).rotation.z=-PI/2
ball(basket,bark,-.139,.38,.532,.023)
merge(pier)


const base=group(scene,-.764,.92,.96), boom=group(scene,-.764,0,.96)
cyl(base,bark,0,.12,0,.616,.23,.687)
cyl(base,iron,0,.296,0,.565,.138)
cyl(base,wood,0,.525,0,.373,.4,.45)
box(base,wood,0,2.004,0,.373,3.334,.392,.028)
for(let i of [-1,1])for(let j of [-1,1])bar(base,teak,[.448*i,.35,.422*j],[.138*i,1.267,.133*j],.159,.156,.02)
for(let y of [.731,1.331,3.564])box(base,iron,0,y,0,.415,.138,.424,.014)
for(let y of [2.88,3.69])for(let j=0;j<4;j++)cyl(base,rope,0,y+j*.065,0,.29,.071)
cyl(base,bark,0,4.346,0,.062,1.37)
ball(base,gold,0,5.06,0,.105)
for(let j=0;j<9;j++)box(base,j==2?cream:red,-.095*j-.082,4.765+.041*sin(j*.8),sin(j*.8)*.093,.109,.425-j*.039,.044)
merge(base)
const winch=group(boom,0,2.559,.298)
for(let k of [-1,1]){
 cyl(winch,iron,0,0,k*.223,.412,.107).rotation.x=PI/2
 cyl(winch,teak,0,0,k*.287,.341,.044).rotation.x=PI/2
}
for(let j=0;j<8;j++)ring(winch,rope,0,0,-.177+j*.05,.269,.049)
box(winch,iron,0,-.137,.36,.103,.428,.092,.029)
cyl(winch,bark,0,-.312,.511,.079,.276).rotation.x=PI/2
cyl(winch,gold,0,0,.435,.075,.091).rotation.x=PI/2
merge(winch)
const arm=group(boom,0,3.721,0)
const extension=group(arm)
box(extension,teak,2.418,0,0,5.36,.259,.285,.029)
box(extension,wood,2.433,-.118,.003,5.32,.064,.295)
for(let x of [.08,.331,1.92,3.191,4.61,4.91]){
 box(extension,iron,x,0,0,.135,.304,.317,.027)
 ball(extension,0x9ca596,x,0,.167,.041)
}
for(let i=0;i<21;i++)box(extension,pick([wood,0xf8ac59]),r(.56,4.49),r(-.102,.115),.144,r(.087,.5),.014,.004)
bar(extension,wood,[.02,-1.385,0],[2.23,-.091,0],.217,.209,.022)
bar(extension,iron,[.03,.972,0],[4.93,.129,0],.032)
bar(extension,rope,[.018,-1.161,.228],[4.94,.023,.218],.031)
for(let i=0;i<5;i++)box(extension,rope,4.224+i*.063,0,0,.054,.329,.356,.022)
merge(extension)
const pulley=group(arm)
cyl(pulley,iron,0,0,0,.279,.367).rotation.x=PI/2
for(let j of [-1,1]){
 ring(pulley,gold,0,0,j*.185,.19,.047)
 cyl(pulley,wood,0,0,j*.2,.147,.051).rotation.x=PI/2
 ball(pulley,iron,0,0,j*.24,.088)
}
merge(pulley)
const line=cyl(scene,0x42271e,0,0,0,.021,1),hook=group(scene)
cyl(hook,iron,0,.585,0,.041,.527)
ball(hook,red,0,.53,0,.163,.209,.163)
cyl(hook,white,0,.509,0,.169,.099,.169)
ball(hook,gold,0,.749,0,.064)
cord(hook,gold,[[0,.363,0],[0,.099,0],[.124,.022,0],[.234,.119,0],[.223,.221,0]],.037)
cyl(hook,gold,.218,.231,0,.001,.152,.074).rotation.z=.47
merge(hook)
function circle(c,a,b){
 let o=ring(scene,new T.MeshBasicMaterial({color:c,transparent:true,opacity:.85}),0,.052,0,a,b,true)
 o.castShadow=false;return o
}
const target=circle(0xfff6c6,.604,.032),wave=circle(0xffffff,.693,.018)
const markers=group(scene)
for(let j=0;j<4;j++){
 let u=j*PI/2;box(markers,white,.72*cos(u),.08,.72*sin(u),.181,.038,.051).rotation.y=-u
}
merge(markers,false)
const crab=group(scene),claws=[],legs=[]
const shell=group(crab)
ball(shell,0xe73112,0,.282,0,.565,.335,.428,2)
ball(shell,0xff7441,0,.216,.058,.497,.214,.403)
for(let s of [-1,1]){
 bar(shell,red,[s*.177,.428,.123],[s*.23,.708,.208],.073)
 ball(shell,white,s*.226,.721,.211,.171,.185,.165,2)
 ball(shell,black,s*.218,.736,.336,.102,.128,.073,2)
 ball(shell,white,s*.218+.031,.787,.403,.033)
 ball(shell,0xff9977,s*.263,.412,.35,.085,.041,.032)
 let a=group(crab,s*.418,.307,.091);claws.push(a)
 bar(a,0xcf3511,[0,0,0],[s*.265,.145,.133],.078)
 ball(a,red,s*.331,.193,.154,.239,.192,.174)
 ball(a,red,s*.478,.311,.15,.113,.212,.13).rotation.z=-s*.45
 ball(a,red,s*.228,.329,.148,.102,.17,.127).rotation.z=s*.34
 ball(a,0xff8651,s*.362,.244,.304,.063,.033,.026)
 merge(a)
 for(let j=0;j<3;j++){
 let leg=group(crab,s*.357,.21,.192-j*.216);legs.push(leg)
 let v=[s*(.25+j*.048),.041,.073-j*.096]
 bar(leg,red,[0,0,0],v,.071)
 bar(leg,0xe73b17,v,[s*(.34+j*.069),-.208,.14-j*.202],.061)
 merge(leg)
 }
}
cord(shell,black,[[-.107,.399,.417],[0,.347,.45],[.107,.399,.417]],.019)
merge(shell)
const guy=group(scene,-1.54,.939,1.616)
guy.rotation.y=1.045
for(let k of [-1,1]){
 ball(guy,iron,.141*k,.128,.061,.142,.173,.18)
 ball(guy,0xe57814,k*.272,.489,.132,.116,.223,.14).rotation.x=-.83
 ball(guy,bark,k*.286,.436,.269,.115)
}
cyl(guy,gold,0,.489,0,.224,.543,.323)
ball(guy,0xf59614,0,.748,-.064,.367,.145,.354)
ball(guy,bark,0,.925,-.034,.342,.366,.328)
ball(guy,0xffb26b,0,.93,.056,.324,.327,.313,2)
for(let k of [-1,1]){
 ball(guy,black,k*.142,.958,.336,.041,.062,.033)
 ball(guy,0xf5714f,k*.192,.878,.307,.064,.031,.027)
}
cyl(guy,0xffb213,0,1.171,0,.27,.139,.488,18)
ball(guy,gold,0,1.237,0,.303,.221,.3)
cyl(guy,0xbe5e1e,0,1.248,0,.31,.08,.32)
merge(guy)
const gull=group(scene,-6.141,1.654,3.037)
ball(gull,white,0,.224,0,.24,.211,.381)
ball(gull,white,0,.447,.202,.201)
for(let i of [-1,1]){
 ball(gull,iron,i*.112,.486,.355,.03)
 ball(gull,0x9eb6c6,i*.181,.223,-.083,.093,.142,.32)
 cyl(gull,gold,i*.1,.079,0,.025,.15)
}
cyl(gull,gold,0,.405,.455,.029,.202,.096).rotation.x=PI/2
merge(gull)
const pools=[[0x1572a0,0x42ced6],[0xef4e22,0xffb042],[0x17665d,0x62dc95],[0x853589,0xf381c9],[0xff9a00,0xffed43],[0x27588c,0x63a1f9],[0x382065,0xd43983]]
function fishModel(k){
 let p=new T.Group(),[back,fin]=pools[k]
 ball(p,back,0,0,0,.493,.213,.196)
 ball(p,fin,.044,-.051,0,.441,.19,.193)
 for(let j of [-1,1]){
 ball(p,fin,-.537,.012,j*.089,.191,.067,.103,0).rotation.y=.484*j
 ball(p,back,-.053,.001,j*.189,.167,.059,.096,0).rotation.y=.445*j
 ball(p,white,.262,.093,j*.12,.063)
 ball(p,black,.284,.13,j*.136,.04)
 }
 for(let j=0;j<(k==1?3:2);j++)ball(p,k==1?cream:fin,.127-.174*j,.17-.021*j,0,.044,.061,.148,0)
 if(k==5)cyl(p,back,.622,0,0,.009,.432,.067).rotation.z=-PI/2
 if(k==6){
 for(let s of [-1,1]){
 cord(p,gold,[[.33,.064,s*.117],[.37,.152,s*.262],[.17,.132,s*.387],[-.02,.072,s*.338]],.021)
 ball(p,gold,.13,.146,.115*s,.039)
 ball(p,gold,-.146,.12,.139*s,.04)
 ball(p,0xff8844,-.56,.079,.091*s,.221,.065,.101,0).rotation.y=.584*s
 }
 cyl(p,gold,0,.25,0,.164,.087,.141,8)
 ball(p,red,.104,.249,.092,.043)
 for(let j=0;j<6;j++){
 let u=j*PI/3
 cyl(p,gold,.131*cos(u),.327,.131*sin(u),.012,.119,.074,5)
 ball(p,cream,.131*cos(u),.409,.131*sin(u),.027)
 }
 }
 if(k==4)for(let j=-1;j<=1;j++)cyl(p,gold,j*.105,.257,0,.064,j?.131:.19,.024,5)
 return merge(p)
}
const models=pools.map((_,k)=>fishModel(k))
const shadowMaterial=new T.MeshBasicMaterial({color:0x046786,transparent:true,opacity:.39,depthWrite:false})
export function makeFish(k,s=1){
 const obj=models[k].clone();obj.scale.setScalar(s);scene.add(obj);return obj
}
export function fishShadow(s){
 let o=ball(scene,shadowMaterial,0,.012,0,.549*s,.007,.208*s);o.castShadow=false;return o
}
export function size(){
 const a=innerWidth/innerHeight
 camera.aspect=a
 camera.fov=a<1?48:39
 camera.position.set(3.8,6.04,13.81)
 if(a<1)camera.position.set(3.08,8.57,16.8)
 camera.position.multiplyScalar(a<1?Math.max(1,.817/a):Math.max(1.099,1.77/a))
 camera.lookAt(0,a<1?1.28:2.52,0)
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
 renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(3350000/(innerWidth*innerHeight))))
 renderer.setSize(innerWidth,innerHeight)
}
size();window.addEventListener('resize',size)
const ray=new T.Raycaster(),plane=new T.Plane(V(0,1,0),0)
export function point(x,y){
 ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera)
 return ray.ray.intersectPlane(plane,new T.Vector3())
}
export function screen(x,y,z){
 let v=V(x,y,z).project(camera)
 return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2]
}
export function render(t,g){
 seaMat.uniforms.time.value=t;sunset(g.evening||0)
 const {x,z,y,attack,run,crabPos}=g
 let dx=x+.764,dz=z-.96,d=Math.sqrt(dx*dx+dz*dz),angle=Math.atan2(dz,dx)
 boom.rotation.y=-angle
 let h=4.62+.138*d+.037*sin(t*1.9)
 arm.rotation.z=Math.atan2(h-arm.position.y,d)
 pulley.position.x=Math.hypot(d,h-arm.position.y)
 extension.scale.x=pulley.position.x/5
 winch.rotation.z=y*4+d
 line.position.set(x,(h+y+.743)/2,z);line.scale.y=h-y-.74
 hook.position.set(x,y,z);hook.rotation.y=.266+.245*sin(t*2.4)
 target.position.set(x,.061,z);wave.position.set(x,.04,z);markers.position.set(x,0,z)
 wave.scale.setScalar(1+t%1.7*.445);wave.material.opacity=.85-.5*(t%1.7)
 target.material.color.set(g.lock?0xffed45:0xffffff)
 markers.rotation.y=.534+t*.55
 crab.position.set(...crabPos);crab.rotation.y=.497+attack*.52+run*.12*sin(11*t)
 crab.position.y+=.029*sin(t*3)+run*abs(.093*sin(t*11))
 claws.forEach((a,i)=>a.rotation.z=(i?1:-1)*(.12+.22*sin(t*3+i)+attack*.6))
 legs.forEach((a,i)=>a.rotation.x=.22*sin(t*3+i)+run*.66*sin(t*18+i*2.4))
 guy.rotation.y=1.575-angle;guy.scale.y=.99+.014*sin(3*t)
 gull.rotation.y=.72+sin(t*.96)*.65
 boats.forEach((b,i)=>{b.rotation.z=.074*sin(i+t);b.position.y=.058*sin(t+i)})
 birds.forEach((b,i)=>{
 b.position.set((i*2.17+t*.62)%24-16,5.296+sin(i*2+t*.52)*.77,-13-i%3*1.5)
 b.children.forEach((wing,j)=>wing.rotation.z=(j?1:-1)*.39*sin(t*3+i))
 })
 smoke.forEach((o,i)=>{
 let a=(t*.18+i/6)%1
 o.position.set(-6.3-a*1.57,5.564+a*2.345,-.7)
 o.scale.setScalar(.106+a*.398);o.material.opacity=.794*(1-a)
 })
 effects(t,g);glints(t);renderer.render(scene,camera)
}


// Soft contact shadows and surface glints
const shadowCanvas=document.createElement('canvas')
shadowCanvas.width=shadowCanvas.height=128
const ctx=shadowCanvas.getContext('2d'),fill=ctx.createRadialGradient(64,64,4,64,64,64)
fill.addColorStop(0,'rgba(46,11,12,.67)');fill.addColorStop(.55,'rgba(59,21,16,.38)');fill.addColorStop(1,'rgba(51,20,14,0)')
ctx.fillStyle=fill;ctx.fillRect(0,0,128,128)
const smat=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false})
function patch(x,z,w,d){
 let o=new T.Mesh(new T.PlaneGeometry(w,d),smat);o.rotation.x=-PI/2
 return at(o,scene,x,.945,z)
}
const crabShade=patch(-4.47,2.8,1.882,.958)
for(let a of [[-4.7,.66,6.7,2.4],[-2.79,2.36,2.45,1.62],[-1.54,1.63,1.04,.775],[-.82,.98,2.21,1.96],[-5.58,2.25,1.86,1.35],[-.274,3,.685,.55],[-3.18,2.974,.655,.46]])patch(...a)
let spark=new T.Shape()
for(let i=0;i<=8;i++){let a=i*PI/4,k=i%2?.19:1;spark[i?'lineTo':'moveTo'](cos(a)*k*.78,sin(a)*k)}
let stars=new T.InstancedMesh(new T.ShapeGeometry(spark),new T.MeshBasicMaterial({color:0xfffcdf}),69)
stars.frustumCulled=false;scene.add(stars)
const points=Array.from({length:69},()=>[r(-10,10),.07,r(-7,6),r(.046,.14)])
function glints(t){
 crabShade.position.x=crab.position.x;crabShade.position.z=crab.position.z
 const ob=new T.Object3D()
 points.forEach(([x,y,z,s],i)=>{
 let a=Math.max(0,sin(t*1.97+i*7.364))**8
 ob.position.set(x,y,z);ob.quaternion.copy(camera.quaternion);ob.scale.setScalar(s*a)
 ob.updateMatrix();stars.setMatrixAt(i,ob.matrix)
 })
 stars.instanceMatrix.needsUpdate=true
}


const splashPool=[]
for(let i=0;i<2;i++){
 let p=group(scene)
 const beads=Array.from({length:15},(_,j)=>ball(p,new T.MeshBasicMaterial({color:j%2?0xfffeee:0x93ffff}),0,0,0,.076))
 let rim=circle(0xcffffb,.6,.027)
 p.visible=rim.visible=false
 splashPool.push({p,rim,beads,start:-2})
}
let splashIndex=0
export function spray(t,x,z){
 const s=splashPool[splashIndex++%2]
 s.start=t;s.p.position.set(x,.05,z);s.rim.position.set(x,.064,z)
}
const mallet=group(scene)
cyl(mallet,teak,0,.405,0,.062,.892)
cyl(mallet,bark,0,.85,0,.214,.612).rotation.z=PI/2
for(let i of [-1,1])cyl(mallet,gold,.223*i,.85,0,.226,.08).rotation.z=PI/2
merge(mallet)
const daze=group(scene)
for(let i=0;i<4;i++){
 let u=i*PI/2
 let shape=new T.Shape()
 for(let j=0;j<=10;j++){
 let a=PI/2+PI*j/5,d=j%2?.059:.129
 shape[j?'lineTo':'moveTo'](cos(a)*d,sin(a)*d)
 }
 mesh(daze,new T.ShapeGeometry(shape),gold,.537*cos(u),.115*sin(2*u+.76),.483*sin(u))
}
merge(daze)
function effects(t,g){
 for(let s of splashPool){
 const a=(t-s.start)/.61
 s.rim.visible=s.p.visible=a<1
 if(a>=1)continue
 s.rim.scale.setScalar(.51+1.56*a)
 s.rim.material.opacity=1-a
 s.beads.forEach((o,i)=>{
 const u=2.399*i,d=.19+a*(.64+.214*cos(i))
 o.position.set(d*cos(u),(.67+.36*sin(i*1.9))*a*(1-a)*4,d*sin(u))
 o.scale.set(.069,.133,.069).multiplyScalar(1-a)
 o.rotation.z=-cos(u)*a
 })
 }
 daze.visible=g.stunned
 daze.position.copy(crab.position);daze.position.y+=1.18;daze.rotation.y=t*3
 let a=t-(g.hitAt??-4)
 mallet.visible=a<.418
 if(mallet.visible){
 mallet.position.copy(crab.position);mallet.position.add(V(.837,1.297,.145));mallet.rotation.z=1.55*sin(a*PI/.418)
 }
}


const warm=document.createElement('canvas');warm.width=warm.height=128
const pen=warm.getContext('2d'),gradient=pen.createRadialGradient(64,64,2,64,64,64)
gradient.addColorStop(0,'#fff1a7');gradient.addColorStop(.35,'#ffab4066');gradient.addColorStop(1,'#ff780000')
pen.fillStyle=gradient;pen.fillRect(0,0,128,128)
const glow=new T.SpriteMaterial({map:new T.CanvasTexture(warm),transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending})
for(let [x,y,z,d] of [[-3.055,2.67,1.25,1.53],[-5.65,2.37,1.13,2.65],[-4.74,4.16,1.026,1.66],[-2.31,2.36,-1.32,2.48]]){
 const sp=at(new T.Sprite(glow),scene,x,y,z);sp.scale.set(d,d,1)
}
function sunset(v){
 if(dusk.value===v)return
 dusk.value=v
 const change=(obj,c1,c2)=>obj.color.set(c1).lerp(new T.Color(c2),v)
 change(sun,0xffe5ba,0xff9852)
 change(hemi,0xfff9f2,0xb6b1f4)
 change(cloudMat,0xfffdf2,0xffcc95)
 change(scene.fog,0xfff3cf,0xffab93)
 hemi.intensity=1.59-.384*v;sun.intensity=2.49-.316*v
 glow.opacity=.805*v
}

