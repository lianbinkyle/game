import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
export {T}
export const {cos,sin,abs,min,max,floor,hypot,atan2,sqrt,PI}=Math,TAU=PI*2
export const clamp=(x,a,b)=>max(a,min(b,x)),lerp=(a,b,t)=>a+t*(b-a),smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export const delta=(a,b)=>atan2(sin(b-a),cos(b-a))
export function rng(seed=1){return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296}}
export const V=(...a)=>new T.Vector3(...a)
export const road=s=>10*(1-cos(s/18))+11*(1-cos(s/43))
export const slope=s=>10/18*sin(s/18)+11/43*sin(s/43)
export const path=s=>road(s)-21-4*sin(s/8)-2*cos(s/14)
export function height(x,s){
 let a=x-road(s),edge=smooth(5,43,abs(a))
 return .92*sin(s/22)+1.6*sin(s/58)+edge*(1.6*sin(x*.115+s*.056)+.52*cos(s/7+x/8))+
   smooth(32,88,abs(a))*(4+3*sin(s/17+x*.022)+1.5*cos(x*.21))
}
export const pos=(x,s,y=0)=>V(x,height(x,s)+y,-s)
export const group=(parent,x=0,y=0,z=0)=>{let o=new T.Group();o.position.set(x,y,z);parent?.add(o);return o}
const paints=new Map()
export function mat(color,shine=0){
 if(color?.isMaterial)return color
 const id=color+'-'+shine
 if(!paints.has(id))paints.set(id,shine?new T.MeshPhongMaterial({color,shininess:shine,specular:0x646a76}):new T.MeshLambertMaterial({color}))
 return paints.get(id)
}
const shapes=new Map()
function cached(key,create){if(!shapes.has(key))shapes.set(key,create());return shapes.get(key)}
export function mesh(p,g,color,x=0,y=0,z=0){
 let obj=new T.Mesh(g,mat(color));p?.add(obj);obj.position.set(x,y,z);obj.castShadow=true;obj.receiveShadow=true;return obj
}
export function box(p,c,x,y,z,w,h,d,r=0){
 let geom=r?cached([w,h,d,r].join(),()=>new RoundedBoxGeometry(w,h,d,2,r)):cached('cube',()=>new T.BoxGeometry())
 let obj=mesh(p,geom,c,x,y,z);if(!r)obj.scale.set(w,h,d);return obj
}
export function orb(p,c,x,y,z,w,h,d,n=1){
 let obj=mesh(p,cached('ball'+n,()=>n>2?new T.SphereGeometry(1,n,12):new T.IcosahedronGeometry(1,n)),c,x,y,z)
 obj.scale.set(w,h,d);return obj
}
export function cyl(p,c,x,y,z,rt,rb,h,n=12){
 let obj=mesh(p,cached('c'+[rt/rb,n].join(),()=>new T.CylinderGeometry(rt/rb,1,1,n)),c,x,y,z)
 obj.scale.set(rb,h,rb);return obj
}
export function tube(p,c,a,b,r,top=r,n=8){
 let v=b.clone().sub(a),o=cyl(p,c,0,0,0,top,r,v.length(),n);o.position.lerpVectors(a,b,.5);o.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return o
}
export function ring(p,c,x,y,z,r,t,n=24){
 return mesh(p,cached('ring'+[r,t,n].join(),()=>new T.TorusGeometry(r,t,6,n)),c,x,y,z)
}
export const plain=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
export const clock={value:0}
export const focus={value:V()}
export function wind(strength,cap){
 const m=plain.clone()
 m.customProgramCacheKey=()=>strength+'wind'+cap
 m.onBeforeCompile=shader=>{
  shader.uniforms.tWind=clock
  shader.uniforms.focusWorld=focus
  const tall=cap>3,stem=cap>1&&!tall
  const varying='varying vec3 ink;varying float hiddenPart;\n'
  shader.vertexShader=varying+'uniform vec3 focusWorld;uniform float tWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  vec3 transformed=vec3(position);
  vec3 base=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  ink=base+position;
  vec2 axis=focusWorld.xz-cameraPosition.xz;
  float nearT=clamp(dot(base.xz-cameraPosition.xz,axis)/max(.01,dot(axis,axis)),0.,1.);
  float gap=length(base.xz-mix(cameraPosition.xz,focusWorld.xz,nearT));
  hiddenPart=0.;
  ${tall?'hiddenPart=1.-smoothstep(.43,.99,gap);':stem?'transformed.y*=mix(.08,1.,smoothstep(.56,1.43,gap));':''}
  float a=tWind*1.73+base.x*.25+base.z*.52+position.y*.26;
  transformed.x+=${strength.toFixed(4)}*min(position.y,${cap.toFixed(2)})*(sin(a)+.42*cos(a*2.33));`)
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  if(hiddenPart>0.&&fract(dot(floor(gl_FragCoord.xy),vec2(.3053,.674)))<hiddenPart)discard;
  ${tall?`vec3 p=ink*vec3(10.,14.,11.);
  p.x+=sin(ink.y*3.)*.73;
  p.y+=p.x*.43+p.z*.23;
  vec3 dab=floor(p*vec3(.28,1.,.51));
  float tone=fract(sin(dot(dab,vec3(11.2,51.38,6.4)))*838.317);
  diffuseColor.rgb*=.84+.32*tone;
  `:stem?'diffuseColor.rgb+=.19*max(vec3(0.),diffuseColor.rgb-.1);':''}
  `)
 }
 return m
}
// Flatten rigid parts to one vertex-coloured buffer for each animated assembly.
export function bake(root,material=plain){
 let xyz=[],norm=[],rgb=[],indices=[]
 const normal=new T.Matrix3(),v=V()
 root.updateMatrixWorld(true)
 let inv=root.matrixWorld.clone().invert()
 root.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry,idx=g.index,p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color,base=xyz.length/3,co=o.material.color
  let mx=inv.clone().multiply(o.matrixWorld);normal.getNormalMatrix(mx)
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).applyMatrix4(mx);xyz.push(v.x,v.y,v.z)
   v.fromBufferAttribute(n,i).applyNormalMatrix(normal);norm.push(v.x,v.y,v.z)
   if(c)rgb.push(c.getX(i)*co.r,c.getY(i)*co.g,c.getZ(i)*co.b);else rgb.push(co.r,co.g,co.b)
  }
  for(let i=0;i<(idx?idx.count:p.count);i++)indices.push(base+(idx?idx.getX(i):i))
 })
 const g=new T.BufferGeometry()
 for(let [name,data] of [['position',xyz],['normal',norm],['color',rgb]])g.setAttribute(name,new T.Float32BufferAttribute(data,3))
 g.setIndex(indices);root.clear();return mesh(root,g,material)
}
export function instances(parent,geometry,material,list,shadow=false){
 if(!list.length)return
 let o=new T.InstancedMesh(geometry,material,list.length),dummy=new T.Object3D()
 list.forEach(([x,y,z,scale=1,yaw=0,h=scale,tint],i)=>{
  dummy.position.set(x,y,z);dummy.scale.set(scale,h,scale);dummy.rotation.y=yaw;dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix)
  if(tint)o.setColorAt(i,new T.Color(tint))
 })
 o.castShadow=shadow;o.receiveShadow=true;parent.add(o);return o
}
export function geometry(vertices,colors,indices){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 if(indices)g.setIndex(indices)
 g.computeVertexNormals();return g
}
export function contact(parent,w,d){
 const m=new T.ShaderMaterial({
  vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.09,.045,.16,.67*(1.-smoothstep(.25,1.,length(v))));}',
  depthWrite:false,transparent:true
 })
 let o=mesh(parent,new T.PlaneGeometry(w,d),m,0,.09,0);o.rotation.x=-PI/2;o.castShadow=o.receiveShadow=false
}