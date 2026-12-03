import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
const files = ['index.html', 'styles.css', 'app.js', 'favicon.svg'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of files) cpSync(join(root, f), join(out, f));
writeFileSync(join(out, '_redirects'), '/* /index.html 200\n');
console.log('Built ' + files.length + ' files into dist/');
