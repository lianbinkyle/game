import * as T from 'three'

// Draw the real hulls in a separate, transparent render target once per visit.
function thumbnails(renderer,boats,canvases){
 const w=480,h=210,scene=new T.Scene(),key=new T.DirectionalLight(0xfff2d4,2.55)
 key.position.set(7,10,4)
 scene.add(key,new T.HemisphereLight(0xf2faff,0x95bdda,1.86))
 const rt=new T.WebGLRenderTarget(w,h,{samples:4})
 rt.texture.colorSpace=T.SRGBColorSpace
 const pixels=new Uint8Array(w*h*4),cam=new T.OrthographicCamera(-1,1,1,-1,.01,90)
 const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),shadows=renderer.shadowMap.enabled
 renderer.shadowMap.enabled=false
 try{
  renderer.setRenderTarget(rt);renderer.setClearAlpha(0)
  boats.forEach((source,i)=>{
   const model=source.clone();model.visible=true;scene.add(model)
   cam.position.set(17,6.9,10.8);cam.lookAt(0,0,0);cam.updateMatrixWorld()
   model.updateMatrixWorld(true)
   const bounds=new T.Box3(),p=new T.Vector3()
   model.traverse(o=>{
    if(!o.isMesh)return
    const a=o.geometry.attributes.position
    for(let j=0;j<a.count;j++)bounds.expandByPoint(p.fromBufferAttribute(a,j).applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse))
   })
   const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
   const r=Math.max(size.x*h/w,size.y)*.55
   Object.assign(cam,{left:center.x-r*w/h,right:center.x+r*w/h,bottom:center.y-r,top:center.y+r})
   cam.updateProjectionMatrix()
   renderer.render(scene,cam);renderer.readRenderTargetPixels(rt,0,0,w,h,pixels)
   const canvas=canvases[i];canvas.width=w;canvas.height=h
   canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0)
   scene.remove(model)
  })
 }finally{
  renderer.setRenderTarget(old);renderer.setClearAlpha(alpha);renderer.shadowMap.enabled=shadows;rt.dispose()
 }
}

export function createDock(gl,boats,profiles,choose,close){
 const dialog=document.getElementById('dock'),grid=document.getElementById('choices')
 const buttons=profiles.map((c,i)=>{
  const b=document.createElement('button')
  b.type='button';b.className='craft'
  b.innerHTML='<span><kbd>'+(i+1)+'</kbd><strong>'+c.name+'</strong><i>当前</i></span><canvas></canvas><small>'+c.motor+'</small><span class="spec"><b>'+c.kn+' <em>节</em></b><b>'+c.seconds.toFixed(1)+' <em>秒</em></b></span>'
  b.onclick=()=>choose(i);grid.append(b);return b
 })
 let ready=false
 document.getElementById('exitDock').onclick=close
 dialog.oncancel=e=>{e.preventDefault();close()}
 dialog.onclick=e=>{if(e.target===dialog)close()}
 return {
  update(i){
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
   document.getElementById('shipName').textContent=profiles[i].name
  },
  open(i){
   dialog.showModal()
   if(!ready){
    try{thumbnails(gl,boats,buttons.map(b=>b.querySelector('canvas')));ready=true}
    catch(e){console.warn('预览不可用',e);grid.classList.add('noPreview')}
   }
   buttons[i].focus({preventScroll:true})
   buttons[i].scrollIntoView({block:'nearest'})
  },
  close(){if(dialog.open)dialog.close()}
 }
}
