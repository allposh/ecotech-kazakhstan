import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { cpSync } from 'node:fs';

/**
 * Көпбетті (multi-page) жинақ. JS ішінде жолмен сілтеме жасалған медиа файлдар
 * (галерея, видео, аудио) бандлерге көрінбейді, сондықтан assets/ папкасы
 * жинақтан кейін dist/ ішіне толығымен көшіріледі.
 */
const copyAssets = () => ({
  name: 'copy-static-assets',
  closeBundle() {
    cpSync(resolve(__dirname, 'assets'), resolve(__dirname, 'dist/assets'), { recursive: true });
  },
});

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        monitoring: resolve(__dirname, 'monitoring.html'),
        technologies: resolve(__dirname, 'technologies.html'),
        assistant: resolve(__dirname, 'assistant.html'),
        ecolab: resolve(__dirname, 'eco-lab.html'),
        media: resolve(__dirname, 'media.html'),
      },
    },
  },
  plugins: [copyAssets()],
  server: { port: 5173, open: true },
});
