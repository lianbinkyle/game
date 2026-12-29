const fs=require('fs'),es=require('esbuild');
const js=es.buildSync({entryPoints:['game.js'],bundle:true,write:false,minify:true,alias:{three:require('path').resolve('node_modules/three/build/three.module.js')},legalComments:'none'}).outputFiles[0].text;
fs.writeFileSync('../远汐航线.html',fs.readFileSync('shell.html','utf8').replace('/*BUNDLE*/',()=>js.replace(/<\/script/gi,'<\\/script'))+'\n<!--\n'+fs.readFileSync('node_modules/three/LICENSE')+'\n-->');
