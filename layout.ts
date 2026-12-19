import { CONFIG } from '../config';
import type { Auth } from '../types';

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const css = `:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;font:15px system-ui,sans-serif;background:#0f1115;color:#e6e8ec}
a{color:#7cb7ff;text-decoration:none}.wrap{display:flex;min-height:100vh}nav{width:220px;background:#161a21;padding:20px;border-right:1px solid #262c37}
nav h2{margin:0 0 16px;font-size:17px}nav a{display:block;padding:8px 10px;border-radius:6px;color:#cfd4dc}nav a:hover{background:#222833}
main{flex:1;padding:28px;max-width:960px}h1{margin-top:0;font-size:22px}table{width:100%;border-collapse:collapse;margin:12px 0}
th,td{text-align:left;padding:8px;border-bottom:1px solid #262c37;vertical-align:top}.card{background:#161a21;border:1px solid #262c37;border-radius:10px;padding:16px;margin:12px 0}
input,select,button{font:inherit;padding:8px 10px;border-radius:6px;border:1px solid #333b49;background:#0f1115;color:inherit}
button{background:#2b6cdf;border-color:#2b6cdf;cursor:pointer}button.sec{background:#222833;border-color:#333b49}
label{display:block;margin:8px 0 4px;color:#9aa3b2}.err{color:#ff8a8a}.warn{background:#3a2f12;padding:10px;border-radius:6px}
.perm{display:inline-block;margin:3px 12px 3px 0}.perm input{margin-right:4px}form.inline{display:inline}`;

export function page(title: string, body: string, auth?: Auth) {
  const menu = auth
    ? `<nav><h2>${esc(CONFIG.storeName)}</h2>${CONFIG.adminMenu
        .filter((m) => !m.permission || auth.perms.has(m.permission))
        .map((m) => `<a href="${m.href}">${esc(m.label)}</a>`).join('')}
        <p style="color:#9aa3b2;margin-top:24px">${esc(auth.displayName)}</p>
        <a href="/admin/password">Change password</a>
        <form method="post" action="/admin/logout"><button class="sec">Log out</button></form></nav>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>${css}</style></head><body><div class="wrap">${menu}<main><h1>${esc(title)}</h1>${body}</main></div></body></html>`;
}
