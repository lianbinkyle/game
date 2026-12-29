// 把 src 打包成单文件离线 HTML（蟹潮渔屋.html）。
// 用法：npm install && npm run build
// 可选环境变量 CRABTIDE_MODULES 指向外部 node_modules 目录（用于不污染本目录的开发环境）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.dirname(fileURLToPath(import.meta.url));
let esbuild;
try {
  esbuild = await import('esbuild');
} catch {
  esbuild = createRequire(path.join(process.env.CRABTIDE_MODULES, 'x.js'))('esbuild');
}

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  minify: !process.argv.includes('--dev'),
  write: false,
  target: 'es2020',
  legalComments: 'inline',
  charset: 'utf8',
  nodePaths: process.env.CRABTIDE_MODULES ? [process.env.CRABTIDE_MODULES] : [],
});

const js = result.outputFiles[0].text
  .replace(/<\/script/gi, '<\\/script')
  .replace(/<!--/g, '<\\!--');
const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
const tpl = fs.readFileSync(path.join(root, 'src/index.template.html'), 'utf8');
const html = tpl.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js);
const out = path.join(root, '蟹潮渔屋.html');
const three = createRequire(import.meta.url).resolve('three');
const license = fs.readFileSync(path.resolve(path.dirname(three), '../LICENSE'), 'utf8');
fs.writeFileSync(out, html + '\n<!-- Three.js\n' + license + '\n-->');
console.log(`built ${path.basename(out)}  ${(html.length / 1024).toFixed(0)} KB`);
