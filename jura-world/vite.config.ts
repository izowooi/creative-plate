import { defineConfig } from 'vite';
import { readdirSync } from 'node:fs';
export default defineConfig({ envPrefix: 'VITE_', define: { __ASSET_FILES__: JSON.stringify(readdirSync(new URL('./public/assets', import.meta.url), { recursive: true, encoding: 'utf8' }).map(p=>'/public/assets/'+p)) }, build: { target: 'es2022', rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } } });
