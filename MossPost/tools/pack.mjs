import fs from 'node:fs'
import {MeshoptEncoder as opt} from 'meshoptimizer'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
await opt.ready
const dst='www/assets/',src=JSON.parse(fs.readFileSync('art/meshes.json')),meta={},bin=[]
let offset=0
// The two parcels on the left leave together at the greenhouse.
const [cargo,ids]=src.load[0],first=[],second=[]
for(let i=0;i<ids.length;i+=3){
  const tri=ids.slice(i,i+3)
  ;(cargo[tri[0]][0]<.10?first:second).push(...tri)
}
src.parcel=[[cargo,first]]
src.load=[[cargo,second]]
for(const [name,levels] of Object.entries(src)){
  meta[name]=levels.map(([verts,indices])=>{
    // A collapsed stalk may retain two coincident faces with opposite normals.
    for(let i=0;i<indices.length;i+=3){
      const tri=indices.slice(i,i+3).map(j=>verts[j])
      if(tri.every(v=>v[3]||v[4]||v[5]))continue
      const [a,b,c]=tri,u=b.map((x,j)=>x-a[j]),v=c.map((x,j)=>x-a[j])
      const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
      const len=Math.hypot(...n)
      for(let pt of tri)if(!pt[3]&&!pt[4]&&!pt[5])pt.splice(3,3,...(len?n.map(x=>Math.round(127*x/len)):[0,0,127]))
    }
    const idx=new Uint32Array(indices),[map,count]=opt.reorderMesh(idx,true,false)
    const data=Buffer.alloc(count*20)
    for(const [i,v] of verts.entries()){
      if(i>=map.length||map[i]>=count)continue
      let p=map[i]*20
      for(let j=0;j<3;j++)data.writeFloatLE(v[j],p+j*4)
      for(let j=0;j<3;j++)data.writeInt8(v[3+j],p+12+j)
      for(let j=0;j<4;j++)data[p+16+j]=v[6+j]
    }
    if(count>65535)throw Error(name)
    const ix=Buffer.from(Uint16Array.from(idx).buffer), record=[offset,count,idx.length]
    offset+=data.length+ix.length
    bin.push(data,ix)
    if(offset%4){bin.push(Buffer.alloc(2));offset+=2}
    return record
  })
}
fs.writeFileSync(dst+'mesh.bin',Buffer.concat(bin))
fs.writeFileSync(dst+'mesh.json',JSON.stringify(meta))
fs.copyFileSync('node_modules/gl-matrix/gl-matrix-min.js','www/matrix.js')
console.log('Packed',offset,'bytes')
if(!process.argv.includes('--mesh')){
  const enc=process.env.ASTCENC||'node_modules/@gpu-tex-enc/astc/bin/'+(process.platform=='win32'?'win32-x64/astcenc-sse2.exe':'linux-x64/astcenc-sse2')
  execFileSync('python',['tools/mips.py'])
  for(let name of ['soil','relief','grain','illum','probe']){
    const file=dst+name
    const levels=[]
    for(let i=0;i<5;i++){
      const base=i?'build/'+name+i:file
      execFileSync(enc,['-cl',base+'.png',base+'.astc','6x6','-fast','-silent'])
      levels.push(fs.readFileSync(base+'.astc'))
    }
    fs.writeFileSync(file+'.astc',Buffer.concat(levels))
    if(name!=='probe')fs.unlinkSync(file+'.png')
  }
}
