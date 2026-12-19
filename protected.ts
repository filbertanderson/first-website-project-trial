import { Hono } from 'hono';
import { deleteCookie, getCookie } from 'hono/cookie';
import type { AppEnv } from '../../types';
import { CONFIG } from '../../config';
import { COOKIE, requireAuth, requirePerm } from '../../auth/guard';
import { hashPassword, sha256Hex, tempPassword } from '../../auth/password';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';

const r = new Hono<AppEnv>();
r.use('*', requireAuth());

// ---------- Dashboard ----------
r.get('/', async (c) => {
  const db = c.env.DB;
  const [p, o, a] = await db.batch([
    db.prepare('SELECT COUNT(*) n FROM products'),
    db.prepare('SELECT COUNT(*) n FROM orders'),
    db.prepare('SELECT COUNT(*) n FROM admins WHERE is_active=1'),
  ]);
  const n = (x: any) => x.results[0].n;
  return c.html(page('Dashboard', `<div class="card">Products: <b>${n(p)}</b> &nbsp; Orders: <b>${n(o)}</b> &nbsp; Active admins: <b>${n(a)}</b></div>
    <p style="color:#9aa3b2">Sales and traffic charts arrive in Phase 5.</p>`, c.get('auth')));
});

// ---------- Logout / own password ----------
r.post('/logout', async (c) => {
  const t = getCookie(c, COOKIE);
  if (t) await c.env.DB.prepare('DELETE FROM sessions WHERE id=?').bind(await sha256Hex(t)).run();
  deleteCookie(c, COOKIE, { path: '/' });
  return c.redirect('/admin/login');
});

const pwForm = (err = '') => `<div class="card" style="max-width:360px">${err ? `<p class="err">${err}</p>` : ''}
  <form method="post"><label>New password (min ${CONFIG.minPasswordLength} characters)</label>
  <input name="pw" type="password" required style="width:100%"><label>Repeat</label>
  <input name="pw2" type="password" required style="width:100%"><p><button>Save</button></p></form></div>`;

r.get('/password', (c) => c.html(page('Change password', pwForm(), c.get('auth'))));
r.post('/password', async (c) => {
  const auth = c.get('auth');
  const f = await c.req.parseBody();
  const pw = String(f.pw || '');
  if (pw.length < CONFIG.minPasswordLength || pw !== f.pw2)
    return c.html(page('Change password', pwForm('Too short or the two entries differ.'), auth));
  const h = await hashPassword(pw);
  const cur = await sha256Hex(getCookie(c, COOKIE)!);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE admins SET password_hash=?,password_salt=?,must_change_password=0 WHERE id=?').bind(h.hash, h.salt, auth.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE admin_id=? AND id<>?').bind(auth.id, cur),
  ]);
  await audit(c.env.DB, auth.id, 'auth.password_changed', 'admin', auth.id);
  return c.redirect('/admin');
});

// ---------- Admin accounts ----------
const shown = (auth: any, title: string, name: string, pw: string) =>
  page(title, `<div class="card"><p>Account: <b>${esc(name)}</b></p>
  <p>Temporary password (shown once, copy it now): <b style="font-size:18px">${esc(pw)}</b></p>
  <p class="warn">The admin must change it at first login. Nobody, including IT, can read it again.</p>
  <a href="/admin/admins">Back to admins</a></div>`, auth);

r.get('/admins', requirePerm('admin.manage'), async (c) => {
  const db = c.env.DB;
  const admins = (await db.prepare(`SELECT a.id,a.username,a.display_name,a.is_active,a.last_login_at,a.role_id,r.name role
    FROM admins a JOIN roles r ON r.id=a.role_id ORDER BY a.id`).all<any>()).results;
  const roles = (await db.prepare('SELECT id,name FROM roles ORDER BY id').all<any>()).results;
  const opts = (sel?: number) => roles.map((x) => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const me = c.get('auth').id;
  const rows = admins.map((a) => `<tr><td>${esc(a.display_name)}<br><small>${esc(a.username)}</small></td>
    <td>${a.id === me ? esc(a.role) : `<form class="inline" method="post" action="/admin/admins/${a.id}/role"><select name="role_id">${opts(a.role_id)}</select> <button class="sec">Set</button></form>`}</td>
    <td>${a.is_active ? 'Active' : 'Disabled'}</td><td>${esc(a.last_login_at || '-')}</td>
    <td>${a.id === me ? '' : `<form class="inline" method="post" action="/admin/admins/${a.id}/reset"><button class="sec">Reset password</button></form>
    <form class="inline" method="post" action="/admin/admins/${a.id}/toggle"><button class="sec">${a.is_active ? 'Disable' : 'Enable'}</button></form>`}</td></tr>`).join('');
  return c.html(page('Admins', `<table><tr><th>Admin</th><th>Role</th><th>Status</th><th>Last login</th><th></th></tr>${rows}</table>
    <div class="card"><b>Add admin</b><form method="post" action="/admin/admins">
    <label>Username (letters, numbers, . _ -)</label><input name="username" required>
    <label>Display name</label><input name="display_name" required>
    <label>Role</label><select name="role_id">${opts()}</select>
    <p><button>Create (a temporary password is generated)</button></p></form></div>`, c.get('auth')));
});

r.post('/admins', requirePerm('admin.manage'), async (c) => {
  const f = await c.req.parseBody();
  const u = String(f.username || '').trim().toLowerCase();
  const name = String(f.display_name || '').trim();
  if (!/^[a-z0-9._-]{3,32}$/.test(u) || !name) return c.text('Invalid username or name', 400);
  const pw = tempPassword();
  const h = await hashPassword(pw);
  try {
    const res = await c.env.DB.prepare(`INSERT INTO admins (username,display_name,password_hash,password_salt,role_id,must_change_password)
      VALUES (?,?,?,?,?,1)`).bind(u, name, h.hash, h.salt, Number(f.role_id)).run();
    await audit(c.env.DB, c.get('auth').id, 'admin.create', 'admin', res.meta.last_row_id, { username: u, role_id: Number(f.role_id) });
  } catch { return c.text('Username already exists or role invalid', 400); }
  return c.html(shown(c.get('auth'), 'Admin created', u, pw));
});

r.post('/admins/:id/reset', requirePerm('admin.manage'), async (c) => {
  const id = Number(c.req.param('id'));
  const a = await c.env.DB.prepare('SELECT username FROM admins WHERE id=?').bind(id).first<any>();
  if (!a || id === c.get('auth').id) return c.text('Not allowed', 400);
  const pw = tempPassword(); const h = await hashPassword(pw);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE admins SET password_hash=?,password_salt=?,must_change_password=1,failed_logins=0,locked_until=NULL WHERE id=?').bind(h.hash, h.salt, id),
    c.env.DB.prepare('DELETE FROM sessions WHERE admin_id=?').bind(id),
  ]);
  await audit(c.env.DB, c.get('auth').id, 'admin.reset_password', 'admin', id);
  return c.html(shown(c.get('auth'), 'Password reset', a.username, pw));
});

r.post('/admins/:id/toggle', requirePerm('admin.manage'), async (c) => {
  const id = Number(c.req.param('id'));
  if (id === c.get('auth').id) return c.text('You cannot disable yourself', 400);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE admins SET is_active=1-is_active WHERE id=?').bind(id),
    c.env.DB.prepare('DELETE FROM sessions WHERE admin_id=?').bind(id),
  ]);
  await audit(c.env.DB, c.get('auth').id, 'admin.toggle_active', 'admin', id);
  return c.redirect('/admin/admins');
});

r.post('/admins/:id/role', requirePerm('admin.manage'), async (c) => {
  const id = Number(c.req.param('id'));
  if (id === c.get('auth').id) return c.text('You cannot change your own role', 400);
  const f = await c.req.parseBody();
  await c.env.DB.prepare('UPDATE admins SET role_id=? WHERE id=?').bind(Number(f.role_id), id).run();
  await audit(c.env.DB, c.get('auth').id, 'admin.change_role', 'admin', id, { role_id: Number(f.role_id) });
  return c.redirect('/admin/admins');
});

// ---------- Roles & permissions ----------
r.get('/roles', requirePerm('role.manage'), async (c) => {
  const db = c.env.DB;
  const roles = (await db.prepare('SELECT * FROM roles ORDER BY id').all<any>()).results;
  const perms = (await db.prepare('SELECT * FROM permissions ORDER BY code').all<any>()).results;
  const rp = (await db.prepare('SELECT role_id,permission_id FROM role_permissions').all<any>()).results;
  const has = (r: number, p: number) => rp.some((x) => x.role_id === r && x.permission_id === p);
  const cards = roles.map((ro) => `<div class="card"><b>${esc(ro.name)}</b> <small>${esc(ro.description || '')}</small>
    ${ro.is_system ? '<p><small>System role: locked so you can never lose full access.</small></p>' : ''}
    <form method="post" action="/admin/roles/${ro.id}/permissions">${perms.map((p) =>
      `<label class="perm" title="${esc(p.description)}"><input type="checkbox" name="perm" value="${p.id}" ${has(ro.id, p.id) ? 'checked' : ''} ${ro.is_system ? 'disabled' : ''}>${esc(p.code)}</label>`).join('')}
    ${ro.is_system ? '' : '<p><button>Save permissions</button></p>'}</form></div>`).join('');
  return c.html(page('Roles & permissions', `${cards}<div class="card"><b>New role</b>
    <form method="post" action="/admin/roles"><label>Name</label><input name="name" required>
    <label>Description</label><input name="description"><p><button>Create role</button></p></form></div>`, c.get('auth')));
});

r.post('/roles', requirePerm('role.manage'), async (c) => {
  const f = await c.req.parseBody();
  try {
    const res = await c.env.DB.prepare('INSERT INTO roles (name,description) VALUES (?,?)')
      .bind(String(f.name).trim(), String(f.description || '')).run();
    await audit(c.env.DB, c.get('auth').id, 'role.create', 'role', res.meta.last_row_id);
  } catch { return c.text('Role name already exists', 400); }
  return c.redirect('/admin/roles');
});

r.post('/roles/:id/permissions', requirePerm('role.manage'), async (c) => {
  const id = Number(c.req.param('id'));
  const role = await c.env.DB.prepare('SELECT is_system FROM roles WHERE id=?').bind(id).first<any>();
  if (!role || role.is_system) return c.text('This role is locked', 400);
  const f = await c.req.parseBody({ all: true });
  const ids = ([] as any[]).concat(f.perm ?? []).map(Number).filter(Boolean);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM role_permissions WHERE role_id=?').bind(id),
    ...ids.map((p) => c.env.DB.prepare('INSERT INTO role_permissions (role_id,permission_id) VALUES (?,?)').bind(id, p)),
  ]);
  await audit(c.env.DB, c.get('auth').id, 'role.update_permissions', 'role', id, { permission_ids: ids });
  return c.redirect('/admin/roles');
});

export default r;
