import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Popup (React) + content script (JS thuần, không import chung để giữ 1 file độc lập)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: { popup: 'popup.html', content: 'src/content/content.js' },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
