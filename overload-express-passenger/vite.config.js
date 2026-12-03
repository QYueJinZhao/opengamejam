import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  esbuild: {
    legalComments: 'none',
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'vendor-three';
          return undefined;
        },
      },
    },
  },
});
