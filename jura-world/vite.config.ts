import { defineConfig } from 'vite';
export default defineConfig({ envPrefix: 'VITE_', build: { target: 'es2022', rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } } });
