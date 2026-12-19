import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv } from '../types';
import { sha256Hex } from './password';
import { page } from '../views/layout';

export const COOKIE = 'sm_session';

export const requireAuth = (): MiddlewareHandler<AppEnv> => async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!token) return c.redirect('/admin/login');
  const db = c.env.DB;
  const row = await db.prepare(
    `SELECT a.id,a.username,a.display_name,a.role_id,a.must_change_password,a.is_active,s.expires_at
     FROM sessions s JOIN admins a ON a.id=s.admin_id WHERE s.id=?`)
    .bind(await sha256Hex(token)).first<any>();
  if (!row || !row.is_active || row.expires_at < new Date().toISOString()) return c.redirect('/admin/login');
  const { results } = await db.prepare(
    `SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id=rp.permission_id WHERE rp.role_id=?`)
    .bind(row.role_id).all<{ code: string }>();
  const auth = {
    id: row.id, username: row.username, displayName: row.display_name, roleId: row.role_id,
    mustChange: !!row.must_change_password, perms: new Set(results.map((r) => r.code)),
  };
  c.set('auth', auth);
  const path = new URL(c.req.url).pathname;
  if (auth.mustChange && path !== '/admin/password' && path !== '/admin/logout')
    return c.redirect('/admin/password');
  await next();
};

export const requirePerm = (perm: string): MiddlewareHandler<AppEnv> => async (c, next) => {
  const auth = c.get('auth');
  if (!auth.perms.has(perm)) return c.html(page('Forbidden', '<p>You do not have permission for this page.</p>', auth), 403);
  await next();
};
