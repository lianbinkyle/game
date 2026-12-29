import * as T from "three"
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
const $=id=>document.getElementById(id), canvas=$('view')
const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})
if(!context){$('load').textContent='无法启动 3D 画面，请在浏览器中启用硬件加速并重新打开。';throw Error('WebGL 2 unavailable')}
const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.autoClear=false
const world=new T.Scene(), camera=new T.PerspectiveCamera(55,1,.13,300)
const V=(...a)=>new T.Vector3(...a),C=c=>new T.Color(c), PI=Math.PI, TAU=PI*2
let seed=23458
function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const r=(a,b)=>a+(b-a)*rand(),one=a=>a[Math.floor(a.length*rand())],clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const fixed=new T.Group(), targets=[], cans=[], cars=[], props=[]
world.add(fixed)
world.fog=new T.FogExp2(0xc2d8eb,.0109)
const sun=new T.DirectionalLight(0xffe8c6,3.8)
sun.position.set(-12,43,31);sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-36,right:36,top:36,bottom:-36,near:1,far:115})
sun.shadow.bias=-.00022;sun.shadow.normalBias=.028
world.add(new T.HemisphereLight(0xbdd8ff,0xffdfbc,1.31),sun)
function map(w,h,paint,repeat=1){
 const a=document.createElement("canvas");a.width=w;a.height=h
 paint(a.getContext("2d"),w,h)
 const t=new T.CanvasTexture(a);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(repeat);t.anisotropy=4;t.colorSpace=T.SRGBColorSpace;return t
}
function grain(g,w,h,n){
 let im=g.getImageData(0,0,w,h),p=im.data
 for(let i=0;i<p.length;i+=4){let d=(rand()+rand()-1)*n;p[i]+=d;p[i+1]+=d;p[i+2]+=d}
 g.putImageData(im,0,0)
}
function grad(g,h,a,b){let k=g.createLinearGradient(0,0,0,h);k.addColorStop(0,a);k.addColorStop(1,b);g.fillStyle=k}
function env(){
 let tex=map(1024,512,(g,w,h)=>{
 grad(g,300,'#4787cb','#fcffff');g.fillRect(0,0,w,320)
 g.fillStyle='#67625b';g.fillRect(0,300,w,h)
 for(let x=0;x<w;){let wd=r(20,80),y=r(127,240)
 g.fillStyle=one(['#4e5d70','#182635','#ada99f','#263143']);g.fillRect(x,y,wd,300-y)
 for(let i=x+2;i<x+wd-4;i+=7)for(let j=y+4;j<282;j+=12){g.fillStyle=one(['#192738','#8295a4','#435269']);g.fillRect(i,j,5,8)}
 x+=wd+r(1,28)}
 g.fillStyle='#fff';g.fillRect(130,122,160,40);g.fillRect(600,170,100,15)
 });tex.mapping=T.EquirectangularReflectionMapping;return tex
}
const skyEnv=env()
const cloudMap=map(512,512,(g,w,h)=>{
 let im=g.createImageData(w,h),arr=new Float32Array(w*h)
 for(let f=8;f<=512;f*=2){
 const p=Float32Array.from({length:f*f},rand),at=(x,y)=>p[x%f+(y%f)*f]
 for(let i=0;i<arr.length;i++){
 let x=i%w*f/w,y=Math.floor(i/w)*f/h,X=x|0,Y=y|0,u=x-X,v=y-Y;u=u*u*(3-2*u);v=v*v*(3-2*v)
 arr[i]+=((1-u)*((1-v)*at(X,Y)+v*at(X,Y+1))+u*((1-v)*at(X+1,Y)+v*at(X+1,Y+1))-.5)*Math.pow(8/f,.76)
 }}
 for(let i=0;i<arr.length;i++){let p=im.data;p[4*i]=p[4*i+1]=p[4*i+2]=128+arr[i]*155;p[4*i+3]=255}
 g.putImageData(im,0,0)
})
cloudMap.colorSpace=T.NoColorSpace
const sky=new T.Mesh(new T.SphereGeometry(205,32,24),new T.ShaderMaterial({
 uniforms:{noiseMap:{value:cloudMap}},side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D noiseMap;varying vec3 v;void main(){
 vec3 d=normalize(v);float h=max(0.,d.y);
 vec3 c=mix(vec3(.84,.925,.99),vec3(.14,.435,.81),pow(smoothstep(0.,.88,h),.42));
 vec2 p=d.xz/(h+.07)*.22+.12;
 float f=texture2D(noiseMap,p).x;
 float clouds=smoothstep(.54,.755,f)*smoothstep(.02,.21,h);
 vec3 white=mix(vec3(.76,.823,.898),vec3(1.,.999,.984),smoothstep(.46,.72,texture2D(noiseMap,p+vec2(.012,.018)).x));
 c=mix(c,white,clouds);c+=vec3(.5,.36,.22)*pow(max(0.,dot(d,normalize(vec3(-12.,43.,31.)))),14.);
 gl_FragColor=vec4(c,1.);}`}))
sky.renderOrder=-5;world.add(sky)
const cache=new Map(),cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),ico=new T.DodecahedronGeometry(.5,0),tube=new T.CylinderGeometry(.5,.5,1,16)
const std=(color,opts)=>new T.MeshStandardMaterial({color,...opts}),basic=(color,opt)=>new T.MeshBasicMaterial({color,...opt})
function mat(m){if(m.isMaterial)return m;if(!cache.has(m))cache.set(m,std(m));return cache.get(m)}
function group(p,x=0,y=0,z=0,yaw=0){let o=new T.Group();p.add(o);o.position.set(x,y,z);o.rotation.y=yaw;return o}
function piece(p,geo,m,x,y,z,w=1,h=1,d=1){let o=new T.Mesh(geo,mat(m));o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=o.receiveShadow=true;p.add(o);return o}
const box=(p,m,...v)=>piece(p,cube,m,...v),cyl=(p,m,x,y,z,w,h,d=w)=>piece(p,tube,m,x,y,z,w,h,d)
function round(p,m,x,y,z,w,h,d,radius=.06){return piece(p,new RoundedBoxGeometry(w,h,d,2,radius),m,x,y,z)}
function face(p,m,x,y,z,w,h,rot=0){let o=piece(p,plane,m,x,y,z,w,h);o.rotation.y=rot;o.castShadow=false;return o}
function ground(p,m,x,y,z,w,d,yaw=0){let o=face(p,m,x,y,z,w,d);o.rotation.order='YXZ';o.rotation.set(-PI/2,yaw,0);return o}
function rod(p,m,a,b,w){let u=b.clone().sub(a),o=cyl(p,m,...a.clone().lerp(b,.5).toArray(),w,u.length());o.quaternion.setFromUnitVectors(V(0,1,0),u.normalize());return o}
function label(text,bg,fg,ratio=5,font='bold',border=false){
 let t=map(128*ratio,128,(g,w,h)=>{
 g.fillStyle=bg;g.fillRect(0,0,w,h)
 if(border){g.strokeStyle=fg;g.lineWidth=4;g.strokeRect(6,6,w-12,h-12)}
 g.fillStyle=fg;g.font=font+' 88px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(text,w/2,69,w*.9)})
 return std(0xffffff,{map:t})
}
// Combine static geometry in local space, keeping independent floors and movable vehicles.
function bake(root,shadows=true){
 root.updateWorldMatrix(true,true)
 let inv=root.matrixWorld.clone().invert(),batches=new Map()
 root.traverse(o=>{
 if(!o.isMesh)return
 let m=o.material,key=m.map||m.transparent||m.isMeshBasicMaterial||m.envMap||m.metalness?m:'solid'
 let b=batches.get(key)
 if(!b){b={p:[],n:[],c:[],u:[],i:[],m:key==='solid'?std(0xffffff,{vertexColors:true}):m};batches.set(key,b)}
 let a=o.geometry.attributes,M=inv.clone().multiply(o.matrixWorld),N=new T.Matrix3().getNormalMatrix(M),offset=b.p.length/3,v=V(),idx=o.geometry.index
 let flip=M.determinant()<0;for(let i=0;i<(idx?idx.count:a.position.count);i++){let k=flip?i+2-2*(i%3):i;b.i.push(offset+(idx?idx.getX(k):k))}
 for(let i=0;i<a.position.count;i++){
 v.fromBufferAttribute(a.position,i).applyMatrix4(M);b.p.push(v.x,v.y,v.z)
 v.fromBufferAttribute(a.normal,i).applyMatrix3(N).normalize();b.n.push(v.x,v.y,v.z);b.u.push(a.uv.getX(i),a.uv.getY(i))
 if(key==='solid')b.c.push(m.color.r,m.color.g,m.color.b)}
 })
 root.clear()
 for(let b of batches.values()){
 const geo=new T.BufferGeometry()
 for(let [k,data,size] of [['position',b.p,3],['normal',b.n,3],['uv',b.u,2],['color',b.c,3]])if(data.length)geo.setAttribute(k,new T.Float32BufferAttribute(data,size))
 geo.setIndex(b.i);let mesh=new T.Mesh(geo,b.m)
 mesh.castShadow=shadows&&!b.m.transparent&&!b.m.isMeshBasicMaterial;mesh.receiveShadow=true;root.add(mesh)
 }
}
const shade=basic(0x090c18,{map:map(128,128,(g,w,h)=>{let k=g.createRadialGradient(64,64,4,64,64,64);k.addColorStop(0,'#ffffffea');k.addColorStop(.55,'#ffffff80');k.addColorStop(1,'#ffffff00');g.fillStyle=k;g.fillRect(0,0,w,h)}),transparent:true,depthWrite:false})
function ao(p,x,z,w,d,y=.028){return ground(p,shade,x,y,z,w,d)}
const road=std(0xffffff,{roughness:.68,map:map(1024,1024,(g,w,h)=>{
 g.fillStyle='#57565a';g.fillRect(0,0,w,h)
 for(let n=0;n<400;n++){
 let x=r(0,w),y=r(0,h)
 g.fillStyle=one(['#1915230d','#b4b4bb09','#281e210d']);g.fillRect(x,y,r(1,6),r(20,200))
 if(n<22){g.beginPath();g.moveTo(x,y);g.strokeStyle='#2626338c';g.lineWidth=r(.5,2.5);for(let j=0;j<18;j++){x+=r(-10,8);y+=r(-6,14);g.lineTo(x,y)}g.stroke()}}
 grain(g,w,h,44)
 for(let n=0;n<18000;n++){g.fillStyle=one(['#211f2277','#ddd7ca60']);g.fillRect(r(0,w),r(0,h),r(.4,2.4),r(.5,2))}
},18)})
const asphalt=ground(world,road,0,0,0,240,240)
const reflection=new T.WebGLRenderTarget(576,320),mirror=camera.clone()
road.onBeforeCompile=s=>{
 s.uniforms.ref={value:reflection.texture};s.uniforms.noiseMap={value:cloudMap}
 s.vertexShader='varying vec4 clipPos;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nclipPos=gl_Position;')
 s.fragmentShader='uniform sampler2D ref,noiseMap;varying vec4 clipPos;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
 vec2 st=clipPos.xy/clipPos.w*vec2(.5,-.5)+.5;
 float f=texture2D(noiseMap,vMapUv*.15).r;
 float rough=texture2D(noiseMap,vMapUv*2.).r-.5;
 float wet=smoothstep(.36,.73,f+.22*rough);
 vec3 c=texture2D(ref,st+rough*vec2(.014,.071)*(1.18-.87*wet)).rgb;
 float fres=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
 outgoingLight=mix(outgoingLight*(1.-wet*.3),c,(.055+.37*wet)*fres);
 #include <opaque_fragment>`)
}
const paint=std(0xffffff,{map:map(128,128,(g,w,h)=>{g.fillStyle='#e8e5d8';g.fillRect(0,0,w,h);grain(g,w,h,46);for(let i=0;i<260;i++){g.fillStyle='#6c6563aa';g.fillRect(rand()*w,rand()*h,r(.1,3),r(1,5))}})})
function street(){
 const pave=std(0xffffff,{map:map(256,256,(g,w,h)=>{g.fillStyle='#b3aea7';g.fillRect(0,0,w,h);grain(g,w,h,24);g.strokeStyle='#777275';g.lineWidth=3;g.strokeRect(0,0,w,h)},18)})
 box(fixed,0x9b9994,-9.3,.08,-9.3,32,.16,32);ground(fixed,pave,-9.3,.161,-9.3,32,32)
 for(let axis=0;axis<2;axis++){
 let p=group(fixed,0,0,0,-axis*PI/2)
 // Positive axis streets, swap Z and X by rotating about diagonal
 if(axis){p.rotation.y=PI/2;p.scale.x=-1}
 for(let x=-25;x<6;x+=1.5)box(p,0xcec8bb,x+.74,.093,6.7,1.48,.186,.23)
 for(let x=-66;x<69;x+=5){
 if(x<6||x>21){for(let z of [10.2,17.7])ground(p,paint,x,.009,z,2.5,.095)
 for(let z of axis?[]:[13.73,14])box(p,0xffbd3b,x,.005,z,5,.009,.108)}
 }
 for(let x of [6,21])for(let z=7.5;z<21;z+=1.12)ground(p,paint,x,.012,z,2.65,.57)
 for(let x of [4,23])ground(p,paint,x,.014,14,.32,13)
 for(let z of [7.14,20.83])for(let x of [-28,55])ground(p,paint,x,.011,z,64,.13)
 }
}
street()

// Masonry and recessed window panels
function panel(style,variant){
 return std(0xffffff,{map:map(384,448,(g,w,h)=>{
 let stone=['#dec8a6','#a4593d','#7e4940','#c6b7a1','#ab714c'][style]
 g.fillStyle=stone;g.fillRect(0,0,w,h)
 let brick=style!==0&&style!==3,rh=brick?11:43,rw=brick?31:110
 for(let y=0;y<h;y+=rh)for(let x=-(y/rh%2)*rw/2;x<w;x+=rw){
 g.fillStyle=one(['#ffffff09','#23101515','#0000000d','#ffcfaa15']);g.fillRect(x,y,rw,rh)
 g.strokeStyle=brick?'#dfc9a644':'#34241d45';g.lineWidth=1.6;g.strokeRect(x,y,rw,rh)}
 const rect=(c,x,y,a,b)=>{g.fillStyle=c;g.fillRect(x,y,a,b)}
 let l=brick?71:40,ww=w-l*2
 rect('#443632',l-12,41,ww+24,303)
 rect('#191f27',l-5,47,ww+10,292)
 for(let i=0;i<2;i++){
 let x=l+i*ww/2
 g.save();g.translate(x,54)
 grad(g,272,one(['#17314a','#1e2e3a','#212632']),'#8cacbf');g.fillRect(0,0,ww/2-5,272)
 rect('#a9d5ff36',0,0,ww/2-5,105);rect('#f8dca633',5,0,3,270)
 let ht=one([100,132,198,224,252]);rect(one(['#141a23aa','#202832bd','#3230378c']),0,ht,ww/2-5,272-ht)
 for(let j=ht+7;j<255;j+=18)for(let k=3;k<ww/2-12;k+=14)rect('#9bc9f520',k,j,7,10)
 if(rand()<.45){let ht=r(20,158);rect(one(['#c6b39791','#897c6a8f','#ece5d693']),0,0,ww/2-5,ht);for(let j=0;j<ht;j+=5)rect('#353b4540',0,j,ww/2-5,1.8)}
 g.restore()
 }
 rect('#252422',l,141,ww,9);rect('#9d8968',l,141,ww,2);rect('#998672',w/2-5,54,2,274)
 rect('#03060761',l,48,ww,28);rect('#ffefd694',l-7,338,ww+14,5);rect('#39291e63',l-15,347,ww+30,13)
 if(!brick){rect('#53412f99',l,367,ww,70);rect('#ccba9a',l+4,371,ww-8,62);for(let i=l+8;i<l+ww-6;i+=12){rect('#634f3a',i,378,6,47);rect('#e5d3b9',i+5,378,2,47)}}
 for(let i=0;i<90;i++)rect('#25140009',rand()*w,rand()*h,r(.2,4),r(20,100))
 grain(g,w,h,17)
 })})
}
function farMat(i){
 return std(0xffffff,{map:map(512,1024,(g,w,h)=>{
 let modern=i<3,bg=one(modern?['#93a1a9','#83929c','#e5e3df']:['#865547','#ad795a','#b6ab95','#827975'])
 g.fillStyle=bg;g.fillRect(0,0,w,h)
 for(let y=0;y<1024;y+=64){
 for(let x=0;x<512;x+=32){
 let l=modern?1:6,b=modern?5:12
 g.fillStyle='#262c37';g.fillRect(x+l,y+b,32-2*l,64-2*b)
 g.fillStyle=one(['#435264','#404956','#586a7a','#2c3441','#73808d','#414957']);g.fillRect(x+l+2,y+b+4,29-l*2,58-b*2)
 g.fillStyle='#a6c5dc42';g.fillRect(x+l+2,y+b+6,29-l*2,r(4,28))
 if(!modern){g.fillStyle='#e9d9c188';g.fillRect(x+3,y+53,26,3)}}
 g.fillStyle='#0a172133';g.fillRect(0,y,512,i==2?9:4)}
 grain(g,w,h,15)
 })})
}
let far=group(world),walls=Array.from({length:8},(_,i)=>farMat(i))
for(let a=0;a<4;a++){
 let p=group(far,0,0,0,a*PI/2)
 for(let i=-5;i<6;i++){
 if(i===1||i===-1)continue;let x=i*16+1,z=-r(50,64),h=r(13,35)
 if(Math.abs(x)<30)h*=.76
 box(p,one(walls),x,h/2,z,15,h,14);box(p,0x8d9193,x,h,z,15.3,.6,14.3)
 for(let j=0;j<4;j++)box(p,0x717881,x+r(-5,5),h+.7,z+r(-5,5),r(1,4),r(1,4),3)
 h=r(21,48);box(p,one(walls),x+6,h/2,-81,22,h,20)
 }
}
for(let [x,z,h,w,i] of [[-35,0,19,14,5],[-38,22,16,13,3],[-34,-15,32,16,2],[-18,-35,29,14,7],[-3,-35,20,15,1],[26,-43,24,16,2],[36,-21,36,16,1],[36,-4,19,16,6],[-14,36,25,15,6],[1,36,20,14,1],[36,34,24,15,0],[-34,32,24,15,5],[-36,-32,27,15,4],[34,14,17,13,5]]){
 box(far,walls[i],x,h/2,z,w,h,w);box(far,0xbcb6ab,x,h,z,w+.5,.5,w+.5)
 box(far,0x62626a,x,h+1,z,6,2,5)
}
bake(far,false)
const metal=0x303337,stone=0xdcc9aa, dark=0x20232b
function waterTank(p,x,z){
 for(let i of [-1,1])for(let j of [-1,1]){
 box(p,metal,x+i*.92,.89,z+j*.92,.13,1.78,.13)
 rod(p,metal,V(x+i*.92,.1,z+j*.92),V(x-i*.92,1.75,z+j*.92),.065)}
 cyl(p,0x80563c,x,3,z,2.75,2.9)
 for(let i=0;i<5;i++)cyl(p,metal,x,1.7+i*.65,z,2.81,.075)
 piece(p,new T.ConeGeometry(1.6,.88,16),metal,x,4.86,z)
}
function building(x,z,levels,style,name,signColor){
 let rows=[],mats=Array.from({length:4},(_,i)=>panel(style,i))
 const base=.17,H=3.12,W=9.6,D=4.8,trim=style===0?stone:style===3?0xe3ded1:0xbc9b7b
 let b={x,z,levels,style,rows,H,base,name,health:100},sg=label(name,signColor,'#fff1cd',8,'bold',true)
 targets.push(b)
 for(let f=0;f<levels;f++){
 let o=group(world,x,base+H*f,z);rows.push(o)
 box(o,0x504743,0,H*.5,0,W-.12,H-.12,W-.12)
 box(o,0x8b8177,0,.088,0,W+.05,.176,W+.05)
 if(f===levels-1){
 box(o,trim,0,H-.05,0,W+.64,.22,W+.64)
 box(o,0x635e5b,0,H+.08,0,W,.1,W)
 let roof=group(o,0,H,0)
 if(style===1||style===4)waterTank(roof,-1,0)
 else{box(roof,0x9c9487,-2,.95,-2,3.1,1.9,3.6);box(roof,metal,-2,1.92,-2,3.4,.14,3.9)
 for(let j=0;j<3;j++){box(roof,0xbbbbb4,2,.5,j*1.6-2,1.62,.9,1.3);cyl(roof,metal,2,.98,j*1.6-2,1,.07)}}
 }
 for(let a=0;a<4;a++){
 let p=group(o,0,0,0,a*PI/2)
 if(f){
 for(let j=0;j<4;j++){
 let xx=-3.6+2.4*j
 face(p,one(mats),xx,H/2,D,2.402,H)
 box(p,trim,xx,.72,D+.05,style===0?2.12:1.78,.12,.23)
 if(!style||style===3){
 box(p,trim,xx-1.2,H/2,D+.035,.285,H,.28)
 box(p,0xb49d7d,xx-1.2,H/2,D+.183,.134,H-.32,.025)
 box(p,trim,xx-1.2,H-.14,D+.09,.39,.26,.35)}
 else box(p,trim,xx,2.86,D+.04,1.72,.16,.22)
 }
 if(!style||f===levels-1||f===1)box(p,trim,0,H-.03,D+.05,W+.36,.15,.37)
 if(f===levels-1){
 box(p,trim,0,H+.29,D,W+.2,.5,.22);box(p,trim,0,H+.59,D,W+.37,.115,.36)
 for(let j=-4.6;j<4.8;j+=.39)box(p,trim,j,H-.34,D+.1,.17,.29,.24)}
 if((style===1&&a===0)||(style===3&&a===1)){
 box(p,metal,0,.33,5.33,4.6,.11,1.2)
 for(let y of [.4,1.28])box(p,metal,0,y,5.89,4.6,.07,.07)
 for(let j=-2.25;j<2.3;j+=.25)box(p,metal,j,.85,5.89,.035,.9,.035)
 for(let j=0;j<12;j++)box(p,metal,j*.21-1.15,.43+j*.26,5.35,.32,.07,.6)
 rod(p,metal,V(-1.4,1.31,5.78),V(1.12,H+1.31,5.78),.066)
 }
 }else{
 box(p,0x1b2b37,0,1.47,D,W,2.94,.08)
 for(let j=-4;j<=4;j++){let xx=j*1.15
 box(p,metal,xx,1.25,D+.11,.068,2.5,.1);box(p,0x46515a,xx,.46,D+.06,1.1,.72,.05)
 box(p,0xdbc798,xx,2,D+.08,.92,.035,.04)}
 box(p,signColor,0,2.7,D+.18,9.65,.8,.42)
 face(p,sg,0,2.7,D+.401,7,.78)
 for(let j=-1;j<=1;j++){
 box(p,trim,j*4.67,1.32,D+.11,.4,2.64,.39)
 box(p,0x978873,j*4.67,.35,D+.13,.55,.7,.52)}
 if(style!==0){
 let aw=box(p,signColor,0,2.25,D+.59,8.85,.14,1.13);aw.rotation.x=.32
 for(let j=-4;j<=4;j++)box(p,style===1?0xf4e5c6:signColor,j,2.24,D+.61,.42,.158,1.17).rotation.x=.32
 box(p,signColor,0,2.04,D+1.14,8.85,.21,.08)}
 }
 }
 if(!style&&f>0){
 const sign=group(o,4.96,0,4.96,PI/4)
 box(sign,0x731e19,0,H*.5,0,1.21,H,.39)
 for(let j of [-1,1])box(sign,0xf1b757,.555*j,H*.5,.21,.043,H,.05)
 const letters='HOTEL'
 const tx=map(160,448,(g,w,h)=>{g.fillStyle='#a22019';g.fillRect(0,0,w,h);g.fillStyle='#fff0c1';g.font='bold 134px Arial';g.textAlign='center';g.textBaseline='middle'
 for(let k=0;k<letters.length;k++)g.fillText(letters[k],80,(k+.5)*448*(levels-1)/5-(levels-f-1)*448+4)})
 face(sign,std(0xffffff,{map:tx}),0,H/2,.203,1.05,H)
 }
 bake(o)
 }
 ao(fixed,x,z,17,17,.176)
}
building(0,0,5,0,'G R A N D    H O T E L','#154940')
building(-10.3,0,4,1,'B R O O K S    D E L I','#9c2d1e')
building(-20.55,0,6,2,'B A K E R Y','#2a4352')
building(0,-10.3,6,3,'C I T Y    B A N K','#24384f')
building(0,-20.6,4,4,'C O F F E E','#20463c')

// Road paint, cabs and fixtures
const laneX=13.8,laneStart=-26,laneEnd=26
const routeMat=basic(0x09eba1,{transparent:true,opacity:.32,depthWrite:false}),edgeMat=basic(0x5affcb),arrowMat=basic(0xe1fff6)
const path=group(world)
ground(path,routeMat,laneX,.035,0,3.25,52)
for(let i of [-1,1])for(let j=0;j<26;j++)ground(path,edgeMat,laneX+i*1.62,.041,j*2-25,.095,1.74)
for(let z=-24;z<=25;z+=4.3)for(let s of [0,.58])for(let i of [-1,1])ground(path,arrowMat,laneX+i*.43,.044,z+s,1.18,.235,-i*.67)
bake(path,false)
const glass=std(0x172739,{metalness:.79,roughness:.09,envMap:skyEnv,envMapIntensity:1.2})
const chrome=std(0xe5e7ed,{metalness:.87,roughness:.22,envMap:skyEnv,envMapIntensity:1.22})
const taxiTop=label('TAXI','#fff3be','#151c2b',3),plate=label('NY • 4062','#f5ae31','#202530',3)
const check=std(0xffffff,{map:map(512,32,(g,w,h)=>{g.fillStyle='#ffb108';g.fillRect(0,0,w,h);g.fillStyle='#13171e';for(let i=0;i<32;i++)g.fillRect(i*16,i%2*16,16,16)})})
const door=std(0xffffff,{map:map(256,128,(g,w,h)=>{g.fillStyle='#ffb007';g.fillRect(0,0,w,h);g.fillStyle='#161a20';g.beginPath();g.arc(165,66,54,0,TAU);g.fill();g.font='900 48px Arial';g.fillText('NYC',5,83,101);g.fillStyle='#ffb007';g.font='900 96px Arial';g.fillText('T',135,100)})})
function car(x,z,yaw,color=0xffb400,taxi=true){
 let car=group(world,x,.69,z,yaw),p=group(car,0,-.69,0)
 let paint=std(color,{envMap:skyEnv,envMapIntensity:.54,roughness:.24,metalness:.24})
 const tire=0x15171c
 round(p,paint,0,.628,0,2.05,.706,4.96,.19)
 round(p,paint,0,.934,-.02,2,.195,4.67,.14)
 round(p,dark,0,.35,0,2.02,.153,4.55,.065)
 // Sloped windscreen and rear pillars
 const body=new T.BoxGeometry(2,1,2)
 const att=body.attributes.position
 for(let i=0;i<att.count;i++){let top=att.getY(i)>0;att.setXYZ(i,att.getX(i)*(top?.78:.961),top?1.58:.982,att.getZ(i)*(top?.94:1.584)-.23)}
 body.computeVertexNormals();piece(p,body,glass,0,0,0)
 round(p,paint,0,1.59,-.23,1.64,.11,2,.055)
 if(taxi){
 round(p,dark,0,1.69,-.12,.74,.13,.32,.03);round(p,0xffdd86,0,1.814,-.12,.66,.24,.256,.04)
 face(p,taxiTop,0,1.81,.011,.62,.224);face(p,taxiTop,0,1.81,-.251,.62,.224,PI)}
 for(let s of [-1,1]){
 for(let j of [-1,1]){
 rod(p,paint,V(s*.957,.99,j*1.594-.23),V(s*.78,1.589,j*.934-.23),j===1?.09:.16)
 let wh=group(p,s*.973,.395,1.56*j,s*PI/2)
 for(let [m,z0,w,d] of [[tire,0,.802,.204],[chrome,.108,.52,.018],[dark,.123,.425,.025],[chrome,.14,.25,.04]]){
 let t=cyl(wh,m,0,0,z0,w,d);t.rotation.x=PI/2}
 for(let k=0;k<8;k++){let a=k*PI/4;box(wh,chrome,Math.sin(a)*.161,Math.cos(a)*.161,.144,.042,.13,.024).rotation.z=-a}
 }
 rod(p,dark,V(s*.967,.99,-.22),V(s*.786,1.575,-.22),.104)
 box(p,dark,s*1.021,1,0,.025,.054,3.7)
 box(p,dark,s*1.026,.471,0,.022,.053,2.34)
 round(p,paint,s*1.085,1.085,1.05,.284,.163,.2)
 for(let j of [-1,1])box(p,metal,s*1.03,.866,.63*j-.61,.032,.046,.224)
 if(taxi){
 face(p,check,1.029*s,.885,0,4.36,.124,s*PI/2)
 face(p,door,1.032*s,.659,.483,.706,.329,s*PI/2)}
 round(p,0x222431,0,.522,s*2.446,1.91,.12,.097,.045)
 face(p,plate,0,.479,s*2.505,.53,.172,s>0?0:PI)
 round(p,chrome,s*.725,.788,2.42,.49,.248,.113,.056)
 for(let j of [-1,1])round(p,0xfbf3d3,s*.725+.101*j,.803,2.48,.172,.151,.03,.01)
 round(p,0xb31e12,s*.69,.799,-2.447,.54,.226,.068,.034)
 box(p,0xf98e16,s*.941,.79,2.48,.089,.158,.026)
 }
 round(p,chrome,0,.78,2.438,1.045,.364,.1,.05);round(p,tire,0,.783,2.49,.96,.292,.068,.035)
 for(let j=-2;j<=2;j++)box(p,0x494954,0,.783+j*.047,2.529,.864,.014,.014)
 cyl(p,chrome,0,.805,2.55,.135,.03).rotation.x=PI/2
 bake(car);const shadow=group(world,x,0,z,yaw);ao(shadow,0,0,3.65,7.7);ao(shadow,0,0,2.95,6.5)
 cars.push({car,shadow,x,z,yaw})
}
car(8.2,19.25,.44);car(17.82,4.83,-.69);car(-5.5,10.45,1.51,0x344455,false)
car(9,-8,.1);car(18,-13,.08,0xa0241c,false);car(-18.2,17.6,-1.55)
const signalYellow=0xe5a322
function loose(p,h){bake(p);world.attach(p);props.push({p,h,rot:p.rotation.clone(),step:0})}
function signal(x,z,a){
 let p=group(fixed,x,0,z,a)
 cyl(p,metal,0,2.93,0,.152,5.86);cyl(p,metal,0,.52,0,.35,1.04);cyl(p,metal,0,.16,0,.5,.32)
 rod(p,metal,V(0,5.54,0),V(-5,5.54,0),.137);rod(p,metal,V(0,4.82,0),V(-3.62,5.54,0),.065)
 for(let xx of [-4.6,-.19]){
 const light=group(p,xx,xx===-.19?3.03:4.89,0)
 box(light,signalYellow,0,0,0,.56,1.462,.4);box(light,0x22242a,0,0,.21,.49,1.35,.045)
 for(let j=-1;j<=1;j++){
 let l=cyl(light,j===1?basic(0xff3721):0x393632,0,j*.43,.25,.326,.069);l.rotation.x=PI/2
 box(light,metal,0,j*.43+.186,.36,.41,.046,.32)}
 }
 face(p,label('8 AVE','#12624a','#ffffff',4,'bold',true),0,4.216,.19,1.86,.46)
 face(p,label('W 34 ST','#12624a','#ffffff',5,'bold',true),.14,3.78,0,2.19,.44,PI/2)
 box(p,metal,0,4.216,.13,1.9,.5,.083);loose(p,5.6)
}
signal(-4.5,6.16,.2);signal(21.98,6.15,-PI*.5);signal(5.6,22,PI*.5)
function lamp(x,z,a){
 let p=group(fixed,x,0,z,a)
 cyl(p,0x384047,0,3.5,0,.136,7)
 cyl(p,0x33343a,0,.6,0,.255,1.2)
 rod(p,metal,V(0,6.2,0),V(.94,7.25,0),.126);rod(p,metal,V(.94,7.25,0),V(2.7,7.25,0),.118)
 round(p,metal,2.7,7.24,0,1.04,.19,.42)
 box(p,0xede9d6,2.7,7.14,0,.92,.05,.36)
}
for(let a of [-20,-8,10,24]){lamp(21.76,a,PI);if(a!==10)lamp(a,22,PI*.5)}
const leaves=std(0xffffff,{map:map(256,256,(g,w,h)=>{
 for(let i=0;i<1150;i++){
 let a=rand()*TAU,l=rand()**.6*119,x=128+l*Math.cos(a),y=128+l*Math.sin(a)
 g.fillStyle=one(y<104?['#56901e','#86ac37','#649431','#85a12a']:['#3a671d','#466923','#739c26','#2d481b'])
 g.beginPath();g.ellipse(x,y,r(4,12),r(2,6),r(0,PI),0,TAU);g.fill()}
}),alphaTest:.57,side:T.DoubleSide})
function tree(x,z,size){
 let p=group(fixed,x,0,z);p.scale.setScalar(size)
 cyl(p,0x574038,0,1.97,0,.282,3.94)
 for(let i=0;i<9;i++){
 let a=i*2.4,l=r(.68,1.68),X=l*Math.sin(a),Z=l*Math.cos(a),Y=r(3.7,5.17)
 rod(p,0x463633,V(0,2.64,0),V(X,Y,Z),.122)
 for(let j=0;j<16;j++){
 let k=r(.35,.97),leaf=piece(p,ico,one([0x475d21,0x445e24,0x719226,0x668334,0x7d9e35,0x384e1d]),X+r(-.91,.91),Y+r(-.76,1.29),Z+r(-.91,.91),k,k*.93,k)
 leaf.rotation.set(rand(),rand(),rand())
 if(j%2===0){let o=face(p,leaves,leaf.position.x,leaf.position.y,leaf.position.z,1.85,1.7,r(0,TAU));o.rotation.x=r(-1,1)}
 }}
 ao(fixed,x,z,5,5,.19);if(x<8&&z<8)loose(p,4.5)
}
for(let a of [-23,-13,-4,3,14,30]){
 tree(25,a,r(1,1.49));if(a!==14)tree(a,26,r(1,1.5))}
tree(-6.35,6,1.22);tree(6,-7.73,1.02);tree(5.98,-19,1.19);tree(-19,5.7,.99)
function hydrant(x,z){
 let p=group(fixed,x,0,z);cyl(p,0xc32915,0,.62,0,.32,.91);cyl(p,metal,0,.33,0,.41,.21)
 cyl(p,0xc1291a,0,.7,0,.19,.63).rotation.z=PI/2;cyl(p,metal,0,1.01,0,.408,.06)
 piece(p,new T.SphereGeometry(.19,12,8),0xd2341b,0,1.04,0)
}
hydrant(2,6);hydrant(6,-3);hydrant(21.8,3)
const caution=std(0xffffff,{map:map(512,64,(g,w,h)=>{g.fillStyle='#f2e9d3';g.fillRect(0,0,w,h);g.transform(1,0,-.5,1,0,0);g.fillStyle='#f6500c';for(let i=0;i<6;i++)g.fillRect(i*102,0,51,h)})})
function barrier(x,z,a){
 let p=group(fixed,x,.18,z,a)
 for(let j of [-1,1]){
 box(p,metal,j*.939,.48,0,.102,.96,.103);box(p,metal,j*.939,.055,0,.16,.11,.72)
 cyl(p,0xff7c18,j*.939,1.02,0,.147,.18)}
 for(let y of [.38,.775]){box(p,0xddd4bf,0,y,0,2.42,.228,.12);face(p,caution,0,y,.067,2.42,.224)}loose(p,.76)
}
barrier(-2.65,6.16,.15);barrier(6,-1.39,1.6);barrier(-14,6,0)
const danger=label('✦','#ffdd84','#372016',1)
function barrel(x,z){
 let o=group(world,x,.18,z),red=0xce3014
 cyl(o,red,0,.604,0,.769,1.205)
 for(let y of [.036,.32,.9,1.18])cyl(o,0x422e28,0,y,0,.81,.065)
 for(let y of [.19,1.049])cyl(o,0xffa71d,0,y,0,.781,.113)
 for(let i=0;i<4;i++){let p=group(o,0,.597,0,i*PI/2+.51);face(p,danger,0,0,.391,.358,.358).rotation.z=PI/4}
 bake(o);cans.push({x,z,o})
}
for(let [x,z] of [[4.68,6.07],[5.98,4.22],[-5.52,5.62],[-14.98,5.72],[5.86,-5.6],[5.8,-15.3]])barrel(x,z)
// Loading court inside the block
const lot=group(fixed,-15.45,.19,-15.45)
box(lot,0x68676a,0,.01,0,18.93,.028,18.93)
for(let i=-3;i<=3;i++)for(let j of [-1,1])ground(lot,paint,i*2.7,.036,j*6.83,.074,4.32)
for(let j of [-1,1]){
 ground(lot,paint,0,.037,j*9,17,.13)
 for(let i=-3;i<=2;i++)box(lot,0xdeb654,i*2.7+1.35,.14,j*8.63,1.35,.2,.17)
}
for(let [x,z,c] of [[-6.65,-6.7,0x385466],[-3.98,-6.7,0xb45538],[4,6.7,0x7c8476]]){
 let container=group(lot,x,0,z)
 box(container,c,0,1.14,0,2.36,2.24,4.82)
 for(let i=-2.3;i<2.39;i+=.23){
 box(container,c,0,2.27,i,2.42,.055,.108)
 for(let s of [-1,1])box(container,c,s*1.195,1.12,i,.082,2.22,.108)}
 for(let s of [-1,1])for(let d of [-1,1])box(container,0xc3baa2,s*.681,1.14,d*2.44,.047,2.13,.058)
}
for(let i=0;i<5;i++){
 let p=group(lot,-8.8+i*4.42,0,-9.36)
 box(p,0xb1a58e,0,.5,0,4.3,1,.28)
 box(p,0x948b85,0,.18,0,4.3,.32,.62)
}

bake(fixed)
let W,H
function resize(){W=innerWidth;H=innerHeight;camera.aspect=W/H;camera.fov=55+clamp((1.23-W/H)*1.2)*25;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,1900/W));renderer.setSize(W,H)}
resize();window.onresize=resize



// View model uses a separate projection to keep the sight stable during orbit and zoom.
const hands=new T.Scene(),lens=new T.PerspectiveCamera(57,1,.015,5),gun=group(hands)
hands.add(new T.HemisphereLight(0xe1edff,0xcdb9a5,1.28))
const key=sun.clone();key.castShadow=false;key.position.set(-4,7,1);hands.add(key)
const parker=std(0x282c2d,{metalness:.67,envMap:skyEnv,roughness:.5}),grip=0x181b1c
const khaki=std(0x565a40,{metalness:.48,envMap:skyEnv,roughness:.59,map:map(512,512,(g,w,h)=>{
 g.fillStyle='#eee';g.fillRect(0,0,w,h);grain(g,w,h,24)
 for(let j=0;j<420;j++){g.fillStyle='#48442d55';g.fillRect(rand()*w,rand()*h,r(1,8),1)}
})}),gold=std(0xffb822,{roughness:.34,metalness:.31,envMap:skyEnv})
function ring(z,width,depth,m){let q=piece(gun,new T.CylinderGeometry(width/2,width/2,depth,48),m,0,0,z);q.rotation.x=PI/2;return q}
ring(-.38,.237,1.24,khaki)
for(let [z,d,w,m] of [[-.981,.075,.266,parker],[-.908,.075,.248,gold],[-.81,.023,.241,grip],[-.78,.027,.242,grip],[-.54,.032,.245,gold],[-.45,.138,.253,parker],[-.37,.02,.264,grip],[-.214,.045,.259,parker],[-.08,.196,.258,grip],[.101,.135,.26,parker]]){
 ring(z,w,d,m)}
for(let j=0;j<14;j++)ring(-.17+j*.014,.266,.007,parker)
box(gun,parker,0,.123,-.849,.058,.067,.046)
piece(gun,new T.TorusGeometry(.047,.007,8,40),parker,0,.197,-.85)
box(gun,grip,0,.174,-.85,.006,.045,.012)
box(gun,gold,0,.195,-.85,.007,.009,.01)
box(gun,parker,0,.12,-.244,.081,.049,.32)
for(let j=0;j<10;j++)box(gun,grip,0,.149,-.38+j*.03,.093,.014,.016)
for(let s of [-1,1]){
 box(gun,parker,s*.04,.164,-.193,.021,.061,.061)
 box(gun,gold,s*.04,.181,-.161,.009,.012,.003)
 for(let j=0;j<5;j++)box(gun,parker,s*.133,.006,-.23+j*.061,.024,.1,.044)
}
let badge=group(gun,0,0,-.671);badge.rotation.z=.97
let tag=face(badge,label('DX - 7','#484b37','#e2dcc7',4),0,.1195,0,.144,.044)
tag.rotation.x=-PI/2;tag.rotation.z=-PI/2
for(let z of [-.475,-.405,-.222]){
 cyl(gun,metal,-.102,.065,z,.027,.036).rotation.z=1
 cyl(gun,chrome,-.115,.073,z,.014,.008).rotation.z=1}
bake(gun,false)
let recoil=0,mouseX=.5,mouseY=.5
function drawGun(){
 lens.aspect=W/H;lens.updateProjectionMatrix()
 let off=clamp(lens.aspect/1.5,.59,1.19)
 gun.scale.setScalar(.58);gun.position.set(.364*off,-.421,-.582+recoil*.074)
 gun.rotation.set(.142+recoil*.106,.18*off,-.07)
 gun.position.x+=(mouseX-.5)*.065;gun.position.y-=(mouseY-.5)*.046+clamp((camera.position.y-8)/27)*.125
 gun.rotation.y-=(mouseX-.5)*.23;gun.rotation.x-=(mouseY-.5)*.17
 renderer.clearDepth();renderer.render(hands,lens)
}
// Spatial sound effects, generated locally
let audio,master,noise,soundOn=true,slow=false
function unlock(){
 if(!window.AudioContext)return
 if(!audio){
 audio=new AudioContext();master=audio.createGain();master.gain.value=soundOn?.53:0
 const comp=audio.createDynamicsCompressor();master.connect(comp).connect(audio.destination)
 noise=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate)
 let data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1}
 if(audio.state==='suspended')audio.resume()
}
function effect(hz,end,t,vol,noiseFX=false,delay=0){
 if(!audio||!soundOn)return
 let s=noiseFX?audio.createBufferSource():audio.createOscillator(),param,node=s,at=audio.currentTime+delay
 if(noiseFX){s.buffer=noise;node=audio.createBiquadFilter();node.type='lowpass';s.connect(node);param=node.frequency}
 else param=s.frequency
 param.setValueAtTime(hz,at);param.exponentialRampToValueAtTime(end,at+t)
 let g=audio.createGain();g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(vol,at+.009);g.gain.exponentialRampToValueAtTime(.0001,at+t)
 node.connect(g).connect(master);s.start(at);s.stop(at+t)
}
function boom(force){
 effect(118,25,1.22,.68*force);effect(4700,89,1.72,force*1.46,true);effect(371,57,2.2,force*2.3,true,.087)
 for(let j=0;j<5;j++)effect(1900+1300*Math.random(),261,.4,.16*force,true,.17+Math.random()*.51)
}
// Smoke billboards with fractal density, incandescent sparks and expanding air waves
const fx=[],pulses=[],shots=[],delays=[]
const dustMap=map(256,256,(g,w,h)=>{
 const data=cloudMap.image.getContext('2d').getImageData(0,0,512,512).data,im=g.createImageData(w,h)
 for(let i=0;i<w*h;i++){
 let x=i%w,y=i>>8,f=data[(x+512*y)*4]/255,d=Math.hypot(x-128,y-128)/128
 let k=clamp((1-d)*1.67+(f-.48)*.86)*clamp((1-d)*6),c=clamp(.61+f*.4-y*.00072)*255
 im.data.set([c,c,c,k*255],4*i)}
 g.putImageData(im,0,0)
})
const glowMap=map(128,128,(g,w,h)=>{let k=g.createRadialGradient(64,64,1,64,64,64);k.addColorStop(0,'#fff');k.addColorStop(.21,'#ffffffd0');k.addColorStop(.45,'#ffffff60');k.addColorStop(1,'#fff0');g.fillStyle=k;g.fillRect(0,0,w,h)})
// Alpha-sorted billboards share a single premultiplied pass.
const smokeGeo=new T.InstancedBufferGeometry()
smokeGeo.index=plane.index
for(const k of ['position','uv'])smokeGeo.setAttribute(k,plane.attributes[k])
for(const k of ['originFx','shapeFx','rgbaFx']){
 smokeGeo.setAttribute(k,new T.InstancedBufferAttribute(new Float32Array(430*4),4).setUsage(T.DynamicDrawUsage))
}
const smoke=new T.Mesh(smokeGeo,new T.ShaderMaterial({
 transparent:true,depthWrite:false,premultipliedAlpha:true,
 uniforms:{dustAtlas:{value:dustMap},halo:{value:glowMap}},
 vertexShader:`attribute vec4 originFx,shapeFx,rgbaFx;
 varying vec2 coords;varying vec4 tint;varying float blendKind;
 void main(){
 vec4 view=modelViewMatrix*vec4(originFx.xyz,1.);
 float s=sin(shapeFx.z),c=cos(shapeFx.z);
 view.xy+=mat2(c,s,-s,c)*(position.xy*shapeFx.xy);
 gl_Position=projectionMatrix*view;
 coords=uv;tint=rgbaFx;blendKind=shapeFx.w;}`,
 fragmentShader:`uniform sampler2D dustAtlas,halo;varying vec2 coords;varying vec4 tint;varying float blendKind;
 void main(){
 vec4 col=blendKind>1.5?texture2D(halo,coords):texture2D(dustAtlas,coords);
 gl_FragColor=col*tint;
 #include <colorspace_fragment>
 gl_FragColor.rgb*=gl_FragColor.a;
 if(blendKind>.5)gl_FragColor.a=0.;
 }`
}))
smoke.frustumCulled=false;smoke.renderOrder=3;world.add(smoke)
function paintFX(){
 let a=smokeGeo.attributes
 smokeGeo.instanceCount=fx.length;smoke.visible=fx.length>0
 fx.forEach(q=>q.depth=q.s.position.distanceToSquared(camera.position))
 fx.sort((a,b)=>b.depth-a.depth)
 for(let [i,q] of fx.entries()){
 let {position:p,scale,material:m}=q.s
 a.originFx.setXYZW(i,p.x,p.y,p.z,1)
 a.shapeFx.setXYZW(i,scale.x,scale.y,m.rotation,q.kind==='dust'?0:q.kind==='fire'?1:2)
 a.rgbaFx.setXYZW(i,m.color.r,m.color.g,m.color.b,m.opacity)
 }
 for(let k of ['originFx','shapeFx','rgbaFx'])a[k].needsUpdate=true
}
function particle(x,y,z,vx,vy,vz,size,time,color,kind='dust'){
 if(fx.length>=430)fx.shift()
 let s={position:V(x,y,z),scale:V(.01,.01,.01),material:{color:C(color),rotation:rand()*TAU,opacity:1}}
 fx.push({s,v:V(vx,vy,vz),size,time,age:0,kind,spin:r(-1.3,1.3)})
}

function dust(x,y,z,amount,strength=1){
 for(let j=0;j<amount;j++){
 let a=rand()*TAU,k=r(.5,4.3)*strength,l=r(.1,1.8)*strength
 particle(x+Math.cos(a)*l,y+r(0,.55),z+Math.sin(a)*l,k*Math.cos(a),r(.56,2.64),k*Math.sin(a),r(3.42,7.49)*strength,r(2.26,4.66),one([0xe4d5c1,0xd9c6ac,0xb1a89e,0xffecd0,0x978b82]))}
}
function wave(pos,clear=false){
 let m=basic(clear?0x52ffda:0xffdfab,{transparent:true,depthWrite:false,side:T.DoubleSide})
 let o=piece(world,new T.RingGeometry(.944,1,64),m,pos.x,Math.max(.21,pos.y),pos.z)
 o.rotation.x=-PI/2;pulses.push({o,life:.48,clear})
}
const lampFX=new T.PointLight(0xff8e27,0,19,1.84);world.add(lampFX)
function fire(pos,size){
 let {x,y,z}=pos
 lampFX.position.copy(pos);lampFX.position.y+=1;lampFX.intensity=395*size
 particle(x,y,z,0,.6,0,11*size,.37,0xff9919,'flash')
 for(let i=0;i<17;i++)particle(x+r(-1,1),y+r(-1,1),z+r(-1,1),r(-4,4),r(.8,7),r(-4,4),r(2,4.5)*size,r(.26,.76),one([0xff3506,0xff6d14,0xffb139]),'fire')
 for(let i=0;i<44;i++)particle(x,y,z,r(-17,17),r(-4,21),r(-17,17),r(.071,.3),r(.24,1.01),0xffbb4d,'spark')
 dust(x,y,z,14,1.12);wave(pos);boom(size)
}
function updateFX(dt){
 lampFX.intensity*=Math.exp(-dt*10)
 for(let i=fx.length-1;i>=0;i--){
 let {s,v,kind,size,time,spin}=fx[i],age=fx[i].age+=dt,t=age/time
 if(t>=1){fx.splice(i,1);continue}
 let sm=kind==='dust',sp=kind==='spark'
 if(sp)v.y-=17*dt;else{v.multiplyScalar(Math.exp(-dt*1.27));if(sm)v.x+=dt*.43}
 s.position.addScaledVector(v,dt);s.material.rotation+=dt*spin
 s.material.opacity=sm?.81*(1-t)**1.3:(kind==='fire'?.66:1)*(1-t*t)
 let w=sp?size:size*(sm?.22+.88*t**.62:.25+1.15*Math.sin(t*2.64))
 s.scale.set(w,w*(sm?.887:1),1)
 }
 for(let i=pulses.length-1;i>=0;i--){let p=pulses[i];p.life-=dt
 p.o.material.opacity=p.life*1.7;p.o.scale.setScalar((.48-p.life)*(p.clear?21:14))
 if(p.life<=0){world.remove(p.o);p.o.geometry.dispose();p.o.material.dispose();pulses.splice(i,1)}}
}

// Fixed-step rigid fragment simulation. Resting slabs form a sparse height field.
const cap=1250,blocks=[],pile=new Map(),matrix=new T.Object3D()
const rubbleShapes=[new T.DodecahedronGeometry(.61),new T.BoxGeometry(1,1,1,2,1,2),new T.IcosahedronGeometry(.66)]
for(let geom of rubbleShapes){
 let a=geom.attributes.position
 for(let i=0;i<a.count;i++){
 let p=V().fromBufferAttribute(a,i),n=Math.sin(32*p.x+41*p.y+76*p.z)
 p.multiplyScalar(.96+n*.19);a.setXYZ(i,p.x,p.y,p.z)}
 geom.computeVertexNormals()
}
const debrisMat=std(0xffffff,{map:map(128,128,(g,w,h)=>{g.fillStyle='#e6e4dd';g.fillRect(0,0,w,h);grain(g,w,h,79)})})
let batches=rubbleShapes.map(g=>{
 let m=new T.InstancedMesh(g,debrisMat,cap)
 m.frustumCulled=false;m.receiveShadow=true;m.castShadow=true;m.count=0;world.add(m);return m})
const contacts=new T.InstancedMesh(plane,shade,cap);contacts.frustumCulled=false;world.add(contacts)
const rubbleColors=[0xb7b1a8,0x929092,0x595758,0xd3cabc,0xa9a8a5,0x787473]
function groundHeight(x,z){return x>=-25&&z>=-25&&x<6.8&&z<6.8?.18:0}
const cell=p=>Math.round(p.x*1.35)+Math.round(p.z*1.35)*500
function fragment(x,y,z,size,velocity,kind=0,color=one(rubbleColors),sleep=false){
 if(blocks.length>=cap){let k=blocks.findIndex(q=>q.sleep&&!blocking(q)&&q.scale.x<.47);if(k<0)return;blocks.splice(k,1)}
 let scale=V(size,size*(kind===1?r(.15,.44):r(.51,.91)),size*r(.49,1.13))
 let p=V(x,y,z),rot=new T.Euler(r(-1,1),r(0,TAU),r(-1,1)),radius=scale.y*.45
 if(sleep){p.y=groundHeight(x,z)+radius;rot.x*=.23;rot.z*=.23}
 blocks.push({p,v:velocity,rot,spin:V(r(-7,7),r(-5,5),r(-8,8)),scale,kind,radius,color:C(color),sleep,age:0})
}
function scatter(){
 for(let [x,z,n] of [[6.7,8.8,43],[7.9,14.7,35],[3.74,16.2,23],[11.7,19.4,19],[17.7,11.6,27],[-9,8,25],[4.3,4,10]]){
 for(let i=0;i<n;i++){
 let a=rand()*TAU,l=r(0,3.4)
 fragment(x+Math.sin(a)*l,0,z+Math.cos(a)*l,(rand()**3*.52+.059)*(1-l*.15),V(),one([0,0,1,2]),one(rubbleColors),true)}}
}
function paintDebris(){
 for(let m of batches)m.count=0;contacts.count=0
 for(let b of blocks){
 let m=batches[b.kind]
 matrix.position.copy(b.p);matrix.rotation.copy(b.rot);matrix.scale.copy(b.scale);matrix.updateMatrix()
 m.setColorAt(m.count,b.color);m.setMatrixAt(m.count++,matrix.matrix)
 let base=groundHeight(b.p.x,b.p.z)
 if(b.p.y-base<1.65){
 matrix.position.y=base+.019;matrix.rotation.set(-PI/2,0,0);matrix.scale.setScalar(b.scale.x*1.88);matrix.updateMatrix()
 contacts.setMatrixAt(contacts.count++,matrix.matrix)}
 }
 for(let m of [...batches,contacts]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
}
let dirty=true
function stepBlocks(dt){
 pile.clear()
 for(let b of blocks)if(b.sleep&&b.scale.x>.55){let k=cell(b.p);pile.set(k,Math.max(pile.get(k)||0,b.p.y+b.radius*.74))}
 for(let i=blocks.length-1;i>=0;i--){
 let b=blocks[i];if(b.sleep)continue;dirty=true
 let {p,v,rot,spin}=b;b.age+=dt;v.y-=20*dt;p.addScaledVector(v,dt)
 rot.x+=spin.x*dt;rot.y+=spin.y*dt;rot.z+=spin.z*dt
 if(Math.abs(p.x)>46||Math.abs(p.z)>46){blocks.splice(i,1);continue}
 let y=Math.max(groundHeight(p.x,p.z),Math.min(2.18,pile.get(cell(p))||0))+b.radius
 if(p.y<=y&&v.y<0){
 p.y=y
 if(v.y< -8&&b.scale.x>1&&rand()<.17)dust(p.x,p.y,p.z,2,.56)
 v.y*=-.226;v.x*=.62;v.z*=.62;spin.multiplyScalar(.43)
 if(v.y<.81&&v.length()<2.62||b.age>4){b.sleep=true;rot.x=r(-.32,.32);rot.z=r(-.31,.31);v.set(0,0,0)}
 }
 }
}
const inLane=(x,z,w)=>Math.abs(x-laneX)<1.57+w&&z>laneStart&&z<laneEnd
const blocking=b=>b.scale.x>.72&&b.p.y<1.5&&inLane(b.p.x,b.p.z,b.scale.x*.36)
const carBlocking=c=>inLane(c.car.position.x,c.car.position.z,.88+1.34*Math.abs(Math.sin(c.car.rotation.y)))
function updateCars(dt){
 for(let c of cars){
 if(!c.active)continue;dirty=true
 const {car,shadow,v}=c,p=car.position
 v.y-=17*dt;p.addScaledVector(v,dt);car.rotation.y+=dt*c.spin
 car.rotation.z+=dt*c.roll;car.rotation.x+=dt*c.pitch
 if(p.y<.69){p.y=.69;v.y=-v.y*.26;v.x*=.87;v.z*=.87;c.roll*=.52;c.pitch*=.52;c.spin*=.88
 if(Math.abs(v.y)<.55){car.rotation.z*=.83;car.rotation.x*=.84}
 if(v.length()<.25){c.active=false;car.rotation.z=car.rotation.x=0}}
 shadow.position.set(p.x,0,p.z);shadow.rotation.y=car.rotation.y;shadow.scale.setScalar(1/(1+(p.y-.69)*.18))
 }
}
function toss(c,v,clear=false){
 c.v=v;c.active=true;c.spin=r(-1.55,1.55);c.roll=r(-1.55,1.55);c.pitch=r(-.8,.8)
 if(clear)c.spin=.3
}
let clock=0,count=0,ammo=0,chain=0,record=0,lastFall=-10,win=false,notice=0,obstructions=[]
const later=(dt,fn)=>delays.push({at:clock+dt,fn})
function toast(msg,t=2){$('toast').textContent=msg;$('toast').style.opacity=1;notice=t}
function impulse(pos,power){
 for(let q of props){
 let delta=q.p.position.clone().sub(pos);if(q.step||delta.length()>Math.min(6.3,power*.69))continue
 delta.y=0;q.axis=V(delta.z,0,-delta.x).normalize();q.step=.001
 }
 for(let c of cars){
 let d=c.car.position.clone().sub(pos),dist=d.length()
 if(dist>power+1.8)continue
 d.y=0;d.normalize().multiplyScalar(Math.max(2,(power+2-dist)*1.38));d.y=r(3.8,6.6)
 toss(c,d);dust(c.car.position.x,.4,c.car.position.z,8,.83)}
 for(let b of blocks){
 let d=b.p.clone().sub(pos),dist=d.length()
 if(dist>power)continue
 d.x+=r(-1.2,1.2);d.z+=r(-1.2,1.2);d.y=Math.max(.5,d.y+r(.19,1.81));b.v.multiplyScalar(.27).addScaledVector(d.normalize(),(power+.6-dist)*r(.85,1.61))
 b.age=0;b.sleep=false}
}
function burst(pos,n,speed,scale){
 for(let i=0;i<n;i++){
 let v=V(r(-1,1),r(-.46,1.3),r(-1,1)).normalize().multiplyScalar(r(.28,1)*speed)
 fragment(pos.x,pos.y+.32,pos.z,(.09+rand()**2*1.1)*scale,v,one([0,0,1,2]))}
}
const scorchMat=basic(0x191719,{map:shade.map,transparent:true,depthWrite:false,opacity:.94})
const breach=basic(0xffffff,{map:map(512,512,(g,w,h)=>{
 g.translate(256,256)
 let v=g.createRadialGradient(0,0,30,0,0,255)
 v.addColorStop(0,'#100e0df8');v.addColorStop(.48,'#2b28249c');v.addColorStop(1,'#32251600')
 g.fillStyle=v;g.fillRect(-256,-256,512,512)
 for(let j=0;j<36;j++){
 g.rotate(r(.07,.33));g.beginPath();let x=48,y=0
 g.moveTo(x,y);for(let i=0;i<10;i++){x+=r(6,23);y+=r(-23,16);g.lineTo(x,y)}
 g.strokeStyle='#171414bc';g.lineWidth=r(.8,4);g.stroke()
 }
 for(let i=0;i<2;i++){
 g.beginPath()
 for(let j=0;j<50;j++){let a=j*TAU/50,radius=r(62,112)-17*i;g.lineTo(Math.cos(a)*radius,Math.sin(a)*radius)}
 g.closePath();g.fillStyle=i?'#141317':'#655954';g.fill()}
 grain(g,w,h,24)
}),transparent:true,depthWrite:false})

let marks=[]
function damage(b,amt,pos){
 if(b.falling||b.gone)return
 b.health-=amt
 if(b.health<=0){
 b.falling=true;b.t=0;let direction=V(b.x-pos.x,0,b.z-pos.z)
 if(direction.length()<.1)direction.set(r(-1,1),0,r(-1,1))
 b.dir=direction.normalize();b.sign=r(-1,1)
 b.duration=1.89+r(0,.48)
 dust(b.x,1,b.z,16,1.52)
 later(.46,()=>{
 for(let i=0;i<21;i++){
 let a=i%2===0,off=r(-4.7,4.7)
 fragment(b.x+(a?off:5),r(3,b.levels*b.H-.5),b.z+(a?5:off),r(.12,.49),V(r(-2,5),r(-3,3),r(-1,5)),1,one([0x374553,0x7e9eb1,0xd5c4a0,0x4e4943]))
 }
 })
 for(let c of cans)if(Math.hypot(c.x-b.x,c.z-b.z)<8.55)ignite(c,r(.29,.89))
 effect(145,43,2.42,1.64,true)
 }else{
 let dx=pos.x-b.x,dz=pos.z-b.z,f=clamp(Math.floor(pos.y/b.H),0,b.levels-1)
 let side=Math.abs(dx)>Math.abs(dz),yaw=side?Math.sign(dx)*PI/2:dz>0?0:PI
 let hit=face(b.rows[f],breach,side?Math.sign(dx)*5.03:dx,pos.y-b.H*f-.17,side?dz:Math.sign(dz)*5.03,5,5,yaw)
 marks.push(hit);if(pos.y>b.H*b.levels){hit.visible=false;let hole=ground(b.rows[f],breach,dx,b.H+.16,dz,5,5);marks.push(hole)}
 }
}
function ignite(c,delay){
 if(c.lit)return;c.lit=true
 later(delay,()=>{
 c.o.visible=false
 let p=V(c.x,.89,c.z);fire(p,1.15);impulse(p,8.66);burst(p,23,13,.81)
 for(let b of targets){
 let d=Math.hypot(b.x-c.x,b.z-c.z)
 if(d<9.5)damage(b,d<7.28?118:72,p)
 }
 for(let other of cans)if(!other.lit&&Math.hypot(other.x-c.x,other.z-c.z)<9.88)ignite(other,r(.32,.68))
 })
}
function shatter(b,i){
 let row=b.rows[i],p=row.position
 row.visible=false
 for(let j=0;j<26;j++){
 let a=rand()*TAU,l=r(1,5.35),x=p.x+Math.cos(a)*l,z=p.z+Math.sin(a)*l
 let k=r(.7,5.7)*(i===0?1.45:1)
 let v=V(Math.cos(a)*k+b.dir.x*1.93,r(1.4,6.7),Math.sin(a)*k+b.dir.z*1.93)
 let slab=j%5===0
 fragment(x,r(.4,2.3),z,slab?r(1.5,3.26):r(.33,1.45),v,slab?1:one([0,2]),one([...rubbleColors,0xa76e4f,0x574946,0xcab79e]))
 if(j%5===0)dust(x,.46,z,2,1.13)
 }
 if(i===1||i===b.levels-1){
 effect(1310,67,1.54,.84,true)
 impulse(V(p.x,.43,p.z),9.83)
 }
 if(i===1){
 for(let other of targets){
 if(other===b)continue
 const d=Math.hypot(b.x-other.x,b.z-other.z)
 if(d<11.25)damage(other,42,V(b.x,0,b.z))
 }}
}
function stepBuildings(dt){
 for(let q of props)if(q.step>0&&q.step<1){
 dirty=true;q.step=Math.min(1,q.step+dt*1.28)
 q.p.rotation.copy(q.rot);q.p.rotateOnWorldAxis(q.axis,q.step**1.52*(q.h>4?1.29:1.52))
 if(q.step===1){let pos=q.p.position;dust(pos.x,.61,pos.z,4,.73)}
 }
 for(let b of targets)if(b.falling){
 dirty=true;b.t+=dt
 let t=clamp(b.t/b.duration),fall=t*t*b.levels*b.H,tilt=t*t*.55+.055*Math.sin(t*PI)
 for(let [i,row] of b.rows.entries()){
 if(!row.visible)continue
 let h=i*b.H,y=b.base+h-fall
 let shift=(h+b.H)*tilt*.61
 row.position.set(b.x+b.dir.x*shift,y,b.z+b.dir.z*shift)
 row.rotation.set(tilt*b.dir.z,b.sign*t*.14,-tilt*b.dir.x)
 if(y<=-b.H*.79||t===1)shatter(b,i)
 }
 if(t===1){
 b.gone=true;b.falling=false;count++;$('score').textContent=count
 chain=clock-lastFall<3.1?chain+1:1;lastFall=clock;record=Math.max(record,chain)
 if(chain>1)$('chain').textContent=chain+' × 连锁爆破'
 }
 }
 if(clock-lastFall>3.2)$('chain').textContent=''
}
function explode(pos,obj){
 fire(pos,1);impulse(pos,8.4);burst(pos,35,16,1)
 if(obj?.rows)damage(obj,pos.y<3.45?115:62,pos)
 else if(pos.y<.5){
 let mark=ground(world,scorchMat,pos.x,groundHeight(pos.x,pos.z)+.027,pos.z,6.1,6.1);marks.push(mark)}
 for(let b of targets){
 let dist=Math.hypot(Math.max(0,Math.abs(pos.x-b.x)-4.8),Math.max(0,Math.abs(pos.z-b.z)-4.8))
 if(b!==obj&&dist<4.45&&pos.y<b.levels*b.H+1)damage(b,88-9*dist,pos)
 }
 for(let c of cans)if(c.o.visible&&pos.distanceTo(V(c.x,.81,c.z))<5.8)ignite(c,c===obj?.02:r(.12,.35))
}

// Ray selection and evacuation lane
const ray=new T.Raycaster(),screen=new T.Vector2(),cursor=$('aim'),icons=[]
function warning(ob){
 let loc=ob.pos.clone().add(V(0,ob.body.car?1.1:.55,0)).project(camera)
 if(loc.z>1){loc.x=-loc.x;loc.y=-1}
 loc.x=clamp(loc.x,-1+52/W,1-52/W);loc.y=clamp(loc.y,-1+180/H,1-224/H)
 return loc
}
function hitTest(x,y,clear=false){
 screen.set(x*2-1,1-y*2);ray.setFromCamera(screen,camera)
 let point=null,pick=null,near=103
 function check(cx,cy,cz,w,h,d,obj){
 let q=ray.ray.intersectBox(new T.Box3(V(cx-w/2,cy-h/2,cz-d/2),V(cx+w/2,cy+h/2,cz+d/2)),V())
 if(!q)return;let len=camera.position.distanceTo(q)
 if(len<near){point=q;pick=obj;near=len}
 }
 if(clear){
 let min=60
 for(let ob of obstructions){
 let loc=warning(ob)
 let d=Math.hypot(((loc.x+1)*.5-x)*W,((1-loc.y)*.5-y)*H)
 if(d<min){min=d;point=ob.pos;pick=ob.body}
 }
 if(pick)return{point:point.clone(),pick}
 }
 for(let b of targets)if(!b.gone&&!b.falling)check(b.x,b.levels*b.H*.5,b.z,9.93,b.levels*b.H+.42,9.93,b)
 for(let c of cans)if(c.o.visible)check(c.x,.81,c.z,1.06,1.59,1.06,c)
 for(let c of cars){let p=c.car.position,a=c.car.rotation.y
 check(p.x,p.y,p.z,1.99+2.99*Math.abs(Math.sin(a)),1.69,1.99+2.99*Math.abs(Math.cos(a)),c)}
 for(let b of blocks)if(b.scale.x>.51)check(b.p.x,b.p.y,b.p.z,...b.scale.toArray(),b)
 const floor=ray.ray.intersectPlane(new T.Plane(V(0,1,0),0),V())
 if(floor&&floor.distanceTo(camera.position)<near){point=floor;pick=null}
 return{point,pick}
}
function clearZone(pos){
 wave(pos,true);effect(270,1030,.44,.136);effect(2000,233,.63,.39,true)
 let n=0
 for(let i=blocks.length-1;i>=0;i--){
 let b=blocks[i]
 if(b.p.distanceTo(pos)<7.6){
 if(n%9===0)dust(b.p.x,.29,b.p.z,1,.48)
 blocks.splice(i,1);n++}
 }
 for(let c of cars)if(pos.distanceTo(c.car.position)<6.85){
 let sign=c.car.position.x>laneX?1:-1,x=c.car.position.x
 toss(c,V(sign*Math.max(6,1.69*(4.84-Math.abs(x-laneX))),5.4,0),true);n++}
 dirty=true
 if(!n)toast('对准碎块或车辆清障',1.32)
}
function shoot(clear=false){
 if(win){win=false;stable=0;$('done').hidden=true}
 const {point,pick}=hitTest(mouseX,mouseY,clear)
 if(clear){
 if(!point&&obstructions.length)clearZone(obstructions[0].pos)
 else if(point)clearZone(point)
 else toast('对准路面清障',1.3)
 return}
 recoil=1;ammo++;effect(256,44,.31,.53);effect(4300,390,.36,.78,true)
 const origin=V(.22,-.18,-1.08).applyQuaternion(camera.quaternion).add(camera.position)
 const dest=point||ray.ray.at(84,V())
 let sprite=new T.Sprite(new T.SpriteMaterial({map:glowMap,color:0xffb446,blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
 sprite.position.copy(origin);sprite.scale.setScalar(.9);world.add(sprite)
 shots.push({dest,origin,pick,sprite,t:0,duration:clamp(dest.distanceTo(origin)/100,.06,.54),ground:!!point})
}
function stepShots(dt){
 for(let i=shots.length-1;i>=0;i--){
 let q=shots[i];q.t+=dt
 q.sprite.position.lerpVectors(q.origin,q.dest,clamp(q.t/q.duration))
 if(q.t>=q.duration){
 world.remove(q.sprite);q.sprite.material.dispose();shots.splice(i,1)
 if(q.ground)explode(q.dest,q.pick)
 else toast('瞄准街角建筑或红色爆破桶',1.5)
 }else if(rand()<.69){
 let p=q.sprite.position;particle(p.x,p.y,p.z,0,.18,0,.36,.26,0xffddab)}
 }
}
let blocked=false,stable=0
function checkLane(dt){
 obstructions=[]
 for(let b of blocks)if(blocking(b))obstructions.push({body:b,pos:b.p})
 for(let c of cars)if(carBlocking(c)&&c.car.position.y<1.82)obstructions.push({body:c,pos:c.car.position})
 let bad=obstructions.length>0
 if(bad!==blocked){
 blocked=bad;$('status').classList.toggle('bad',bad)
 $('status').querySelector('svg').innerHTML=bad?'<path d="M12 2L1 21h22zM12 9v4m0 4v.1"/>':'<path d="M4 5h16v14H4z" stroke-width="1.7"/><path d="M8 12l3 3 5-6"/>'
 $('route').textContent=blocked?'路线受阻 · '+(touch?'长按':'右键')+'清障':'疏散路线畅通'
 edgeMat.color.set(bad?0xff4939:0x5affcb);routeMat.color.set(bad?0xff4226:0x09eba1)
 arrowMat.color.set(bad?0xffded0:0xe1fff6)
 }
 if(!bad&&count===targets.length&&!shots.length&&!delays.length&&!blocks.some(b=>!b.sleep)&&!cars.some(c=>c.active)){
 stable+=dt
 if(stable>.32&&!win){
 win=true;$('done').hidden=false;$('total').textContent=ammo+' 发 · 最高 '+record+' 连锁'
 effect(660,820,.28,.12);effect(940,1140,.41,.13,false,.13)}
 }else stable=0
}
function markers(){
 let used=0
 function pin(point,bad){
 const v=bad?warning(point):point.clone().project(camera)
 if(!bad&&(v.z>=1||v.z< -1||Math.abs(v.x)>1||Math.abs(v.y)>1))return
 if(!icons[used]){
 let el=document.createElement('div');el.className='pin';$('markers').appendChild(el);icons.push(el)}
 let el=icons[used++];el.hidden=false
 if(el.bad!==bad){el.bad=bad;el.innerHTML=bad?'<svg viewBox="0 0 28 32"><path fill="#fb4531" d="M4 3h20v19h-6l-4 6-4-6H4z"/><path stroke="#fff" stroke-width="3" d="M14 7v6m0 4v.1"/></svg>':'<svg viewBox="0 0 28 32"><path fill="#151a20bb" stroke="#ffc440" stroke-width="2" d="m14 5 9 9-9 9-9-9z"/><path fill="#ffc440" d="m14 10 4 4-4 4-4-4z"/></svg>'}
 el.style.left=(v.x+1)*W/2+'px';el.style.top=(1-v.y)*H/2+'px'
 }
 let listed=[]
 for(let ob of obstructions){
 if(listed.every(p=>p.distanceTo(ob.pos)>3.25)){
 listed.push(ob.pos);pin(ob,true)}
 }
 for(let b of targets)if(!b.falling&&!b.gone){
 let norm=camera.position.clone().sub(V(b.x,0,b.z));norm.y=0;norm.multiplyScalar(5.21/Math.max(Math.abs(norm.x),Math.abs(norm.z),1))
 let point=camera.position.y>b.levels*b.H+3?V(b.x,b.levels*b.H+.7,b.z):V(b.x,Math.min(5.76,b.levels*3),b.z).add(norm)
 let v=point.clone().project(camera)
 if(Math.abs(v.x)<1&&Math.abs(v.y)<1){
 let obj=hitTest(.5+v.x*.5,.5-v.y*.5).pick
 if(obj===b)pin(point,false)
 }
 }
 while(used<icons.length)icons[used++].hidden=true
}
const startAz=Math.atan2(22,30.5),startDist=Math.hypot(22,30.5)
let az,pitch,dist,yawGoal,elGoal,zoomGoal,touch=matchMedia('(pointer: coarse)').matches
const aimAt=V(),drag=new Map()
function positionCamera(dt,snap=false){
 const k=snap?1:1-Math.exp(-dt*16)
 az+=(yawGoal-az)*k;pitch+=(elGoal-pitch)*k;dist+=(zoomGoal-dist)*k
 let diff=Math.abs(Math.atan2(Math.sin(az-startAz),Math.cos(az-startAz)))
 let lift=clamp((diff-.21)*1.35)
 let radius=dist*(1-lift*.08)+clamp((diff-1.35)*.83)*9
 let elev=Math.max(pitch,-.07+lift*.91+clamp((diff-1.47)/.63)*.29,-.07+clamp((dist-38)/12)*.69)
 let hRadius=radius*Math.cos(elev)
 let center=-4-2.7*clamp((elev-.69)*1.98);aimAt.set(center,5.75,center)
 camera.position.set(aimAt.x+hRadius*Math.sin(az),Math.max(1.86,aimAt.y+Math.sin(elev)*radius),aimAt.z+hRadius*Math.cos(az))
 camera.lookAt(aimAt);camera.updateMatrixWorld()
}
function updateAim(x,y){
 mouseX=x/W;mouseY=y/H;cursor.style.left=x+'px';cursor.style.top=y+'px'
}
function reset(){
 seed=1723;count=chain=record=ammo=clock=stable=notice=recoil=0;lastFall=-10;win=false;dirty=true
 slow=false;$('slow').classList.remove('on');$('done').hidden=true;$('score').textContent='0';$('chain').textContent='';$('toast').style.opacity=0
 az=yawGoal=startAz;pitch=elGoal=-.047;dist=zoomGoal=startDist
 updateAim(W*.5,H*.5);positionCamera(0,true)
 for(let b of targets){
 b.falling=b.gone=false;b.health=b.maxHealth=b.style===2||b.style===4?165:100
 for(let [i,o] of b.rows.entries()){o.visible=true;o.position.set(b.x,b.base+i*b.H,b.z);o.rotation.set(0,0,0)}
 }
 for(let c of cans){c.o.visible=true;c.lit=false}
 for(let c of cars){c.active=false;c.car.position.set(c.x,.69,c.z);c.car.rotation.set(0,c.yaw,0);c.shadow.position.set(c.x,0,c.z);c.shadow.scale.setScalar(1);c.shadow.rotation.y=c.yaw}
 for(let q of props){q.p.rotation.copy(q.rot);q.step=0}
 for(let mark of marks)mark.removeFromParent()
 
 for(let q of shots){q.sprite.material.dispose();q.sprite.removeFromParent()}
 for(let p of pulses){p.o.removeFromParent();p.o.material.dispose();p.o.geometry.dispose()}
 marks.length=fx.length=shots.length=blocks.length=delays.length=pulses.length=0;lampFX.intensity=0
 scatter();checkLane(0);paintDebris()
 lastMirror=-1000;if(audio){master.disconnect();audio.close();audio=null}
}
function toggleSlow(){slow=!slow;$('slow').classList.toggle('on',slow);toast(slow?'慢动作  × 0.25':'正常速度  × 1',1.1)}
function toggleSound(){soundOn=!soundOn;$('sound').className=soundOn?'on':'off';if(audio)master.gain.value=soundOn?.53:0;if(soundOn){unlock();effect(375,695,.21,.114)}}
$('reset').onclick=$('again').onclick=reset;$('slow').onclick=toggleSlow;$('sound').onclick=toggleSound
if(touch)$('hints').innerHTML='<span>轻触爆破</span><span>长按清障</span><span>拖动环绕</span><span>双指缩放</span>'
window.onkeydown=e=>{
 if(e.repeat)return
 if(e.code==='Space'){e.preventDefault();toggleSlow()}
 if(e.code==='KeyR')reset()
 if(e.code==='KeyM')toggleSound()
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
 unlock();canvas.setPointerCapture(e.pointerId)
 updateAim(e.clientX,e.clientY)
 let d={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false,right:e.button===2}
 drag.set(e.pointerId,d)
 if(drag.size>1)for(let g of drag.values())g.moved=true
 if(e.pointerType==='touch')d.timer=setTimeout(()=>{if(!d.moved){d.moved=true;shoot(true)}},470)
}
canvas.onpointermove=e=>{
 cursor.hidden=false;let d=drag.get(e.pointerId)
 if(!d){updateAim(e.clientX,e.clientY);return}
 let x=e.clientX,y=e.clientY
 if(Math.hypot(x-d.startX,y-d.startY)>4)d.moved=true
 if(drag.size>1){
 let g=Array.from(drag.values()).find(p=>p!==d)
 zoomGoal=clamp(zoomGoal+(Math.hypot(g.x-d.x,g.y-d.y)-Math.hypot(g.x-x,g.y-y))*.053,20,50)
 }else if(d.moved){
 yawGoal-=(x-d.x)*.0041;elGoal=clamp(elGoal+(y-d.y)*.0041,-.091,1.37)
 updateAim(W*.5,H*.5)}
 d.x=x;d.y=y
}
canvas.onpointerup=e=>{
 let d=drag.get(e.pointerId);if(!d)return;clearTimeout(d.timer)
 if(!d.moved){updateAim(e.clientX,e.clientY);shoot(d.right)}
 drag.delete(e.pointerId)
}
canvas.onpointercancel=e=>{clearTimeout(drag.get(e.pointerId)?.timer);drag.delete(e.pointerId)}
canvas.onpointerleave=()=>{if(!drag.size)updateAim(W*.5,H*.5)}
canvas.onwheel=e=>{e.preventDefault();zoomGoal=clamp(zoomGoal*Math.exp(e.deltaY*.0011),20,50) }
function step(dt){
 clock+=dt
 for(let i=delays.length-1;i>=0;i--)if(delays[i].at<=clock)delays.splice(i,1)[0].fn()
 stepShots(dt);stepBuildings(dt);stepBlocks(dt);updateCars(dt);updateFX(dt);checkLane(dt)
}
let last=performance.now(),frame=0,lastMirror=0
function draw(now){
 let real=clamp((now-last)*.001,0,.083);last=now
 let moving=Math.abs(yawGoal-az)+Math.abs(elGoal-pitch)+Math.abs(zoomGoal-dist)>.00005
 positionCamera(real)
 let remaining=real*(slow?.25:1)
 while(remaining>0){let dt=Math.min(remaining,1/60);step(dt);remaining-=dt}
 if(notice>0){notice-=real;if(notice<=0)$('toast').style.opacity=0}
 recoil*=Math.exp(-real*9)
 paintFX();if(dirty){paintDebris();renderer.shadowMap.needsUpdate=true}
 markers()
 const hovered=hitTest(mouseX,mouseY).pick
 cursor.classList.toggle('hot',!!hovered)
 const hint=hovered?.o?'连锁引爆':hovered?.health<hovered?.maxHealth?'结构剩余 '+Math.ceil(100*hovered.health/hovered.maxHealth)+'%':''
 if(cursor.dataset.hint!==hint)cursor.dataset.hint=hint
 routeMat.opacity=.29+.055*Math.sin(clock*3)
 if(!frame||moving||((dirty||lampFX.intensity>1)&&now-lastMirror>49)||now-lastMirror>530){
 mirror.copy(camera);mirror.position.y=-camera.position.y;mirror.lookAt(aimAt.x,-aimAt.y,aimAt.z)
 asphalt.visible=false;renderer.setRenderTarget(reflection);renderer.clear();renderer.render(world,mirror);renderer.setRenderTarget(null);asphalt.visible=true;lastMirror=now
 }
 renderer.clear();renderer.render(world,camera);drawGun()
 dirty=false;frame++
 requestAnimationFrame(draw)
}
reset();draw(performance.now());$('load').hidden=true
