import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('dist');
fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  outfile: path.join(outDir, 'game.bundle.js'),
});

const html = fs.readFileSync('index.html', 'utf8')
  .replace('<script type="module" src="./src/main.js"></script>', '<script src="./game.bundle.js"></script>');
fs.writeFileSync(path.join(outDir, 'index.html'), html);

const bytes = fs.statSync(path.join(outDir, 'game.bundle.js')).size + fs.statSync(path.join(outDir, 'index.html')).size;
console.log(JSON.stringify({ bytes, kb: (bytes / 1024).toFixed(1), out: outDir }));
