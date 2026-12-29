const fs=require("fs"),path=require("path")
const modules="node_modules"
const js=require(path.resolve(modules,'esbuild')).buildSync({stdin:{contents:fs.readFileSync("game.js","utf8")+(process.argv[2]?fs.readFileSync("debug.js","utf8"):""),resolveDir:process.cwd()},nodePaths:[path.resolve(modules)],minify:true,bundle:true,write:false,legalComments:'none',charset:'utf8'}).outputFiles[0].text
fs.writeFileSync(process.argv[2]?'debug.html':'../爆破街区.html',fs.readFileSync("index.html","utf8").replace("/*GAME*/",()=>js.replace(/<\/script/gi,'<\\/script'))+'\n<!-- '+fs.readFileSync(path.join(modules,'three/LICENSE'),'utf8')+' -->')
