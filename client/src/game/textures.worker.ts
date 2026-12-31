import { paintPixels, type Painted, type PaintKind } from './textures';

const worker = globalThis as unknown as { onmessage: (e: MessageEvent<{ kind: PaintKind; size: number; more: boolean }>) => void; postMessage(data: Painted, transfer: Transferable[]): void };
worker.onmessage = ({ data: { kind, size, more } }) => { const painted = paintPixels(kind, size, more); worker.postMessage(painted, painted.more ? [painted.main.buffer, painted.more.buffer] : [painted.main.buffer]); };
