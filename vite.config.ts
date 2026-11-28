import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  base: process.env.VIDEOBOT_BASE_PATH || './',
  build: { target: 'es2022' },
  server: { fs: { deny: ['**/.env', '**/.env.*', '**/.git/**', '**/namib/**', fileURLToPath(new URL('./music/**', import.meta.url))] } },
});
