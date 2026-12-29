const fs=require('fs'),path=require('path')
process.chdir(__dirname)
const modules=[__dirname]
const build=require(require.resolve('esbuild',{paths:modules}))
const file=build.buildSync({entryPoints:['game.js'],bundle:true,write:false,minify:true,nodePaths:modules.map(p=>path.join(p,'node_modules')),target:'es2020'}).outputFiles[0]
const license=fs.readFileSync(path.resolve(path.dirname(require.resolve('three',{paths:modules})),'../LICENSE'),'utf8')
const html=fs.readFileSync('ui.html','utf8').replace('/*GAME*/',()=>file.text.replaceAll('</script','<\\/script')+'\n/* Three.js\n'+license+'\n*/')
fs.writeFileSync('../星夜漫骑.html',html)
console.log('Built',file.text.length)
