import express from 'express';
import { authRouter } from './routes/auth.ts';
import { projectsRouter } from './routes/projects.ts';

export const app = express();
app.use('/api/auth', authRouter);
app.use('/api/projects', projectsRouter);
