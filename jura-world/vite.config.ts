import { defineConfig, type Plugin } from 'vite';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root=new URL('./public/assets/', import.meta.url);
// Content hashes let unchanged art stay cached forever across deploys (see public/_headers).
const versions=Object.fromEntries(readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(p=>statSync(new URL(p, root)).isFile()).map(p=>['/public/assets/'+p, createHash('md5').update(readFileSync(new URL(p, root))).digest('hex').slice(0, 8)]));
const versioned=(text: string): string=>text.replace(/\/assets\/[\w./-]+\.(?:png|webp|ogg|json)(?!\?)/g, path=>versions['/public'+path] ? `${path}?v=${versions['/public'+path]}` : path);
const versionAssets: Plugin={ name: 'version-public-assets', transformIndexHtml: html=>versioned(html), generateBundle(_, bundle) { for (const file of Object.values(bundle)) if (file.type==='asset' && file.fileName.endsWith('.css') && typeof file.source==='string') file.source=versioned(file.source); } };
export default defineConfig({ envPrefix: 'VITE_', plugins: [versionAssets], define: { __ASSET_FILES__: JSON.stringify(versions) }, build: { target: 'es2022', rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } } });
