import fs from 'node:fs'
import path from 'node:path'
const dir='www/',read=n=>fs.readFileSync(dir+n,'utf8'),data={}
for(let n of fs.readdirSync(dir)){
  if(/\.(vert|frag)$/.test(n))data[n]=read(n)
}
for(let n of fs.readdirSync(dir+'assets')){
  let f='assets/'+n
  data[f]=n.endsWith('.json')?read(f):fs.readFileSync(dir+f).toString('base64')
}
let page=read('index.html').replace('<link rel="stylesheet" href="ui.css">',()=>'<style>'+read('ui.css')+'</style>')
.replace('<script src="matrix.js">',()=>'<script>window.pack='+JSON.stringify(data).replace(/</g,'\\u003c')+'</script><script>'+read('matrix.js'))
.replace(/<script src="(.*?)">/g,(_,n)=>'<script>'+read(n))
fs.mkdirSync('release',{recursive:true})
fs.writeFileSync('release/MossPost.html',page)
console.log('Standalone page',Buffer.byteLength(page))
