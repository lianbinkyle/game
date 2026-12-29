const fs=require('fs'), esbuild=require('esbuild');
const read=p=>fs.readFileSync(p,'utf8');
const js=esbuild.buildSync({entryPoints:['src/main.js'],bundle:true,minify:true,write:false,target:'es2020',format:'iife',legalComments:'none'}).outputFiles[0].text;
fs.writeFileSync('bundle.js',js)
let html=read('index.html').replace(/<link rel="stylesheet" href="(.*?)">/g,(_,path)=>'<style>'+read(path).replace(/url\((assets\/.*?woff2)\)/g,(_,font)=>'url(data:font/woff2;base64,'+fs.readFileSync(font).toString('base64')+')')+'</style>');
html=html.replace('<script src="bundle.js"></script>',()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
html=html.replace('</head>','<!--\n'+read('assets/font-license.txt')+'\nThree.js\n'+read('node_modules/three/LICENSE')+'\n-->\n</head>');
fs.writeFileSync('向日葵公路3D.html',html);
console.log('Offline build',Buffer.byteLength(html));