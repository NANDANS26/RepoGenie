import type { Express, Request, Response } from 'express';

export function registerRoutes(app: Express): void {
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.get('/items', (_req: Request, res: Response) => {
    res.json([{ id: 1, name: 'alpha' }]);
  });
}
