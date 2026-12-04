import { Router } from 'express';
export const authRouter = Router();

authRouter.post('/login', (_req, res) => {
  res.json({ token: 'demo-session' });
});

authRouter.post('/logout', (_req, res) => {
  res.json({ ok: true });
});
