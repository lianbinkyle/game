const fs=require('fs'),path=require('path')
process.chdir(__dirname)
const esbuild=require("esbuild")
const files=['pano','rock_face','red_sand','rocky_terrain']
const images=files.map(f=>'data:image/jpeg;base64,'+fs.readFileSync(f+'.jpg').toString('base64'))
const code=esbuild.buildSync({entryPoints:['game.mjs'],write:false,minify:true,bundle:true,legalComments:'inline',target:'es2021'}).outputFiles[0].text
const license=fs.readFileSync(path.join(path.dirname(require.resolve('three')),'../LICENSE'),'utf8')
const credits='/*\n'+license+'\nPoly Haven · CC0\n'+['kloppenheim_03_puresky',...files.slice(1)].map(k=>'https://polyhaven.com/a/'+k).join('\n')+'\n*/\n'
fs.writeFileSync('../赤岩荒境.html',fs.readFileSync('view.html','utf8').replace('/*GAME*/',()=>credits+'const FILES='+JSON.stringify(images)+';'+code.replace(/<\/script/gi,'<\\/script')))

