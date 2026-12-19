// CUSTOMIZE HERE: most future ideas start as a line in this file.
export const CONFIG = {
  storeName: 'Sentio Music',
  currency: 'IDR',
  sessionHours: 8,
  pbkdf2Iterations: 100000,   // Cloudflare Workers caps PBKDF2 at 100,000
  maxFailedLogins: 5,
  lockMinutes: 15,
  minPasswordLength: 10,
  // Admin sidebar. Add a page = add a line (permission null = any logged-in admin).
  adminMenu: [
    { label: 'Dashboard', href: '/admin', permission: null },
    { label: 'Admins', href: '/admin/admins', permission: 'admin.manage' },
    { label: 'Roles & permissions', href: '/admin/roles', permission: 'role.manage' },
    // Phase 2+: Products, Promos, Orders, Reports, Audit log
  ] as { label: string; href: string; permission: string | null }[],
};
