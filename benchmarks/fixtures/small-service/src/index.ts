import express from 'express';
import { registerRoutes } from './routes/items.ts';

const app = express();
app.use(express.json());
registerRoutes(app);

app.listen(4000, '127.0.0.1');
