import { Hono } from 'hono';
import { setCookie } from 'hono/cookie';
import type { AppEnv } from '../../types';
import { CONFIG } from '../../config';
import { COOKIE } from '../../auth/guard';
import { hashPassword, verifyPassword, sha256Hex, randomToken } from '../../auth/password';
import { audit } from '../../db/audit';
import { page } from '../../views/layout';

const r = new Hono<AppEnv>();

r.get('/login', (c) => {
  const e = c.req.query('e');
  const msg = e === '2' ? 'Account temporarily locked. Try again later.' : e ? 'Wrong username or password.' : '';
  return c.html(page('Admin login', `<div class="card" style="max-width:360px">
    ${msg ? `<p class="err">${msg}</p>` : ''}
    <form method="post" action="/admin/login">
      <label>Username</label><input name="username" autocomplete="username" required style="width:100%">
      <label>Password</label><input name="password" type="password" autocomplete="current-password" required style="width:100%">
      <p><button>Log in</button></p></form></div>`));
});

r.post('/login', async (c) => {
  const f = await c.req.parseBody();
  const u = String(f.username || '').trim().toLowerCase();
  const p = String(f.password || '');
  const db = c.env.DB;
  const a = await db.prepare('SELECT * FROM admins WHERE username=?').bind(u).first<any>();
  if (!a) { await hashPassword(p); return c.redirect('/admin/login?e=1'); }
  const now = new Date().toISOString();
  if (a.locked_until && a.locked_until > now) return c.redirect('/admin/login?e=2');
  const ok = a.is_active && (await verifyPassword(p, a.password_hash, a.password_salt));
  if (!ok) {
    const n = a.failed_logins + 1;
    const lock = n >= CONFIG.maxFailedLogins ? new Date(Date.now() + CONFIG.lockMinutes * 60000).toISOString() : null;
    await db.prepare('UPDATE admins SET failed_logins=?,locked_until=? WHERE id=?').bind(lock ? 0 : n, lock, a.id).run();
    await audit(db, a.id, 'auth.login_failed');
    return c.redirect('/admin/login?e=1');
  }
  const token = randomToken();
  const exp = new Date(Date.now() + CONFIG.sessionHours * 3600000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at<?').bind(now),
    db.prepare('INSERT INTO sessions (id,admin_id,expires_at) VALUES (?,?,?)').bind(await sha256Hex(token), a.id, exp),
    db.prepare('UPDATE admins SET failed_logins=0,locked_until=NULL,last_login_at=? WHERE id=?').bind(now, a.id),
  ]);
  await audit(db, a.id, 'auth.login');
  setCookie(c, COOKIE, token, { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax', path: '/', maxAge: CONFIG.sessionHours * 3600 });
  return c.redirect('/admin');
});

export default r;
