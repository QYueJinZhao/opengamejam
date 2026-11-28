import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC_DIR = path.join(ROOT, 'dist-pitch');
const OUT_DIR = path.join(ROOT, 'pitch-assets');
const ZIP_PATH = path.join(OUT_DIR, 'overload-express-poki-pitch.zip');

for (const name of ['index.html', 'game.bundle.js']) {
  if (!fs.existsSync(path.join(SRC_DIR, name))) {
    throw new Error(`Missing ${path.join(SRC_DIR, name)} — run "npm run build:pitch" first`);
  }
}
fs.mkdirSync(OUT_DIR, { recursive: true });

const pyScript = `
import zipfile, pathlib, sys
src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
with zipfile.ZipFile(dst, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for name in ['index.html', 'game.bundle.js']:
        zf.write(src / name, arcname=name)
with zipfile.ZipFile(dst, 'r') as zf:
    print(','.join(zf.namelist()))
`;

const res = spawnSync('python', ['-c', pyScript, SRC_DIR, ZIP_PATH], { encoding: 'utf8' });
if (res.status !== 0) {
  throw new Error(res.stderr || res.stdout || 'Failed to pack zip');
}
const size = fs.statSync(ZIP_PATH).size;
console.log(JSON.stringify({
  zip: ZIP_PATH,
  bytes: size,
  kb: (size / 1024).toFixed(1),
  entries: res.stdout.trim().split(','),
}));
