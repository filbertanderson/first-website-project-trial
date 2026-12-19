import { Hono } from 'hono';
import type { AppEnv } from './types';
import { hashPassword } from './auth/password';
import store from './routes/store/home';
import adminAuth from './routes/admin/auth';
import adminProtected from './routes/admin/protected';

const app = new Hono<AppEnv>();

// Block cross-site form posts (extra layer on top of SameSite cookies).
app.use('*', async (c, next) => {
  if (c.req.method === 'POST') {
    const o = c.req.header('origin');
    if (o && new URL(o).host !== new URL(c.req.url).host) return c.text('Bad origin', 403);
  }
  await next();
});

// Phase 0 test: if this returns ok on the free plan, password hashing fits the CPU limit.
app.get('/__hashtest', async (c) => {
  if (c.env.HASH_TEST !== '1') return c.notFound();
  await hashPassword('hash-test');
  return c.json({ ok: true });
});

app.route('/', store);
app.route('/admin', adminAuth);       // /admin/login (public)
app.route('/admin', adminProtected);  // everything else requires login
// Add new feature routes here, e.g. app.route('/admin/products', adminProducts);

export default app;
