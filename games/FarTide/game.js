import * as T from 'three'
import {fleet,drive,models} from './fleet.js'
import {Motor} from './motor.js'
import {createDock} from './dock.js'
const $=id=>document.getElementById(id),PI=Math.PI,tau=PI*2,{sin,cos,min,max,abs,sqrt,atan2,hypot}=Math,clamp=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t,V=(...a)=>new T.Vector3(...a)
let seed=9142;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
let W,H,D,t=0,dt=0
const gl=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'}),scene=new T.Scene(),camera=new T.PerspectiveCamera(46,1,.10,2500)
scene.fog=new T.FogExp2(0xc7dde3,.00215)
const sun=new T.DirectionalLight(0xffecd0,2.65);sun.position.set(-220,300,170);scene.add(sun,new T.HemisphereLight(0xd9efff,0x7195ad,1.62))
const add=(p,m,x=0,y=0,z=0)=>{p.add(m);m.position.set(x,y,z);return m},grp=(p,...a)=>add(p,new T.Group(),...a)
const mats=new Map()
function mat(c){if(c.isMaterial)return c;if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.74}));return mats.get(c)}
function mesh(p,g,c,...a){return add(p,new T.Mesh(g,mat(c)),...a)}
const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,12,9)
function box(p,c,x,y,z,w,h,d){let m=mesh(p,cube,c,x,y,z);m.scale.set(w,h,d);return m}
function sphere(p,c,x,y,z,w,h=w,d=w){let m=mesh(p,ball,c,x,y,z);m.scale.set(w,h,d);return m}
function cyl(p,c,x,y,z,r,h,R=r,n=12){return mesh(p,new T.CylinderGeometry(R,r,h,n),c,x,y,z)}
function rod(p,c,a,b,r=.025){let v=V(...b).sub(V(...a)),m=cyl(p,c,...a,r,v.length(),r,8);m.position.addScaledVector(v,.5);m.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return m}
function geometry(v,f,colors){let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));if(f)g.setIndex(f);if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g}
function label(p,str,w,h,x,y,z,color='#fff9d6',bg=null){let cv=document.createElement('canvas');cv.width=512;cv.height=128;let b=cv.getContext('2d');if(bg){b.fillStyle=bg;b.fillRect(0,0,512,128)}b.font='bold 90px Arial,"Microsoft YaHei"';b.fillStyle=color;b.textAlign='center';b.fillText(str,256,96,500);let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;return mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}),x,y,z)}
// Seamless noise for clouds, small ripples and breaking foam
let pixels=new Uint8Array(512*512*4)
for(let i=0;i<pixels.length;i++)pixels[i]=rnd()*256
const noiseTex=new T.DataTexture(pixels,512,512);noiseTex.wrapS=noiseTex.wrapT=T.RepeatWrapping;noiseTex.magFilter=T.LinearFilter;noiseTex.minFilter=T.LinearMipmapLinearFilter;noiseTex.generateMipmaps=true;noiseTex.needsUpdate=true
const common={clock:{value:0},tex:{value:noiseTex}}
const noiseGL=`
uniform sampler2D tex;uniform float clock;
float n(vec2 p){return texture2D(tex,p/512.).r;}
float fb(vec2 p){return .52*n(p)+.26*n(p*2.13+17.)+.14*n(p*4.33)+.08*n(p*9.1);}
`
let sky=mesh(scene,new T.SphereGeometry(1600,40,22),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:common,vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:noiseGL+`
varying vec3 dir;
void main(){
 vec3 v=normalize(dir);float h=max(0.,v.y);
 float sun=pow(max(0.,dot(v,normalize(vec3(-.66,.41,-.76)))),6.);
 vec3 color=mix(vec3(.81,.91,.97),vec3(.07,.40,.70),pow(min(1.,h*1.97),.6));
 color+=vec3(.34,.235,.105)*sun;
 vec2 p=v.xz/(h+.042)*2.15+vec2(clock*.012,1.);
 float a=fb(p),b=fb(p*3.6+a*2.),f=a*.72+b*.28;
 float cloud=smoothstep(.485,.65,f)*smoothstep(.006,.15,h);
 color=mix(color,mix(vec3(.86,.9,.93),vec3(1.,.985,.94),clamp(1.5-b*1.6+sun,0.,1.)),cloud*.95);
 gl_FragColor=vec4(color,1.);
}`}))
const waves=[[.78,.087,.24,1.07],[.51,-.14,.39,1.5],[.25,.36,.48,1.92],[.135,-.63,.51,2.15],[.075,.95,.91,2.7]]
function height(x,z,time=t){let s=0;for(const [a,b,c,d] of waves)s+=a*sin(b*x+c*z-d*time);return s}
let waveCode=waves.map(([a,b,c,d])=>`k=vec2(${b},${c});f=dot(k,p)-clock*${d};s+=${a}*sin(f);grad+=k*(${a}*cos(f));`).join('\n')
let grid=new T.PlaneGeometry(2,2,332,332);grid.rotateX(-PI/2)
let pos=grid.attributes.position
for(let i=0;i<pos.count;i++){let x=pos.getX(i),z=pos.getZ(i),r=max(abs(x),abs(z)),s=40+86*r*r+1050*r**9;pos.setXYZ(i,x*s,0,z*s)}
const waterU={...common,boat:{value:V()},axis:{value:new T.Vector2()},footprint:{value:new T.Vector2(1,1)},speed:{value:0}}
let sea=mesh(scene,grid,new T.ShaderMaterial({uniforms:waterU,side:T.DoubleSide,vertexShader:`
uniform float clock;
varying vec3 wp;varying vec2 slope;
void main(){
 vec2 p=(modelMatrix*vec4(position,1.)).xz;
 vec2 k,grad=vec2(0.);float s=0.,f;
 ${waveCode}
 float lod=1.-smoothstep(95.,270.,distance(cameraPosition.xz,p));
 slope=grad*lod;
 wp=vec3(p.x,s*lod,p.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`,fragmentShader:noiseGL+`
uniform vec3 boat;uniform vec2 axis;uniform vec2 footprint;uniform float speed;
varying vec3 wp;varying vec2 slope;
void main(){
 vec2 p=wp.xz;
 vec3 E=cameraPosition-wp;float dist=length(E);E/=dist;
 vec2 flow=vec2(.21,-.74)*clock;
 vec2 uv=p*vec2(1.25,2.6)+flow;
 vec2 r=(texture2D(tex,uv/512.).rg-.5)*.21+(texture2D(tex,(uv*3.43-flow*1.5)/512.).ba-.5)*.16+(texture2D(tex,(uv*11.+flow*4.)/512.).rg-.5)*.12;
 vec3 N=normalize(vec3(-slope.x+r.x,1.,-slope.y+r.y));
 vec3 R=reflect(-E,N);
 float fres=pow(1.-clamp(dot(E,N),0.,1.),3.);
 float sun=max(0.,dot(R,normalize(vec3(-.66,.41,-.76))));
 vec3 deep=vec3(.012,.16,.22);
 vec3 lit=vec3(.045,.49,.55);
 vec3 base=mix(deep,lit,clamp(.39+wp.y*.23+N.z*.8-N.x*.33,0.,1.));
 vec3 sky=mix(vec3(.63,.78,.86),vec3(.11,.37,.60),clamp(R.y*1.6,0.,1.));
 sky+=vec3(1.,.8,.48)*pow(sun,16.)*.4;
 vec3 col=mix(base,sky,.09+fres*.8);
 col+=vec3(1.,.9,.63)*(pow(sun,110.)*.48+pow(sun,440.)*2.);
 vec2 delta=p-boat.xz;
 float u=abs(dot(delta,vec2(axis.y,-axis.x)))/footprint.x,z=dot(delta,axis)/footprint.y;
 col*=.6+.4*smoothstep(1.2,3.6,length(vec2(u,z*.45)));
 float foam=fb(p*2.6+flow*2.);
 float br=smoothstep(1.0,1.52,wp.y*.77+foam*.83)*smoothstep(.0,.28,length(slope)+.09);
 float l=z+3.6;z/=1.+max(0.,speed-.67)*.55;
 float wake=(1.-smoothstep(.15,.75+.11*max(0.,l),abs(u-1.5-.29*z+(foam-.5)*1.45)))*smoothstep(-4.,-.9,z)*(1.-smoothstep(3.,25.,z));
 wake+=.82*(1.-smoothstep(.5,2.3+z*.055,u))*smoothstep(2.,4.,z)*(1.-smoothstep(4.,31.,z));
 float wash=clamp(wake*(speed*.88+.05),0.,1.);
 col=mix(col,vec3(.24,.75,.77),wash*.72);
 col=mix(col,vec3(.88,.98,1.),clamp(smoothstep(.54,.99,foam+.57*wash)*wash*1.4+br*smoothstep(.39,.6,foam),0.,1.));
 float fog=1.-exp(-dist*dist*.000005);
 gl_FragColor=vec4(mix(col,vec3(.78,.87,.9),fog),1.);
}`}))
sea.frustumCulled=false


// Combine static details into one draw per group
function batch(root){
 let vs=[],ns=[],cs=[],idx=[],meshes=[]
 root.updateWorldMatrix(true,true);let inv=root.matrixWorld.clone().invert()
 root.traverse(o=>{
 if(!o.isMesh||!o.material.isMeshStandardMaterial||o.material.map||o.material.transparent||o.material.vertexColors)return
 let g=o.geometry,pa=g.attributes.position,na=g.attributes.normal,m=inv.clone().multiply(o.matrixWorld),nm=new T.Matrix3().getNormalMatrix(m),base=vs.length/3,v=V()
 for(let i=0;i<pa.count;i++){v.fromBufferAttribute(pa,i).applyMatrix4(m);vs.push(v.x,v.y,v.z);v.fromBufferAttribute(na,i).applyMatrix3(nm);ns.push(v.x,v.y,v.z);cs.push(...o.material.color.toArray())}
 if(g.index)for(let i of g.index.array)idx.push(base+i);else for(let i=0;i<pa.count;i++)idx.push(base+i)
 meshes.push(o)
 })
 for(let o of meshes)o.removeFromParent()
 let g=new T.BufferGeometry()
 for(let [key,arr] of [['position',vs],['normal',ns],['color',cs]])g.setAttribute(key,new T.Float32BufferAttribute(arr,3))
 g.setIndex(idx);return mesh(root,g,new T.MeshStandardMaterial({vertexColors:true,roughness:.72}))
}
const gates=[[8,-92],[78,-190],[39,-300],[-66,-373],[-96,-489],[2,-590]]
const islands=[],scenery=grp(scene)
function hash(i,j){let v=sin(i*127.1+j*311.7)*43758.5453;return v-Math.floor(v)}
function noise(x,z){let a=Math.floor(x),b=Math.floor(z),s=x-a,u=z-b;s*=s*(3-2*s);u*=u*(3-2*u);return mix(mix(hash(a,b),hash(a+1,b),s),mix(hash(a,b+1),hash(a+1,b+1),s),u)}
function rough(x,z){return .52*noise(x,z)+.26*noise(x*2.1,z*2.1)+.15*noise(x*4.6,z*4.6)+.07*noise(x*10,z*10)}
const green=[0x213e35,0x244839,0x324f36,0x426043,0x29463b],rock=new T.DodecahedronGeometry(1,0)
function pine(x,y,z,h){
 let c=green[Math.floor(rnd()*5)]
 cyl(scenery,c,x,y+h*.44,z,h*.205,h*.98,.02,5)
 cyl(scenery,c,x,y+h*.7,z,h*.148,h*.72,.02,5)
}
function land(x,z,r,h,far=false){
 if(!far)islands.push({x,z,r});h*=far?.49:(r>42?.68:.8)
 let n=far?90:56,v=[],f=[],colors=[]
 function alt(a,b){
 let l=hypot(a,b),q=x/r+a,u=z/r+b
 let ridge=rough(q*4,u*4),high=rough(q*13,u*13)
 let s=1-l+.29*(ridge-.5)
 return h*(max(0,s)**.74)*(.59+ridge*.66+high*.22)-2.3+1.7*(high-.5)
 }
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
 let a=(i/n-.5)*2.42,b=(j/n-.5)*2.42,xx=x+a*r,zz=z+b*r,y=alt(a,b),steep=hypot(alt(a+.025,b)-y,alt(a,b+.025)-y)/(.025*r)
 v.push(xx,y,zz)
 let q=rough(xx*.077,zz*.077),c=new T.Color()
 if(far){
 c.set(0x193954).lerp(new T.Color(0x6992aa),q*.85)
 if(y>h*(.45+.36*q))c.lerp(new T.Color(0xe7eef3),clamp((y/h-.45-.36*q)*8))
 }else{
 c.set(0x39454a).lerp(new T.Color(0xa09680),q*.94)
 if(y>2&&steep<.92+q*.36)c.lerp(new T.Color(0x264a37).lerp(new T.Color(0x9ba440),q),clamp(1.4-steep))
 if(y<1.2)c.multiplyScalar(.56)
 if(y>2.4&&steep<1&&rnd()<.29&&r>22)pine(xx,y-.5,zz,1.95+3.55*rnd())
 }
 colors.push(...c.toArray())
 if(i*j){let k=i+j*(n+1);f.push(k-n-2,k-1,k,k,k-n-1,k-n-2)}
 }
 let g=geometry(v,f,colors)
 for(let i=0;i<colors.length;i+=3){
  let u=v[i],w=v[i+2],y=v[i+1],q=(u-x)/r,b=(w-z)/r
  let ao=0
  for(let t of [.03,.065,.13,.24,.41])ao=max(ao,(alt(q-.66*t,b+.5*t)-y)/(r*t))
  let shade=(1-.63*clamp(ao*.84))*(.76+.38*noise(u*.54,w*.54))
  for(let j=0;j<3;j++)g.attributes.color.array[i+j]*=shade
 }
 mesh(scene,g,new T.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:false}))
 if(!far)for(let i=0;i<r*.95;i++){let a=rnd()*tau,l=r*(.88+rnd()*.16),s=.65+rnd()*min(3.8,r*.125),o=mesh(scenery,rock,[0x45484a,0x6e6b61,0x858174,0x343f44][i%4],x+sin(a)*l,.06,z+cos(a)*l);o.scale.set(s*1.4,s*.8,s);o.rotation.set(rnd(),rnd(),rnd())}
 return (X,Z)=>alt((X-x)/r,(Z-z)/r)
}
for(let a of [[-273,-304,183,144],[22,-480,179,153],[295,-405,176,139],[-343,-648,193,171],[267,-707,170,195],[-94,-915,208,199],[78,366,220,120],[-421,80,193,156],[450,38,210,180]])land(...a,true)
let headland=land(-81,-96,49,17)
for(let a of [[92,-66,45,30],[-126,-195,63,55],[-19,-218,45,36],[177,-207,67,65],[158,-351,62,44],[-162,-316,57,36],[37,-443,62,48],[-205,-463,60,60],[-122,-611,57,39],[118,-591,47,33],[-23,-733,78,68],[-65,61,34,25],[72,87,47,30],[-48,-51,9,6],[59,-120,11,8],[131,-250,13,9],[-51,-306,11,7],[-28,-515,14,9],[-150,-394,18,10]])land(...a)
const cream=0xfff4d6,red=0xef3e1d,dark=0x173343,steel=0xb4c5c7
function lighthouse(x,y,z){
 let g=grp(scenery,x,y,z)
 cyl(g,cream,0,4,0,2.12,12,1.32,18);cyl(g,red,0,6,0,1.74,2.3,1.59,18)
 cyl(g,dark,0,10,0,1.95,.45);cyl(g,0xffdf86,0,11.2,0,1.15,2);cyl(g,red,0,12.6,0,1.6,1.1,.2)
 for(let i=0;i<12;i++){let a=i*PI/6;rod(g,dark,[1.8*sin(a),10,1.8*cos(a)],[1.8*sin(a),11,1.8*cos(a)],.047);if(i%2===0)rod(g,dark,[sin(a),10,cos(a)],[sin(a),12.2,cos(a)],.08)}
 let ring=mesh(g,new T.TorusGeometry(1.8,.06,5,24),dark,0,11,0);ring.rotation.x=PI/2
 for(let i=0;i<3;i++)box(g,dark,1.38-i*.145,2+i*3,1.3-i*.14,.44,.92,.44)
}
lighthouse(-52,headland(-52,-87)-.4,-87)
for(let i=0;i<4;i++){let x=-60-i*6,z=-75+rnd()*8,y=headland(x,z);box(scenery,cream,x,y,z,5,5,4);for(let s of [-1,1])box(scenery,0xac4528,x,y+3,z+s,5.8,.28,2.8).rotation.x=s*.5;box(scenery,dark,x,y+1.5,z+2,.9,1.4,.12)}
batch(scenery)
// Navigation marks
const buoys=[]
for(let j=0;j<gates.length;j++){
 let [x,z]=gates[j],[px,pz]=gates[j-1]||[0,0],a=atan2(x-px,pz-z)
 gates[j].push(a)
 for(let side of [-1,1]){
 let g=grp(scene,x+side*cos(a)*13,0,z+side*sin(a)*13),c=side===1?0x12d59a:0xff3924
 cyl(g,dark,0,.1,0,1.2,.6);cyl(g,c,0,.66,0,1.22,.78,.65)
 cyl(g,c,0,1.66,0,.47,1.55,.38);cyl(g,cream,0,1.57,0,.455,.42,.43)
 cyl(g,c,0,2.55,0,.64,.52,.37);sphere(g,cream,0,2.94,0,.21)
 batch(g);let lamp=sphere(g,new T.MeshBasicMaterial({color:0xffee91}),0,3,0,.27)
 buoys.push({g,lamp,j})
 }
}


// Working boat, local bow points down -Z.
const boat=grp(scene),fishing=grp(boat),hull=grp(fishing),navy=0x0d384a,blue=0x12617a,orange=0xf45b1b,wood=0x985329,rubber=0x16242d,white=0xf6f1dc
const stations=[[-5.3,.045,2.05],[-4.4,1.04,1.8],[-3.25,1.65,1.54],[-1.6,1.98,1.40],[.4,2.04,1.32],[2.7,1.98,1.28],[4.12,1.8,1.25],[4.36,1.6,1.25]]
function skin(a,b,wa,wb,c){
 let v=[],f=[]
 for(let [z,w,h] of stations){
 let k=v.length/3;for(let [y,s] of [[a,wa],[b,wb]])for(let side of [-1,1])v.push(w*s*side,(h+1.3)*y-1.3,z)
 if(!k)f.push(0,2,3,0,3,1)
 else {for(let [i,j] of [[0,1],[1,3],[2,0]])f.push(k+i,k+j-4,k+j,k+i,k+i-4,k+j-4)
 if(k===28)f.push(k,k+1,k+3,k,k+3,k+2)}
 }
 mesh(hull,flatGeo(v,f),c)
}
function flatGeo(v,f){let g=geometry(v,f).toNonIndexed();g.computeVertexNormals();return g}
skin(0,.39,.57,.89,0xb6341e);skin(.39,.51,.89,.93,0x132832);skin(.51,.83,.93,1,blue);skin(.83,.89,1,1.01,white);skin(.89,.955,1.01,1.01,navy)
let dv=[],df=[]
for(let [z,w,h] of stations){let k=dv.length/3;dv.push(-w,h-.48,z,w,h-.48,z);if(k)df.push(k-2,k,k+1,k-2,k+1,k-1)}
mesh(hull,geometry(dv,df),wood)
for(let i=0;i<22;i++)box(hull,i%3===0?0xb6743f:0xc18b55,0,.816,.48+i*.17,3.53,.042,.162)
for(let s of [-1,1]){
 for(let i=1;i<stations.length;i++){
 let [z,w,h]=stations[i],[pz,pw,ph]=stations[i-1]
 for(let [off,r,c] of [[-.11,.10,orange],[.47,.032,steel],[-.55,.066,rubber]])rod(hull,c,[s*pw,ph+off,pz],[s*w,h+off,z],r)
 rod(hull,steel,[w*s,h-.1,z],[w*s,h+.47,z],.03)
 }
 for(let z of [-2.35,.75,2.82]){
 let x=s*(z<0?1.94:2.08);rod(hull,0xe3ca96,[x*.94,1.81,z],[x,.85,z])
 let m=mesh(hull,new T.TorusGeometry(.34,.126,9,22),rubber,x,.83,z);m.rotation.y=PI/2
 }
}
for(let [off,r,c] of [[1.15,.10,orange],[.7,.045,navy],[1.72,.032,steel]])rod(hull,c,[-1.62,off,4.36],[1.62,off,4.36],r)
label(hull,'远 汐   0 7',2.15,.46,0,.47,4.38)
for(let x of [-1.44,1.44]){cyl(hull,dark,x,1.29,4.22,.083,.23);box(hull,steel,x,1.4,4.22,.39,.07,.08)}
// pilothouse
const glass=0x143747
for(let s of [-1,1]){
 cyl(hull,navy,.52*s,1.48,-4.12,.096,.26)
 box(hull,steel,.52*s,1.61,-4.12,.39,.092,.124)
}
box(hull,navy,0,1.07,-1.03,2.94,.39,3.63)
box(hull,white,0,2.11,-1.04,2.78,1.89,3.46)
box(hull,glass,0,2.66,-1.02,2.82,.96,3.5)
for(let s of [-1,1]){
 for(let z of [-2.76,-1.56,-.35,.71])box(hull,cream,1.42*s,2.66,z,.097,1.02,.105)
 box(hull,blue,1.404*s,1.62,-1.04,.05,.19,3.47)
 for(let i=0;i<2;i++)box(hull,0x27546a,s*1.421,2.98-i*.105,-1.03,.016,.075,3.4)
 for(let z of [-2.79,.736]){
 box(hull,cream,s*.51,2.68,z,.084,1.04,.099)
 box(hull,0x386175,s*.948,2.94,z,.79,.09,.015)
 }
 rod(hull,steel,[s*1.68,1.54,-2.87],[s*1.68,1.54,.79],.038)
}
box(hull,white,0,1.93,.76,.97,2.38,.11);box(hull,blue,0,1.91,.83,.84,2.26,.075);box(hull,glass,0,2.57,.88,.64,.83,.04);box(hull,steel,.31,1.88,.9,.18,.05,.06)
box(hull,navy,0,3.16,-1.04,3.17,.14,3.87);box(hull,orange,0,3.30,-1.04,3.23,.18,3.96)
box(hull,white,0,3.416,-1.04,2.98,.073,3.68)
for(let x of [-1.4,1.4]){
 rod(hull,steel,[x,3.6,-2.64],[x,3.6,.56],.035)
 for(let z of [-2.64,.56])rod(hull,steel,[x,3.4,z],[x,3.6,z],.04)
 box(hull,navy,x,3.58,-1.94,.25,.27,.38);box(hull,x<0?red:0x00ba84,x,3.61,-2,.26,.16,.28)
}
function ring(x,y,z){
 mesh(hull,new T.TorusGeometry(.412,.114,10,36),orange,x,y,z)
 for(let i=0;i<4;i++)mesh(hull,new T.TorusGeometry(.412,.121,8,5,.34),white,x,y,z).rotation.z=i*PI/2+.62
}
ring(-.968,1.99,.93)
for(let i=0;i<6;i++)box(hull,navy,.98,2.03-i*.095,.708,.49,.048,.044)
// mast, radar, aerials and stays
cyl(hull,steel,.0,4.9,-.64,.088,3.06,.053);cyl(hull,white,0,3.68,-.64,.19,.57)
box(hull,cream,0,5.26,-.64,2.28,.10,.12);box(hull,navy,0,4.28,-.6,1.63,.085,.43)
cyl(hull,0xe5dfce,0,4.49,-.68,.496,.33);cyl(hull,navy,0,4.43,-.68,.5,.04)
for(let s of [-1,1]){
 rod(hull,dark,[s*1.34,3.47,.61],[s*.05,6.09,-.64],.015)
 rod(hull,dark,[s*1.9,1.5,2.81],[s*1.06,5.26,-.64],.014)
 rod(hull,steel,[s*1.04,5.26,-.64],[s*1.04,5.86,-.64],.028)
 box(hull,dark,s*.74,5.17,-.55,.32,.23,.22);box(hull,cream,s*.74,5.18,-.425,.24,.16,.03)
}
cyl(hull,dark,0,6.7,-.64,.022,.96);sphere(hull,orange,0,6.43,-.64,.12)
cyl(hull,steel,.91,3.63,.28,.15,.42);sphere(hull,0xff961f,.91,3.86,.28,.136,.19,.136)
cyl(hull,dark,-1,3.87,.2,.135,.97);cyl(hull,steel,-1,4.31,.2,.159,.11)
let flag=mesh(fishing,new T.PlaneGeometry(1,.47,12,2),new T.MeshStandardMaterial({color:0xff4b16,side:T.DoubleSide}),.02,6.06,-.62)
for(let i=0;i<flag.geometry.attributes.position.count;i++)flag.geometry.attributes.position.setX(i,flag.geometry.attributes.position.getX(i)+.5)
// tackle and floats
for(let [x,z,c] of [[-1.14,2.1,0x21646c],[-1.14,3.01,0x176280],[1.1,2.08,0xc4782e],[1.1,2.98,0xf09633]]){
 box(hull,c,x,1.05,z,.93,.53,.78)
 for(let s of [-1,1]){box(hull,c,x,1.34,z+s*.37,1,.09,.07);box(hull,c,x+s*.45,1.34,z,.075,.09,.73)}
 box(hull,dark,x,1.32,z,.82,.05,.66)
 for(let i=-2;i<=2;i++)box(hull,navy,x+i*.151,1.14,z+.395,.086,.088,.02)
 for(let i=0;i<4;i++)sphere(hull,[orange,cream,0xffb123,0xeee2ba][i],x+rnd()*.54-.27,1.38+rnd()*.12,z+rnd()*.4-.2,.21)
}
for(let i=0;i<6;i++)mesh(hull,new T.TorusGeometry(.40,.046,6,22),0xd7aa68,.04,.87+.08*i,3.36).rotation.x=PI/2
for(let s of [-1,1]){rod(hull,navy,[1.74*s,1,3.91],[2.41*s,3.38,4.66],.024);rod(hull,cream,[1.74*s,1,3.91],[1.95*s,1.74,4.14],.055)}
const boatMesh=batch(hull)
gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024)
Object.assign(sun.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:75});sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias=-.0002;sun.shadow.normalBias=.018
scene.add(sun.target);boatMesh.receiveShadow=true;boatMesh.castShadow=true



const boats=models({parent:boat,fishing,grp,mesh,box,sphere,cyl,rod,batch,label,flatGeo})
// Helm and course
let x=0,z=0,yaw=0,turn=0,throttle=.32,speed=3.6,stage=0,elapsed=0,mode=0,state='sail',started=false,pressed={},chase=0,swell=0,camPitch=0,camSide=0,camDist=0,camH=0,camBias=0,camFov=0,lastNote=0,flashTime=-10,flashColor='#ffdf82',collision=0,impact=0
let stats={best:0,fast:0}
try{Object.assign(stats,JSON.parse(localStorage.farTide01||'{}'))}catch{}
let choice=Number.isInteger(stats.craft)&&fleet[stats.craft]?stats.craft:0,ship=fleet[choice]
const dock=createDock(gl,boats,fleet,choose,closeDock)
let returnState='sail',motor=null,sound=stats.sound!==false
function syncShip(){
 ship=fleet[choice]
 boats.forEach((b,i)=>b.visible=i===choice)
 dock.update(choice)
 camDist=0
}
function syncSound(){
 $('mute').classList.toggle('off',!sound)
 $('mute').setAttribute('aria-pressed',String(sound))
 if(motor)motor.volume(sound&&state==='sail')
}
function wakeAudio(){
 if(!sound)return
 if(!motor){
  try{motor=new Motor();motor.swap(ship)}
  catch{motor=null;sound=false;syncSound();note('浏览器暂不支持音效');return}
 }
 if(motor.ctx.state==='suspended')motor.ctx.resume().catch(()=>{})
}
function openDock(){
 if(state==='done'||state==='dock')return
 returnState=state;state='dock';pressed={}
 document.querySelectorAll('.down').forEach(e=>e.classList.remove('down'))
 syncSound();dock.open(choice)
}
function closeDock(){
 dock.close();panel(returnState);last=performance.now()
}
function choose(i){
 if(state==='done'||!fleet[i])return
 const menu=state==='dock'
 dock.close()
 const changed=choice!==i
 choice=i;stats.craft=i;save();syncShip()
 speed=min(speed,ship.limit)
 turn=clamp(turn,-ship.helm,ship.helm)
 if(changed&&motor)motor.swap(ship)
 if(menu||state==='pause')panel('sail')
 wakeAudio();syncSound()
 last=performance.now()
 note(ship.name+' · '+ship.motor+' · '+ship.kn+' 节')
}
syncShip();syncSound()
$('fleet').onclick=$('pausedDock').onclick=openDock
function save(){try{localStorage.farTide01=JSON.stringify(stats)}catch{}}
function note(str){$('note').textContent=str;lastNote=t+1.6}
function flash(str,col='#ffe296'){$('flash').textContent=str;flashTime=t;flashColor=col;$('flash').style.color=col}
function progress(){$('count').textContent=stage;[...$('progress').children].forEach((e,i)=>e.classList.toggle('on',i<stage))}
function timeStr(v){return Math.floor(v/60)+'分'+(v%60).toFixed(1)+'秒'}
function panel(next){
 state=next;pressed={};document.querySelectorAll('.down').forEach(e=>e.classList.remove('down'));$('cover').hidden=next==='sail';syncSound()
 if(next==='sail')return
 let done=next==='done'
 $('title').textContent=done?'顺利抵达港湾':'航行暂停'
 $('record').textContent=(done?'用时 '+timeStr(elapsed):'本次 '+stage+' / 6　·　最远 '+stats.best+' / 6')+(stats.fast?'　最佳 '+timeStr(stats.fast):'')
 $('info').innerHTML=done?'已通过全部六道浮标门，航行记录已更新。':'依次驶过红、绿浮标之间，避开岛礁。<br>金色菱形指向下一道门，右下角显示附近岛屿。<br>W / S 调油门，A / D 转向，C 切换镜头。<br>V 选择载具，数字 1–6 直接切换。<br>调好油门后松开按键即可保持。'
 $('continue').textContent=done?'再航行一次':'继续航行'
 $('pausedDock').style.display=done?'none':'grid'
 $('reset').style.display=done?'none':'grid'
}
function audioToggle(){
 sound=!sound;stats.sound=sound;save();wakeAudio();syncSound()
 note(sound?'音效已开启':'音效已关闭')
}
function ping(){if(sound&&motor)motor.ping()}
function retry(){
 dock.close();wakeAudio()
 x=z=yaw=turn=stage=elapsed=chase=mode=collision=0;speed=3.6;throttle=.32;started=false;t=0;swell=0;activeTime=0;camDist=0;flashTime=-10;impact=0;panel('sail');progress();note('已重新出发')
}
function change(){mode=(mode+1)%3;note(['船尾跟随','船头视角','侧后跟随'][mode])}
$('cam').onclick=change;$('mute').onclick=audioToggle;$('pause').onclick=()=>panel('pause');$('continue').onclick=()=>state==='done'?retry():panel('sail');$('reset').onclick=retry
const key=k=>({arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'})[k]||k
function input(k){
 if(state!=='sail')return
 if(!motor||motor.ctx.state==='suspended'){wakeAudio();syncSound()}
 if(!pressed[k]){
  if(k==='w'||k==='s')throttle=clamp(throttle+(k==='w'?.025:-.025))
  if(k==='a'||k==='d')turn+=k==='d'?.068:-.068
 }
 pressed[k]=true;started=true;activeTime=0
}
addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return
 let k=key(e.key.toLowerCase())
 if(/^[1-6]$/.test(k)&&state!=='done'){e.preventDefault();if(!e.repeat)choose(Number(k)-1);return}
 if(k==='v'||(k==='escape'&&state==='dock')){
  e.preventDefault();if(!e.repeat)state==='dock'?closeDock():openDock();return
 }
 if(state==='dock')return
 if(!['w','s','a','d','c','r','m','escape','p',' '].includes(k))return
 e.preventDefault();if(e.repeat)return
 if(k==='r')retry()
 else if(['escape','p',' '].includes(k))state==='done'?retry():panel(state==='sail'?'pause':'sail')
 else if(state==='sail'){if(k==='c')change();else if(k==='m')audioToggle();else input(k)}
})
addEventListener('keyup',e=>pressed[key(e.key.toLowerCase())]=false)
addEventListener('blur',()=>{pressed={};if(state==='sail'&&started)panel('pause')})
for(let b of document.querySelectorAll('[data-k]')){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);input(b.dataset.k);b.classList.add('down')}
 b.onlostpointercapture=()=>{pressed[b.dataset.k]=false;b.classList.remove('down')}
}
let activeTime=0
function step(){
 t+=dt;activeTime+=dt;if(started||speed>.01)elapsed+=dt
 let gas=(pressed.w?1:0)-(pressed.s?1:0),steer=(pressed.d?1:0)-(pressed.a?1:0)
 if(gas||steer)activeTime=0
 throttle=clamp(throttle+gas*dt*(.48+ship.helm*.38))
 speed=drive(ship,speed,throttle,dt)
 turn=mix(turn,steer*ship.helm*(.65+.35/(1+speed*.22)),1-Math.exp(-(2+4*ship.helm)*dt))
 yaw+=dt*turn
 if(started){
 x+=speed*sin(yaw)*dt;z-=speed*cos(yaw)*dt
 }else{ // short hands-off approach before the player takes the helm
 let cruise=clamp((6-t)*.5);x+=speed*sin(yaw)*dt;z-=speed*cos(yaw)*dt
 if(t>4){throttle=.32*cruise;speed=min(speed,ship.limit*.32*cruise)}
 }
 let [gx,gz,a]=gates[stage],u=(x-gx)*cos(a)+(z-gz)*sin(a),along=(x-gx)*sin(a)-(z-gz)*cos(a)
 if(abs(u)<13&&abs(along)<2.25){
 stage++;progress();stats.best=max(stage,stats.best);ping();flash('✓  已通过   '+stage+' / 6')
 if(stage===6){stats.fast=stats.fast?min(stats.fast,elapsed):elapsed;panel('done')}
 save()
 }
 for(let o of islands){
 let dx=x-o.x,dz=z-o.z,r=hypot(dx,dz),limit=o.r+4.3
 if(r<limit){x=o.x+dx/r*(limit+.65);z=o.z+dz/r*(limit+.65)
 if(t>=collision){collision=t+2;impact=1;speed=0;throttle=0;note('靠近礁石 · 转向后再加速')}
 }
 }
 if(x>237||x< -240||z>127||z< -680){let [px,pz]=gates[max(0,stage-1)];x=stage?px:0;z=stage?pz:0;yaw=atan2(gx-x,z-gz);turn=0;note('已返回航线')}
 if(sound&&motor)motor.update(throttle,speed/ship.limit,speed*1.943844,t,clamp(abs(height(x,z))*.8))
 impact=max(0,impact-dt*1.9)
}
const sprayCount=600,sprayPos=new Float32Array(sprayCount*3),sGeo=new T.BufferGeometry()
sGeo.setAttribute('position',new T.BufferAttribute(sprayPos,3))
const spray=new T.Points(sGeo,new T.PointsMaterial({size:.094,color:0xe1faff,transparent:true,opacity:.76,depthWrite:false}));scene.add(spray);spray.frustumCulled=false
const drops=Array.from({length:sprayCount},()=>[rnd(),rnd(),rnd(),rnd()])
let birds=[]
for(let i=0;i<14;i++){
 let g=grp(scene);let wings=[-1,1].map(s=>mesh(g,geometry([0,0,0,s*.62,.23,-.07,s*1.28,.12,.14,s*.6,.17,.16],[0,1,3,1,2,3]),new T.MeshBasicMaterial({color:0x314957,side:T.DoubleSide})))
 birds.push({g,wings})
}
function world(){
 let sx=sin(yaw),cz=cos(yaw),wave=height(x,z)
 let L=ship.length,B=ship.beam,v=speed/ship.limit
 let r=3.7*L,w=1.8*B
 let bow=height(x+sx*r,z-cz*r),aft=height(x-sx*r,z+cz*r),roll=height(x+cz*w,z+sx*w)-height(x-cz*w,z-sx*w)
 let foil=choice===5?T.MathUtils.smoothstep(v,.28,.76):0
 let rise=ship.lift*(choice===5?foil:v*v)
 let heave=wave*.44+(bow+aft)*.28-.02+rise, pitch=(bow-aft)*.112/L*(1-.45*foil)*(1-.28*clamp((speed-12)/19))+v*.034
 boat.position.set(x,heave,z);sun.position.set(x-19,29,z+15);sun.target.position.set(x,0,z)
 boat.rotation.set(pitch,-yaw,roll*.154/B-turn*ship.bank*(.28+.72*v),'YXZ')
 for(let i=0;i<flag.geometry.attributes.position.count;i++){let p=flag.geometry.attributes.position,u=p.getX(i);p.setZ(i,u*(.21*sin(9*u-t*7)+.34))}flag.geometry.attributes.position.needsUpdate=true
 sea.position.set(x,0,z);waterU.axis.value.set(-sx,cz);waterU.clock.value=t;waterU.boat.value.copy(boat.position);waterU.footprint.value.set(B,L);waterU.speed.value=(.73*v+.032*speed)*(1-foil*.49)
 for(let {g,j,lamp} of buoys){g.position.y=height(g.position.x,g.position.z);g.rotation.z=.14*sin(t*1.84+g.position.x);lamp.visible=j===stage&&sin(t*4)>.1}
 spray.material.size=.094*Math.sqrt(B)
 let burst=clamp((bow-wave+.58)*.94)*clamp(speed*.24)*(1-foil*.84)
 for(let i=0;i<sprayCount;i++){
 let [a,b,c,d]=drops[i],age=(a+t*(1.23+d*.54))%1,side=i%2?1:-1,front=i<321
 let l=front?L*(-3.4+age*3.2+c):L*(2.1+age*3+d*1.8)+speed*.58*age
 let u=side*B*(front?1.2+age*(.95+1.46*b):1.87+age*(.5+2*b))
 if(choice===2&&!front)u*=.55
 let xx=x+cz*u-sx*l,zz=z+sx*u+cz*l
 let h=height(xx,zz)+sin(PI*age)*c*(front?burst*2.75*B:speed*(choice===2?.111:.055)*(1-foil*.69))
 sprayPos.set([xx,h-(front&&burst<.14?1:.05),zz],i*3)
 }
 sGeo.attributes.position.needsUpdate=true
 birds.forEach(({g,wings},i)=>{let a=.095*t+i*7.33;g.position.set(39*sin(a)+i*3-15,15+sin(a*3)*3+i*.35,-114+22*cos(a)-Math.floor(i/6)*197);g.rotation.y=-a-PI/2;wings[0].rotation.z=.3*sin(t*3+i);wings[1].rotation.z=-wings[0].rotation.z})
 let ratio=clamp(1.05*H/W,1,1.91),modes=[[5.28,18.65,5.24,.163,.126,46],[0,-3.16,2.86,0,.102,64],[11.25,14.8,5.24,.536,.129,51]]
 let [side,dist,elev,bias,tilt,fov]=modes[mode]
 if(mode===1){
  dist=-ship.bow[0];elev=ship.bow[1];if(choice===2)tilt=.178
 }else{
  side*=ship.cam;dist*=ship.cam;elev*=ship.cam
  if(choice===2){elev+=.64;tilt+=.021}
  if(choice===3||choice===5){elev+=.35;tilt+=.011}
  elev+=rise*.73
  dist*=ratio;elev*=1+.61*(ratio-1);side*=1-.32*(ratio-1);bias*=1-.61*(ratio-1);tilt+=.012*(ratio-1);fov+=5*(ratio-1)}
 fov+=Math.min(8,speed*.245)
 let k=camDist*dist<=0?1:1-Math.exp(-dt*5.6)
 camSide=mix(camSide,side,k);camDist=mix(camDist,dist,k);camH=mix(camH,elev,k);camBias=mix(camBias,bias,k);camPitch=mix(camPitch,tilt,k);camFov=mix(camFov,fov,k)
 chase+=atan2(sin(yaw-chase),cos(yaw-chase))*(1-Math.exp(-dt*5.4))
 let ang=mode===1?yaw:chase
 swell=mix(swell,heave-rise,1-Math.exp(-dt*(choice===2?5:2.3)))
 camera.position.set(x+cos(ang)*camSide-sin(ang)*camDist,camH+(mode===1?heave*.86+swell*.14+pitch*ship.bow[0]*.68:swell*(choice===2?.72:.41)),z+sin(ang)*camSide+cos(ang)*camDist)
 let extra=0
 if(mode===1){
  camera.position.set(0,elev,dist).applyQuaternion(boat.quaternion).add(boat.position)
  camera.position.y=max(camera.position.y,height(camera.position.x,camera.position.z)+.78)
 }
 if(mode!==1){
  for(let o of islands){
   let gap=hypot(camera.position.x-o.x,camera.position.z-o.z)-o.r
   extra=max(extra,clamp((7-gap)/17))
  }
  camera.position.y+=extra*13
 }
 let lift=Math.atan2(camH+extra*13,hypot(camSide,camDist))-Math.atan2(camH,hypot(camSide,camDist))
 camera.rotation.set(-camPitch-lift+(mode===1?.57*pitch:0),-ang+camBias,0,'YXZ')
 camera.fov=camFov;camera.updateProjectionMatrix();sky.position.copy(camera.position)
}


// Instruments
let hud=$('fx').getContext('2d'),dial=$('status').getContext('2d'),rad=$('map').getContext('2d')
const gold='#ffd16a',snow='#f4fcff',faint='#c4dce4'
function resize(){
 W=innerWidth;H=innerHeight;D=min(devicePixelRatio,2);camDist=0
 gl.setPixelRatio(min(D,Math.sqrt(2050000/(W*H))));gl.setSize(W,H,false);camera.aspect=W/H;camera.updateProjectionMatrix()
 $('fx').width=W*D;$('fx').height=H*D;hud.setTransform(D,0,0,D,0,0)
}
addEventListener('resize',resize);resize()
function line(ctx,x,y,u,v,c,w=1){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()}
function disk(ctx,x,y,r,c){ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=c;ctx.fill()}
function arc(ctx,x,y,r,a,b,c,w=1){ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()}
function txt(ctx,s,x,y,size,c=snow,weight=600){ctx.font=weight+' '+size+'px Arial,"Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=c;ctx.fillText(s,x,y)}
function diamond(b,x,y,r,color){b.beginPath();b.moveTo(x,y-r);b.lineTo(x+r,y);b.lineTo(x,y+r);b.lineTo(x-r,y);b.closePath();b.strokeStyle=color;b.lineWidth=2.6;b.stroke()}
function navMap(){
 let b=rad;b.setTransform(2.5,0,0,2.5,200,200);b.clearRect(-80,-80,160,160)
 b.save();b.beginPath();b.arc(0,0,75,0,tau);b.clip()
 b.rotate(-yaw)
 let scale=.46
 for(let o of islands){
 let X=(o.x-x)*scale,Y=(o.z-z)*scale;if(hypot(X,Y)>84+o.r*scale)continue
 b.beginPath();for(let j=0;j<54;j++){let a=j*tau/54,r=o.r*scale*(.94+.049*sin(a*8)+.03*cos(a*11));b.lineTo(X+r*sin(a),Y+r*cos(a))}
 b.closePath();b.fillStyle='#739689';b.fill();b.strokeStyle='#a3bba3';b.lineWidth=1.1;b.stroke()
 }
 let [gx,gz]=gates[min(stage,5)],u=(gx-x)*scale,v=(gz-z)*scale,k=min(1,63/hypot(u,v))
 b.setLineDash([3,4]);line(b,0,0,u,v,gold,1.4);b.setLineDash([])
 diamond(b,u*k,v*k,5,gold);disk(b,u*k,v*k,1.3,gold)
 for(let i=0;i<36;i++){let a=tau*i/36;line(b,70*sin(a),70*cos(a),74*sin(a),74*cos(a),'#ffffff75',1)}
 b.restore()
 arc(b,0,0,76,0,tau,'#dff7ff90',1);arc(b,0,0,37,0,tau,'#dff7ff30',.7)
 txt(b,'N',-sin(yaw)*63,-cos(yaw)*63,12)
 b.beginPath();b.moveTo(0,-10);b.lineTo(7,8);b.lineTo(0,5);b.lineTo(-7,8);b.closePath();b.fillStyle=snow;b.fill();b.strokeStyle='#0c3148';b.lineWidth=1.6;b.stroke()
}
function instruments(){
 let b=dial;b.setTransform(2.5,0,0,2.5,0,0);b.clearRect(0,0,240,176)
 b.fillStyle='rgba(4,27,40,.80)';b.beginPath();b.roundRect(4,38,229,127,28);b.fill()
 disk(b,84,88,82,'rgba(6,31,43,.93)')
 let a=.77*PI,l=PI*1.46
 arc(b,84,88,72,a,a+l,'#aec9d54f',5);arc(b,84,88,72,a,a+l*speed/ship.limit,gold,5)
 for(let i=0;i<=24;i++){let u=a+l*i/24,r=i%4===0?57:62;line(b,84+r*cos(u),88+r*sin(u),84+67*cos(u),88+67*sin(u),i%4===0?snow:'#b5cfd9',i%4===0?2.5:1)}
 txt(b,(speed*1.943844).toFixed(1),84,83,40,snow,700);txt(b,'节  KN',84,115,14,faint)
 txt(b,'极速 '+ship.kn+' 节',84,142,12)
 txt(b,'油门',197,59,13,faint)
 for(let i=0;i<10;i++){let y=130-i*6.1;line(b,180,y,214,y,i<throttle*10-.45?gold:'#98b9c54d',4)}
 txt(b,Math.round(throttle*100)+'%',197,148,15)
}
function hudFrame(){
 let b=hud;b.clearRect(0,0,W,H)
 let [gx,gz]=gates[min(stage,5)],bearing=atan2(gx-x,z-gz)-yaw,rel=atan2(sin(bearing),cos(bearing)),d=hypot(gx-x,gz-z)
 let small=W<610,cy=small?89:Math.max(35,W*.026+12),heading=(yaw*180/PI%360+360)%360
 b.save();b.shadowColor='#001526f2';b.shadowBlur=5;b.shadowOffsetY=1.5
 let spread=min(168,W*.5-(W>960?330:230));if(small)spread=min(120,W*.39)
 if(W<735&&!small)spread=87
 let scale=spread/38
 for(let i=Math.floor(heading/5)-8;i<=Math.floor(heading/5)+8;i++){
 let deg=(i*5+720)%360,dx=(i*5-heading)*scale
 if(abs(dx)<39||abs(dx)>spread)continue
 b.globalAlpha=clamp(1.6-abs(dx)/spread);line(b,W/2+dx,cy+12,W/2+dx,cy+(i%3?7:2),snow,1.6)
 if(i%3===0)txt(b,['N','E','S','W'][deg/90]||deg,W/2+dx,cy-9,12)
 }
 b.globalAlpha=1
 if(abs(turn)>.028){let s=Math.sign(turn);b.globalAlpha=clamp(abs(turn)*3);for(let i=0;i<2;i++){
 let u=W/2+s*(15+i*7)
 line(b,u,cy+14,u+4*s,cy+18,gold,2);line(b,u+4*s,cy+18,u,cy+22,gold,2)
 }}
 b.globalAlpha=1;txt(b,String(Math.round(heading)%360).padStart(3,'0')+'°',W/2,cy-1,22)
 b.fillStyle=gold;b.beginPath();b.moveTo(W/2-5,cy+15);b.lineTo(W/2+5,cy+15);b.lineTo(W/2,cy+22);b.fill()
 let pt=V(gx,5.2,gz).project(camera),mx=(pt.x+1)*W/2,my=(1-pt.y)*H/2
 let visible=pt.z<1&&pt.z>0&&mx>42&&mx<W-42&&my>cy+40
 $('edge').style.opacity=visible?0:1
 if(visible){
 let r=small?10:13
 diamond(b,mx,my,r,gold);disk(b,mx,my,3,gold)
 txt(b,Math.round(d)+' m',mx,my-r-15,small?14:16,'#fff9df',700)
 }else $('edge').textContent=(abs(rel)<.1?'▲ 前方  ':rel<0?'◀ 左转  ':'右转 ▶  ')+Math.round(d)+' m'
 b.restore()
 let a=min(4,t-flashTime)
 $('flash').style.opacity=clamp(min(a*7,(1.85-a)*2.8));$('flash').style.marginTop=(-a*6)+'px'
 let showNote=t<lastNote
 if(small&&showNote&&!visible){
  $('edge').style.top='162px'
  $('flash').style.top='208px'
 }else{
  $('edge').style.top=''
  $('flash').style.top=''
 }
 $('note').style.opacity=showNote?1:0
 $('guide').style.opacity=!started||activeTime>12&&speed<.15?1:0
 if(impact>0){let g=b.createRadialGradient(W/2,H/2,H*.32,W/2,H/2,hypot(W,H)*.5);g.addColorStop(0,'#ff682000');g.addColorStop(1,'rgba(255,88,34,'+impact*.6+')');b.fillStyle=g;b.fillRect(0,0,W,H)}
 instruments();navMap()
}
let last=performance.now()
function frame(now){
 dt=clamp((now-last)*.001,0,.08);last=now
 if(state==='sail'){
 step();world();gl.render(scene,camera);hudFrame()
 }else if(camDist===0){dt=0;world();gl.render(scene,camera);hudFrame()}
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)


