import { Router } from 'express';
export const projectsRouter = Router();

projectsRouter.get('/projects', (_req, res) => {
  res.json([]);
});

projectsRouter.post('/projects', (_req, res) => {
  res.status(201).json({ id: 1 });
});
