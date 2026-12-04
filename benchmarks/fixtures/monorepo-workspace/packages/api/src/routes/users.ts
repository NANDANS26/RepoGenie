import Fastify from 'fastify';
import { Pool } from 'pg';

const fastify = Fastify();
const pool = new Pool();

fastify.get('/api/users', async () => {
  return { count: 0, connected: Boolean(pool) };
});

fastify.post('/api/users', async () => {
  return { created: true };
});

export { fastify };
