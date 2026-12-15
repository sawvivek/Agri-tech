import test from 'node:test';
import assert from 'node:assert/strict';
import { getEnvConfig } from '../../src/config/env.js';
import { createDbPool } from '../../src/db/pool.js';
import { runMigrations } from '../../src/db/migrate.js';
import { runSeed } from '../../src/db/seed.js';
import { resetDemoData } from '../../src/db/resetDemo.js';

test('Real MySQL migration, idempotent double-seed, and demo reset (runs when local MySQL is configured)', async (t) => {
  const env = getEnvConfig();
  const db = createDbPool(env.mysql);
  const health = await db.checkHealth();
  if (!health.connected) {
    await db.close();
    t.skip(`Local MySQL not reachable (${health.errorCode || 'DB_UNAVAILABLE'}). Run 000_create_app_user_and_db.sql and set server/.env first.`);
    return;
  }

  try {
    await runMigrations(db);
    const first = await runSeed(db);
    const second = await runSeed(db);
    assert.equal(first.filled.userId, second.filled.userId);
    assert.equal(first.blank.userId, second.blank.userId);

    const rows = await db.query('SELECT COUNT(*) AS cnt FROM users WHERE is_demo = 1');
    assert.equal(Number(rows[0].cnt), 2);

    await assert.rejects(() => resetDemoData(db, { target: 'filled', confirmed: false }));
  } finally {
    await db.close();
  }
});
