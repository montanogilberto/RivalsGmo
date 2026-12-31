import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { DuelRoom } from './DuelRoom.ts';

const here = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 2570);
DuelRoom.maxRooms = Number(process.env.MAX_ROOMS ?? 60);
await createApp({
  clientDir: resolve(process.env.CLIENT_DIR ?? resolve(here, '../../client/dist')),
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  latencyMs: Number(process.env.SIMULATE_LATENCY_MS ?? 0),
}).listen(port);
console.log(`[quinto-asalto] game server listening on :${port}`);
