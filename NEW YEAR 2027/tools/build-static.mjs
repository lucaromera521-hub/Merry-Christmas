import { cp, mkdir, rm, access } from 'node:fs/promises';

const required = [
  'index.html',
  'css/style.css',
  'js/main.js',
  'js/scene.js',
  'js/countdown.js',
  'js/animations.js',
  'js/supabase-config.js',
  'assets/audio/christmas-background.mp3',
];

for (const file of required) await access(file);
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const dir of ['css', 'js', 'assets']) await cp(dir, `dist/${dir}`, { recursive: true });
await cp('index.html', 'dist/index.html');
await cp('netlify.toml', 'dist/netlify.toml');
console.log('Static build complete: dist/');
