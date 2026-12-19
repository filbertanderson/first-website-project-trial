import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { CONFIG } from '../../config';
import { esc } from '../../views/layout';

const r = new Hono<AppEnv>();
// Phase 3 replaces this placeholder with the real storefront.
r.get('/', (c) => c.html(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(CONFIG.storeName)}</title></head><body style="font-family:system-ui;background:#0f1115;color:#e6e8ec;text-align:center;padding:15vh 20px">
<h1>${esc(CONFIG.storeName)}</h1><p>Our store is coming soon.</p></body></html>`));
export default r;
