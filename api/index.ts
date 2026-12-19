import type { IncomingMessage, ServerResponse } from 'http';
import { createApp } from '../server/app.ts';

const app = createApp();

export default function handler(req: IncomingMessage & { url?: string }, res: ServerResponse) {
  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
  }
  return app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1]);
}
