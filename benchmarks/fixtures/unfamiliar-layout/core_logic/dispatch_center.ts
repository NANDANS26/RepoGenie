import type { Express, Request, Response } from 'express';

export function wireCustomDispatch(api: Express): void {
  api.get('/dispatch/status', (_req: Request, res: Response) => {
    res.json({ active: true });
  });

  api.post('/dispatch/orders', (_req: Request, res: Response) => {
    res.status(201).json({ queued: true });
  });
}
