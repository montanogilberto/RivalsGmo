import type { IncomingMessage, Server } from 'node:http';

/** Fixed one-minute window per address, in memory. Enough on a single instance. */
export function windowLimit(perMinute: number): (key: string) => boolean {
  let start = Date.now(); let hits = new Map<string, number>();
  return (key) => {
    if (Date.now() - start > 60_000) { start = Date.now(); hits = new Map(); }
    const n = (hits.get(key) ?? 0) + 1; hits.set(key, n);
    return n <= perMinute;
  };
}

/** Address of the visitor. Behind `proxies` trusted proxies, the one they added; anything before it can be made up by the visitor. */
export function addressOf(req: IncomingMessage, proxies: number): string {
  const chain = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const ip = (proxies > 0 ? chain.at(-proxies) : undefined) ?? req.socket.remoteAddress ?? 'unknown';
  // Azure's proxy forwards "ip:port"; with the port, every connection would look like a new visitor.
  return ip.replace(/^(\d+(?:\.\d+){3}):\d+$/, '$1');
}

/** Colyseus answers /matchmake before any Express middleware runs, so the limit has to stand in front of the HTTP server itself. */
export function limitMatchmaking(server: Server, perMinute: number, proxies: number): void {
  const allow = windowLimit(perMinute); const emit = server.emit.bind(server) as (event: string, ...args: unknown[]) => boolean;
  server.emit = ((event: string, ...args: unknown[]) => {
    if (event === 'request') {
      const [req, res] = args as [IncomingMessage, import('node:http').ServerResponse];
      if (req.method === 'POST' && /^\/+matchmake/i.test(req.url ?? '') && !allow(addressOf(req, proxies))) {
        res.writeHead(429, { 'Retry-After': '60', 'Content-Type': 'application/json' }).end('{"code":429,"error":"RATE_LIMITED"}');
        return true;
      }
    }
    return emit(event, ...args);
  }) as Server['emit'];
}
