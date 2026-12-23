import { build } from 'esbuild';
import { readFileSync as read, writeFileSync as write, mkdirSync, readdirSync } from 'node:fs';
import { parseDrawing } from '../backend/parse.js';
import { rolesFor, convert } from './src/model.js';

// Embed only the two included fixtures. Never bundle local client drawings.
const demos = ['Courtyard.dxf', 'Garden-Studio.dxf'].map((f) => {
  const raw = parseDrawing(read('../samples/' + f, 'utf8'));
  const p = convert(raw, f, raw.unit, rolesFor(raw));
  p.floor = f === 'Courtyard.dxf';
  return p;
});
const compile = async (file, define = {}) =>
  (
    await build({
      entryPoints: ['src/' + file],
      write: false,
      bundle: true,
      minify: true,
      platform: 'browser',
      target: ['chrome108', 'firefox115', 'safari16'],
      define,
      legalComments: 'inline',
    })
  ).outputFiles[0].text;
const worker = await compile('worker.js');
const script = await compile('main.jsx', {
  DXF_WORKER: JSON.stringify(worker),
  DEMOS: JSON.stringify(demos),
});
const css = read('src/style.css', 'utf8');
const notices = ['react', 'react-dom', 'scheduler', 'three', 'lucide-react', 'dxf-parser', 'loglevel']
  .map((pkg) => {
    const dir = '../node_modules/' + pkg + '/';
    return pkg + '\n' + read(dir + readdirSync(dir).find((n) => /^license/i.test(n)), 'utf8');
  })
  .join('\n\n');
mkdirSync('build', { recursive: true });
write(
  'build/index.html',
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Exino | CAD Studio</title><style>' +
    css +
    '</style></head><body><div id="root"></div><script>' +
    script.replace(/<\/script/gi, '<\\/script') +
    '</script><!--\n' +
    notices.replaceAll('--', '- -') +
    '\n--></body></html>',
);
