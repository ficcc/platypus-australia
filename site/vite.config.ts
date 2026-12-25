import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { licencesPlugin } from '../build/licences.ts';
import { pagesPlugin } from '../build/plugin.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  // Missing files answer 404, as they do on GitHub Pages.
  appType: 'mpa',
  base: './',
  publicDir: here('public'),
  plugins: [pagesPlugin(), licencesPlugin()],
  build: {
    outDir: here('../dist'),
    emptyOutDir: true,
    // What Vite aims for by itself leaves out phones and tablets that stopped being updated in 2022.
    target: ['chrome100', 'edge100', 'firefox100', 'safari15.4'],
    assetsInlineLimit: 0,
    rollupOptions: {
      input: ['index', 'story', 'sources'].map((page) => here(`${page}.html`)),
      // Keeps the licence notice of the 3D library.
      output: { comments: { legal: true } },
    },
  },
});
