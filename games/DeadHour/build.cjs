const fs = require('node:fs')
const read = name => fs.readFileSync(__dirname+'/'+name, 'utf8')
const media = {}
for (const file of ['cover.png','ending.png','road.png','snarl.wav','street.mp3']) {
  const [id,ext]=file.split('.')
  const mime = {png:'image/png',wav:'audio/wav',mp3:'audio/mpeg'}[ext]
  media[id]='data:'+mime+';base64,'+fs.readFileSync(__dirname+'/assets/'+file).toString('base64')
}
const embedded='const media='+JSON.stringify(media)+';'
fs.writeFileSync(__dirname+'/media.js',embedded)
const html=read('index.html').replace('<link rel="stylesheet" href="game.css">',()=>'<style>'+read('game.css')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>')
fs.writeFileSync(__dirname+'/../日落尸潮.html',html)
