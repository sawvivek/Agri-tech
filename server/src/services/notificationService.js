import { AppError } from '../utils/errors.js';

export async function listNotifications(db, userId) {
  const items = await db.query(
    `SELECT id, category, title_text, body_text, why_it_matters, what_to_do,
            decision_deadline_text, reliability_label, affected_plot_id, affected_crop_name,
            related_entity_type, related_entity_id, is_read, is_dismissed, data_origin,
            source_name, created_at, read_at
     FROM notifications
     WHERE user_id = ? AND is_dismissed = 0
     ORDER BY is_read ASC, created_at DESC
     LIMIT 100`,
    [userId]
  );

  const prefRows = await db.query(
    'SELECT urgent_enabled, attention_enabled, info_enabled, favourable_enabled, toast_enabled FROM notification_preferences WHERE user_id = ? LIMIT 1',
    [userId]
  );

  const unreadCount = items.filter((item) => !item.is_read).length;
  const preferences = prefRows[0]
    ? {
        urgentEnabled: Boolean(prefRows[0].urgent_enabled),
        attentionEnabled: Boolean(prefRows[0].attention_enabled),
        infoEnabled: Boolean(prefRows[0].info_enabled),
        favourableEnabled: Boolean(prefRows[0].favourable_enabled),
        toastEnabled: Boolean(prefRows[0].toast_enabled)
      }
    : {
        urgentEnabled: true,
        attentionEnabled: true,
        infoEnabled: true,
        favourableEnabled: true,
        toastEnabled: true
      };

  return { items, unreadCount, preferences };
}

export async function createNotificationIfUnique(db, {
  userId,
  category = 'info',
  titleText,
  bodyText,
  whyItMatters = null,
  whatToDo = null,
  decisionDeadlineText = null,
  reliabilityLabel = null,
  affectedPlotId = null,
  affectedCropName = null,
  relatedEntityType = null,
  relatedEntityId = null,
  dedupeKey = null,
  dataOrigin = 'system_rule',
  sourceName = 'K.R.U.S.H.I'
}) {
  if (dedupeKey) {
    const existing = await db.query(
      'SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ? LIMIT 1',
      [userId, dedupeKey]
    );
    if (existing.length) return { created: false, id: existing[0].id };
  }

  const res = await db.query(
    `INSERT INTO notifications
      (user_id, category, title_text, body_text, why_it_matters, what_to_do, decision_deadline_text,
       reliability_label, affected_plot_id, affected_crop_name, related_entity_type, related_entity_id,
       dedupe_key, data_origin, source_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      category,
      titleText,
      bodyText,
      whyItMatters,
      whatToDo,
      decisionDeadlineText,
      reliabilityLabel,
      affectedPlotId,
      affectedCropName,
      relatedEntityType,
      relatedEntityId,
      dedupeKey,
      dataOrigin,
      sourceName
    ]
  );

  return { created: true, id: res.insertId };
}

export async function markNotificationRead(db, userId, notificationId) {
  const res = await db.query(
    'UPDATE notifications SET is_read = 1, read_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
    [notificationId, userId]
  );
  if (res.affectedRows === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
  }
}

export async function markAllNotificationsRead(db, userId) {
  await db.query(
    'UPDATE notifications SET is_read = 1, read_at = CURRENT_TIMESTAMP WHERE user_id = ? AND is_read = 0 AND is_dismissed = 0',
    [userId]
  );
}

export async function dismissNotification(db, userId, notificationId) {
  const res = await db.query(
    'UPDATE notifications SET is_dismissed = 1 WHERE id = ? AND user_id = ?',
    [notificationId, userId]
  );
  if (res.affectedRows === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Notification not found.');
  }
}

export async function updateNotificationPreferences(db, userId, prefs) {
  await db.query(
    `INSERT INTO notification_preferences
      (user_id, urgent_enabled, attention_enabled, info_enabled, favourable_enabled, toast_enabled)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       urgent_enabled = VALUES(urgent_enabled),
       attention_enabled = VALUES(attention_enabled),
       info_enabled = VALUES(info_enabled),
       favourable_enabled = VALUES(favourable_enabled),
       toast_enabled = VALUES(toast_enabled)`,
    [
      userId,
      prefs.urgentEnabled !== false ? 1 : 0,
      prefs.attentionEnabled !== false ? 1 : 0,
      prefs.infoEnabled !== false ? 1 : 0,
      prefs.favourableEnabled !== false ? 1 : 0,
      prefs.toastEnabled !== false ? 1 : 0
    ]
  );
  return listNotifications(db, userId);
}
