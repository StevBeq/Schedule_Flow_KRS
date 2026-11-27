import { defineConfig } from 'vite';

export default defineConfig({
  root: './',
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    cssCodeSplit: false
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/eclass-proxy': {
        target: 'https://eclass.ukdw.ac.id',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/eclass-proxy/, '')
      }
    }
  }
});
