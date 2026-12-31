import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import express from 'express';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DuelRoom } from './DuelRoom.ts';
import { Presence } from './presence.ts';
import { limitMatchmaking } from './rateLimit.ts';

export interface AppOptions { /** Folder with the built client; skipped when missing (dev uses Vite). */ clientDir?: string; trustProxy?: number; latencyMs?: number; joinsPerMinute?: number }

export function createApp({ clientDir, trustProxy = 0, latencyMs = 0, joinsPerMinute = 40 }: AppOptions = {}): Server {
  const http = createServer(); const menu = new Presence();
  // Also keeps anyone from guessing the codes of private rooms.
  limitMatchmaking(http, joinsPerMinute, trustProxy);
  const server = new Server({
    greet: false,
    transport: new WebSocketTransport({ server: http, pingInterval: 2500, pingMaxRetries: 2, maxPayload: 2048 }),
    express: (app) => {
      app.set('trust proxy', trustProxy);
      app.disable('x-powered-by');
      app.use((_req, res, next) => { res.set({ 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' }); next(); });
      app.get('/health', (_req, res) => { res.json({ status: 'ok' }); });
      // People in the menu say so with an anonymous random id; people in a match are counted by their rooms.
      app.get('/online', (req, res) => { menu.seen(req.query.id); res.set({ 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }).json({ people: menu.count() + DuelRoom.people }); });
      if (clientDir && existsSync(join(clientDir, 'index.html'))) {
        app.use(express.static(clientDir, { index: false, setHeaders: (res, path) => { if (path.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
        app.get(/^\/(?!matchmake).*/, (req, res, next) => { if (!req.accepts('html')) return next(); res.set('Cache-Control', 'no-cache').sendFile(join(clientDir, 'index.html')); });
      }
    },
  });
  server.define('duel', DuelRoom).filterBy(['kind', 'size']);
  if (latencyMs > 0) server.simulateLatency(latencyMs);
  return server;
}
