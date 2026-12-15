import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import {
  normalizeAreaToAcres,
  sumNormalizedAcres,
  validateAllocationWithinPlot
} from '../../src/utils/areaUnits.js';
import { DEMO_ACCOUNTS, seedPhase2FilledFarm } from '../../src/db/demoSeeds.js';
import { createApp } from '../../src/app.js';
import { getEnvConfig } from '../../src/config/env.js';

test('Area conversions and exact 10-acre sum across Plot A, B, C', () => {
  const plotA = normalizeAreaToAcres(4.0, 'acre');
  const plotB = normalizeAreaToAcres(3.5, 'acre');
  const plotC = normalizeAreaToAcres(2.5, 'acre');
  const total = sumNormalizedAcres([
    { normalized_acres: plotA },
    { normalized_acres: plotB },
    { normalized_acres: plotC }
  ]);
  assert.equal(total, 10.0);
  assert.equal(normalizeAreaToAcres(40, 'guntha'), 1.0);
});

test('Block/sole-crop allocation prevents silent over-allocation unless confirmed', () => {
  const blocked = validateAllocationWithinPlot({
    plotAcres: 4.0,
    existingAllocatedAcres: 2.5,
    newAllocatedAcres: 2.0,
    allowOverAllocationConfirm: false
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.exceeds, true);

  const confirmed = validateAllocationWithinPlot({
    plotAcres: 4.0,
    existingAllocatedAcres: 2.5,
    newAllocatedAcres: 2.0,
    allowOverAllocationConfirm: true
  });
  assert.equal(confirmed.ok, true);
});

test('seedPhase2FilledFarm is idempotent when farm already exists', async () => {
  const fakeDb = {
    queries: [],
    async query(sql, params) {
      this.queries.push({ sql, params });
      if (sql.includes('SELECT id FROM farms WHERE user_id = ?')) {
        return [{ id: 99 }];
      }
      throw new Error(`Unexpected insert during idempotent seed: ${sql}`);
    }
  };
  const res = await seedPhase2FilledFarm(fakeDb, 1);
  assert.deepEqual(res, { seeded: false, farmId: 99 });
});

test('Cross-account data isolation prevents blank account from touching filled account plots', async () => {
  const blankHash = bcrypt.hashSync(DEMO_ACCOUNTS.blank.password, 4);
  const db = {
    async checkHealth() {
      return { connected: true, schemaReady: true };
    },
    async query(sql, params = []) {
      if (sql.includes('FROM user_auth_identifiers uai')) {
        return [{
          id: 2,
          uuid: DEMO_ACCOUNTS.blank.uuid,
          display_name: DEMO_ACCOUNTS.blank.displayName,
          preferred_language: 'mr',
          role: 'demo',
          password_hash: blankHash,
          is_demo: 1,
          demo_variant: 'blank',
          onboarding_step: 1,
          onboarding_completed: 0
        }];
      }
      if (sql.includes('FROM user_auth_identifiers WHERE user_id = ?')) {
        return [{ identifier_type: 'mobile', identifier_value: '0000000002', is_primary: 1, is_demo_only: 1 }];
      }
      // Plot 101 belongs to user_id=1, so querying with user_id=2 returns []
      if (sql.includes('FROM plots WHERE id = ? AND user_id = ?')) {
        return [];
      }
      if (sql.includes('FROM users u') && sql.includes('WHERE u.id = ?')) {
        return [{ id: 2, display_name: 'Blank Farmer', preferred_language: 'mr', is_demo: 1, demo_variant: 'blank' }];
      }
      if (sql.includes('FROM farms WHERE user_id = ?')) return [];
      if (sql.includes('FROM plots WHERE user_id = ?')) return [];
      if (sql.includes('FROM plot_blocks WHERE user_id = ?')) return [];
      if (sql.includes('FROM water_sources WHERE user_id = ?')) return [];
      if (sql.includes('FROM electricity_profiles WHERE user_id = ?')) return [];
      if (sql.includes('FROM crop_assignments WHERE user_id = ?')) return [];
      if (sql.includes('FROM audit_events WHERE user_id = ?')) return [];
      return [];
    },
    async withTransaction(fn) {
      return fn(this);
    }
  };

  const env = { ...getEnvConfig(), demoMode: true, isProduction: false };
  const app = createApp({ db, env, sessionStoreOverride: new session.MemoryStore() });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const loginRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifierType: 'mobile',
        identifier: DEMO_ACCOUNTS.blank.mobile,
        password: DEMO_ACCOUNTS.blank.password
      })
    });
    const cookie = loginRes.headers.get('set-cookie').split(';')[0];

    const profileRes = await fetch(`http://127.0.0.1:${port}/api/farm/profile`, {
      headers: { Cookie: cookie }
    });
    const profileJson = await profileRes.json();
    assert.equal(profileJson.plots.length, 0);
    assert.equal(profileJson.totals.totalCultivatedAcres, 0);

    const editPlotRes = await fetch(`http://127.0.0.1:${port}/api/farm/plots/101`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ plotName: 'Hijacked' })
    });
    assert.equal(editPlotRes.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
