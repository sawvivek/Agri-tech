import session from 'express-session';

export class MySQLSessionStore extends session.Store {
  constructor(db, ttlHours = 24) {
    super();
    this.db = db;
    this.ttlMs = ttlHours * 60 * 60 * 1000;
  }

  get(sid, callback) {
    this.db
      .query(
        'SELECT data_json, expires_at FROM sessions WHERE session_id = ? AND expires_at > UTC_TIMESTAMP() LIMIT 1',
        [sid]
      )
      .then((rows) => {
        if (!rows.length) return callback(null, null);
        try {
          const parsed = JSON.parse(rows[0].data_json);
          return callback(null, parsed);
        } catch (err) {
          return callback(err);
        }
      })
      .catch((err) => callback(err));
  }

  set(sid, sessionData, callback) {
    const maxAge = sessionData?.cookie?.maxAge || this.ttlMs;
    const expiresAt = new Date(Date.now() + maxAge);
    const expiresSql = expiresAt.toISOString().slice(0, 19).replace('T', ' ');
    const userId = sessionData?.userId ? Number(sessionData.userId) : null;
    const serialized = JSON.stringify(sessionData);

    this.db
      .query(
        `INSERT INTO sessions (session_id, user_id, expires_at, data_json)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), expires_at = VALUES(expires_at), data_json = VALUES(data_json)`,
        [sid, userId, expiresSql, serialized]
      )
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }

  destroy(sid, callback) {
    this.db
      .query('DELETE FROM sessions WHERE session_id = ?', [sid])
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }

  touch(sid, sessionData, callback) {
    const maxAge = sessionData?.cookie?.maxAge || this.ttlMs;
    const expiresAt = new Date(Date.now() + maxAge);
    const expiresSql = expiresAt.toISOString().slice(0, 19).replace('T', ' ');

    this.db
      .query('UPDATE sessions SET expires_at = ? WHERE session_id = ?', [expiresSql, sid])
      .then(() => callback && callback(null))
      .catch((err) => callback && callback(err));
  }
}
