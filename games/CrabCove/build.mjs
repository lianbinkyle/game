import {build} from 'vite'
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
let [{output}]=await build({configFile:false,root:process.cwd(),build:{target:'es2020',write:false,lib:{entry:'main.js',name:'CrabCove',formats:['iife']},minify:'esbuild'}})
const js=output[0].code
const page=fs.readFileSync('index.html','utf8').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+fs.readFileSync('style.css','utf8')+'</style>').replace('<script type="module" src="./main.js"></script>',()=>'<script>'+js.replaceAll('</script','<\\/script')+'</script>')
const license=fs.readFileSync(join(dirname(createRequire(import.meta.url).resolve('three')),'../LICENSE'),'utf8')
fs.writeFileSync('../小钳渔屋.html',page+'\n<!--\n'+license+'\n-->')

