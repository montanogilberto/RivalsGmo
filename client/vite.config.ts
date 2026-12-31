import { networkInterfaces } from 'node:os';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const server = process.env.GAME_SERVER ?? 'http://localhost:2570';

/** This computer on the local network. Dev only: an invitation made on localhost would not open anywhere else. */
const lan = (): string => Object.values(networkInterfaces()).flat().find((a) => a?.family === 'IPv4' && !a.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address))?.address ?? '';

// In dev, Vite serves the page and forwards the game traffic, so the browser always sees one origin
// (same as production, where the game server also serves the built client).
export default defineConfig(({ command }) => ({
  define: { __LAN_HOST__: JSON.stringify(command === 'serve' ? lan() : '') },
  plugins: [react()],
  server: {
    host: true,
    port: 5180,
    proxy: {
      '/matchmake': server,
      '/online': server,
      // Room sockets: /<processId>/<roomId>
      '^/[\\w-]{9}/[\\w-]{6,9}(\\?.*)?$': { target: server, ws: true },
    },
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
}));
