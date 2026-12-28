'use strict';
const {mat4:M,vec4:V}=glMatrix
const $=id=>document.getElementById(id)
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const PI=Math.PI,{sin,cos,atan2,abs,hypot}=Math
async function read(url,bin=false){
  if(window.pack){
    const s=pack[url]
    if(s===undefined)throw Error('Missing '+url)
    return bin?Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer:s
  }
  const r=await fetch(url)
  if(!r.ok)throw Error(url+' '+r.status)
  return bin?r.arrayBuffer():r.text()
}
async function engine(canvas){
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'})
  if(!gl)throw Error('请启用 WebGL2 或更新系统 WebView')
  const ext=gl.getExtension('WEBGL_compressed_texture_astc')
  const gpu=gl.getExtension('WEBGL_debug_renderer_info')
  const stats={gpu:gpu?gl.getParameter(gpu.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),tex:0,format:ext?'ASTC 6×6':'RGBA8',calls:0,tri:0}
  const T=gl.TEXTURE_2D,F=gl.FRAMEBUFFER,AB=gl.ARRAY_BUFFER,EB=gl.ELEMENT_ARRAY_BUFFER
  function tex(filter,repeat=false){
    let t=gl.createTexture()
    gl.bindTexture(T,t)
    gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,filter)
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,filter)
    for(let p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(T,p,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE)
    return t
  }
  async function asset(name,i){
    gl.activeTexture(gl.TEXTURE0+i)
    let t=tex(gl.LINEAR,name==='grain')
    const base='assets/'+name
    if(ext){
      try{
        const data=new Uint8Array(await read(base+'.astc',true))
        const size=p=>data[p]+256*data[p+1]+65536*data[p+2]
        gl.activeTexture(gl.TEXTURE0+i)
        gl.bindTexture(T,t)
        let at=0,level=0
        while(at<data.length){
          const w=size(at+7),h=size(at+10),end=at+16+Math.ceil(w/6)*Math.ceil(h/6)*16
          if(!w||!h||end>data.length)throw Error('ASTC mip level')
          gl.compressedTexImage2D(T,level++,ext.COMPRESSED_RGBA_ASTC_6x6_KHR,w,h,0,data.subarray(at+16,end))
          at=end
        }
        gl.texParameteri(T,gl.TEXTURE_MAX_LEVEL,level-1)
        gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
        if(!gl.getError()){stats.tex+=data.length-16*level;return}
      }catch{}
      gl.deleteTexture(t)
      gl.activeTexture(gl.TEXTURE0+i)
      t=tex(gl.LINEAR,name==='grain')
      stats.format='混合'
    }
    const img=new Image(),file=base+(name==='probe'?'.png':'.jpg')
    img.src=window.pack?'data:image/'+(name==='probe'?'png':'jpeg')+';base64,'+pack[file]:file
    await img.decode()
    gl.activeTexture(gl.TEXTURE0+i)
    gl.bindTexture(T,t)
    gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.generateMipmap(T)
    stats.tex+=Math.round(img.width*img.height*16/3)
  }
  const names=['soil','relief','grain','illum','probe']
  const [models,mesh,world,hmap,vs,fs,ss,pv,pf]=await Promise.all([
    read('assets/mesh.json').then(JSON.parse),read('assets/mesh.bin',true),read('assets/world.json').then(JSON.parse),
    read('assets/height.bin',true),...['scene.vert','scene.frag','shadow.frag','screen.vert','screen.frag'].map(f=>read(f)),...names.map(asset)])
  gl.activeTexture(gl.TEXTURE8)
  const heights=new Float32Array(hmap)
  function program(a,b){
    const p=gl.createProgram()
    for(let [type,src] of [[gl.VERTEX_SHADER,a],[gl.FRAGMENT_SHADER,b]]){
      const s=gl.createShader(type)
      gl.shaderSource(s,src);gl.compileShader(s)
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p,s)
    }
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p))
    let loc={}
    for(let j=0;j<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);j++){
      let name=gl.getActiveUniform(p,j).name
      loc[name]=gl.getUniformLocation(p,name)
    }
    return {p,...loc}
  }
  let scene=program(vs,fs),shadow=program(vs,ss),post=program(pv,pf)
  gl.useProgram(scene.p)
  names.forEach((name,i)=>gl.uniform1i(scene[name],i))
  gl.uniform1i(scene.shadowTex,5)
  gl.useProgram(post.p)
  gl.uniform1i(post.frame,6);gl.uniform1i(post.depth,7)
  const identity=M.create(),groups={},all=[]
  function buf(kind,data){
    let b=gl.createBuffer()
    gl.bindBuffer(kind,b);gl.bufferData(kind,data,gl.STATIC_DRAW)
    return b
  }
  function geometry(vertices,indices){
    let vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    buf(AB,vertices);buf(EB,indices)
    function attr(i,n,type,s,o,norm=false){
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,n,type,norm,s,o)
    }
    attr(0,3,gl.FLOAT,20,0);attr(1,3,gl.BYTE,20,12,true);attr(2,4,gl.UNSIGNED_BYTE,20,16)
    const ib=buf(AB,6*4*4096)
    attr(3,4,gl.FLOAT,24,0);attr(4,2,gl.FLOAT,24,16)
    gl.vertexAttribDivisor(3,1);gl.vertexAttribDivisor(4,1)
    gl.bindVertexArray(null)
    const o={vao,ib,count:indices.length,data:new Float32Array(6*4096),n:0}
    all.push(o)
    return o
  }
  for(let [name,levels] of Object.entries(models)){
    groups[name]=levels.map(([off,n,k])=>geometry(new Uint8Array(mesh,off,n*20),new Uint16Array(mesh,off+n*20,k)))
  }
  // Shared 169 × 337 height samples split into seven strips. UVs derive from world XY.
  let strips=[]
  for(let start=0;start<336;start+=48){
    const data=new ArrayBuffer(169*49*20),u=new Uint8Array(data),f=new Float32Array(data),indices=[]
    for(let j=0;j<=48;j++)for(let i=0;i<169;i++){
      let k=j*169+i,id=start*169+k,p=k*5
      f[p]=i/6-14;f[p+1]=(j+start)/6-16;f[p+2]=heights[id]
      let a=(heights[id-1]-heights[id+1])*3||0,b=(heights[id-169]-heights[id+169])*3||0,c=127/hypot(a,b,1)
      u.set([a*c,b*c,c,0,255,255,255,9],k*20+12)
      if(i<168&&j<48&&!(i%2)&&!(j%2))indices.push(k,k+2,k+340,k,k+340,k+338)
    }
    strips.push([start/6-12,geometry(u,new Uint16Array(indices))])
  }
  function add(o,x=0,y=0,z=0,a=0,s=1){
    const p=o.n++*6
    o.data[p]=x;o.data[p+1]=y;o.data[p+2]=z;o.data[p+3]=s;o.data[p+4]=cos(a);o.data[p+5]=sin(a)
  }
  function flush(o){
    gl.bindBuffer(AB,o.ib)
    gl.bufferSubData(AB,0,o.data,0,o.n*6)
  }
  function draw(o){
    if(!o.n)return
    gl.bindVertexArray(o.vao)
    gl.drawElementsInstanced(gl.TRIANGLES,o.count,gl.UNSIGNED_SHORT,0,o.n)
    stats.calls++;stats.tri+=o.n*o.count/3
  }
  function target(size,w,h,onlyDepth){
    let fb=gl.createFramebuffer()
    gl.bindFramebuffer(F,fb)
    let color
    if(!onlyDepth){
      color=tex(gl.LINEAR)
      gl.texImage2D(T,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
      gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,color,0)
    }else{gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
    let depth=tex(onlyDepth?gl.LINEAR:gl.NEAREST)
    gl.texImage2D(T,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null)
    gl.framebufferTexture2D(F,gl.DEPTH_ATTACHMENT,T,depth,0)
    if(onlyDepth)gl.texParameteri(T,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
    if(gl.checkFramebufferStatus(F)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer')
    gl.bindFramebuffer(F,null)
    return {fb,color,depth,w,h}
  }
  let buffers=[],quality=1,ratio=1
  function resize(q=quality,r=ratio){
    quality=q;ratio=r
    const scale=Math.min(devicePixelRatio,[960,1344,1920][q]/Math.max(innerWidth,innerHeight))*r
    let w=canvas.width=Math.round(innerWidth*scale),h=canvas.height=Math.round(innerHeight*scale)
    for(let b of buffers){
      gl.deleteFramebuffer(b.fb);gl.deleteTexture(b.depth);if(b.color)gl.deleteTexture(b.color)
    }
    gl.activeTexture(gl.TEXTURE8)
    let size=[512,1024,1536][q]
    buffers=[target(0,size,size,true),target(0,w,h,false)]
    for(let [i,t] of [buffers[0].depth,buffers[1].color,buffers[1].depth].entries()){
      gl.activeTexture(gl.TEXTURE5+i);gl.bindTexture(T,t)
    }
    stats.mb=+((stats.tex+size*size*4+w*h*8)/1048576).toFixed(2)
    stats.res=w+'×'+h
  }
  window.addEventListener('resize',()=>resize())
  const vp=M.create(),lp=M.create(),view=M.create(),proj=M.create(),pos=V.create()
  const objects=world.map(([name,x,y,z,a,s])=>({name,x,y,z,a,s,levels:groups[name],r:s*({sprig:3,fern:1.2,cottage:3.9,mail:1.6,tuft:.43,clover:.53}[name]||1.12)}))
  function project(x,y,z){
    V.set(pos,x,y,z,1);V.transformMat4(pos,pos,vp)
    return [.5+.5*pos[0]/pos[3],.5-.5*pos[1]/pos[3],pos[3]]
  }
  function render(car,eye,look,clock,rain){
    const [sm,rt]=buffers,{x,y,z,body,wheels,loaded}=car,ar=rt.w/rt.h
    M.perspective(proj,2*Math.atan(.581/Math.min(1.65,Math.max(ar,1.08))),ar,.2,32)
    M.lookAt(view,eye,look,[0,0,1]);M.multiply(vp,proj,view)
    M.ortho(lp,-8,8,-8,8,.5,36)
    M.lookAt(view,[x+9.9,y-5.56,z+14.22],[x,y+2,z],[0,0,1]);M.multiply(lp,lp,view)
    stats.tri=stats.calls=0
    for(let o of all)o.n=0
    for(let o of objects){
      let {x:ox,y:oy,z:oz,a,s,r,levels,name}=o
      if(name==='meadow')continue
      if(name==='water'||name==='bridge'){if(abs(y-5)<19)add(levels[0],ox,oy,oz,a,s);continue}
      let dx=ox-x,dy=oy-y,d2=dx*dx+dy*dy
      if(d2>([12,16,19][quality]+r)**2||d2>45&&s<.19)continue
      V.set(pos,ox,oy,oz,1);V.transformMat4(pos,pos,vp)
      const w=pos[3]
      if(d2>26&&(w< -r||abs(pos[0])>w+r*proj[0]*1.45||abs(pos[1])>w+r*proj[5]*1.45))continue
      if(w<5.3&&abs(pos[0])<2.3+r&&r>1.35&&d2>4.6)continue
      const lod=levels.length>1&&d2>([2.8,4.25,6.1][quality]*clamp(s,.68,1.32))**2?1:0
      add(levels[lod],ox,oy,oz,a,s)
    }
    for(let [cy,o] of strips)if(cy>y-11&&cy<y+26)add(o)
    for(let n of ['cab','tire','load','parcel'])add(groups[n][0])
    for(let o of all)if(o.n)flush(o)
    gl.enable(gl.DEPTH_TEST)
    for(let pass of [0,1]){
      const t=pass?rt:sm,p=pass?scene:shadow
      gl.bindFramebuffer(F,t.fb);gl.viewport(0,0,t.w,t.h)
      gl.clearColor(.22+.38*rain,.34+.377*rain,.212+.498*rain,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      gl.useProgram(p.p)
      gl.uniformMatrix4fv(p.vp,false,pass?vp:lp)
      gl.uniform1f(p.time,clock)
      if(pass){
        gl.uniformMatrix4fv(p.lightVP,false,lp)
        gl.uniform3fv(p.eye,eye);gl.uniform3f(p.truck,x,y,z);gl.uniform1f(p.rain,rain)
      }
      gl.uniformMatrix4fv(p.model,false,identity)
      for(let [name,levels] of Object.entries(groups)){
        if(['cab','tire','load','parcel'].includes(name)||!pass&&name==='water')continue
        for(let i=0;i<levels.length;i++)if(pass||!i)draw(levels[i])
      }
      if(pass)for(let [,o] of strips)draw(o)
      gl.uniformMatrix4fv(p.model,false,body);draw(groups.cab[0])
      if(loaded)draw(groups.load[0])
      if(loaded&&car.first)draw(groups.parcel[0])
      for(let wm of wheels){gl.uniformMatrix4fv(p.model,false,wm);draw(groups.tire[0])}
    }
    gl.bindVertexArray(null)
    gl.bindFramebuffer(F,null);gl.disable(gl.DEPTH_TEST);gl.useProgram(post.p)
    gl.uniform2f(post.pixel,1/rt.w,1/rt.h)
    gl.uniform1f(post.focus,hypot(x-eye[0],y-eye[1],z+.81-eye[2]))
    gl.uniform1f(post.aperture,[3.7,6.1,8.2][quality]*rt.h/750)
    gl.uniform1f(post.rain,rain);gl.uniform1f(post.time,clock)
    gl.drawArrays(gl.TRIANGLES,0,3)
    stats.calls++;stats.tri++
  }
  return {render,resize,stats,heights,project,gl}
}
