export async function recordAuditEvent(db, {
  userId = null,
  actorUserId = null,
  entityType,
  entityId = null,
  action,
  summary,
  before = null,
  after = null,
  dataOrigin = 'system'
}) {
  await db.query(
    `INSERT INTO audit_events
      (user_id, actor_user_id, entity_type, entity_id, action, summary, before_json, after_json, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      actorUserId,
      entityType,
      entityId !== null && entityId !== undefined ? String(entityId) : null,
      action,
      summary.slice(0, 500),
      before ? JSON.stringify(before) : null,
      after ? JSON.stringify(after) : null,
      dataOrigin
    ]
  );
}
