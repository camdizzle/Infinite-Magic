import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    port: 5290,
    proxy: { '/api': 'http://localhost:3002' },
    // The pages share a few files with the server.
    fs: { allow: ['..'] },
  },
});
