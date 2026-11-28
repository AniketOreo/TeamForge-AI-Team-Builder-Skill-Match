import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.API_PROXY_TARGET || 'http://localhost:8080';
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      // Same contracts as apps/mobile (see packages/shared); more specific path first
      alias: [
        { find: '@teamforge/shared/web-bridge', replacement: here('../../packages/shared/src/web-bridge.ts') },
        { find: '@teamforge/shared', replacement: here('../../packages/shared/src/index.ts') },
      ],
    },
    server: {
      port: 5173,
      strictPort: true,
      host: true, // reachable from a phone on the LAN or through a tunnel
      allowedHosts: true, // tunnel hostnames (trycloudflare.com, ngrok) change every run
      fs: { allow: [here('.'), here('../../packages/shared')] },
      // The phone only needs to reach this one server: /api/* is forwarded to the Express API.
      proxy: { '/api': { target: apiTarget, changeOrigin: true } },
    },
  };
});
