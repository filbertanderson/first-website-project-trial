export const audit = (db: D1Database, adminId: number | null, action: string,
  entity?: string, entityId?: string | number, detail?: unknown) =>
  db.prepare('INSERT INTO audit_log (admin_id,action,entity,entity_id,detail) VALUES (?,?,?,?,?)')
    .bind(adminId, action, entity ?? null, entityId != null ? String(entityId) : null,
      detail ? JSON.stringify(detail) : null).run();
