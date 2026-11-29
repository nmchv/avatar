import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    outDir: 'dist/embed/v1',
    emptyOutDir: false, // там уже лежит customizer.css из public/
    lib: { entry: 'src/embed.ts', formats: ['es'], fileName: () => 'avatar.js' },
  },
});
