import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const appDirectory = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: appDirectory,
  resolve: {
    dedupe: ['ajv', 'yaml'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
