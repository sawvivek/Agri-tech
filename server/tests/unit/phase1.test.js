import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import session from 'express-session';
import bcrypt from 'bcryptjs';
import { brand } from '../../src/config/brand.js';
import { splitSqlStatements } from '../../src/db/migrate.js';
import { DEMO_ACCOUNTS } from '../../src/db/demoSeeds.js';
import { createApp } from '../../src/app.js';
import { getEnvConfig } from '../../src/config/env.js';
import { validateEmailIdentifier, validateMobileIdentifier } from '../../src/utils/validation.js';

function createTestHarnessDb() {
  const filledHash = bcrypt.hashSync(DEMO_ACCOUNTS.filled.password, 4);
  const blankHash = bcrypt.hashSync(DEMO_ACCOUNTS.blank.password, 4);
  const users = [
    {
      id: 1,
      uuid: DEMO_ACCOUNTS.filled.uuid,
      display_name: DEMO_ACCOUNTS.filled.displayName,
      preferred_language: 'mr',
      role: 'demo',
      password_hash: filledHash,
      is_demo: 1,
      demo_variant: 'filled',
      onboarding_step: 10,
      onboarding_completed: 1,
      ui_theme_preference: 'day',
      ui_contrast_level: 100
    },
    {
      id: 2,
      uuid: DEMO_ACCOUNTS.blank.uuid,
      display_name: DEMO_ACCOUNTS.blank.displayName,
      preferred_language: 'mr',
      role: 'demo',
      password_hash: blankHash,
      is_demo: 1,
      demo_variant: 'blank',
      onboarding_step: 1,
      onboarding_completed: 0,
      ui_theme_preference: 'day',
      ui_contrast_level: 100
    }
  ];
  const identifiers = [
    { user_id: 1, identifier_type: 'email', identifier_value: DEMO_ACCOUNTS.filled.email, is_primary: 1, is_demo_only: 1 },
    { user_id: 1, identifier_type: 'mobile', identifier_value: DEMO_ACCOUNTS.filled.mobile, is_primary: 1, is_demo_only: 1 },
    { user_id: 2, identifier_type: 'email', identifier_value: DEMO_ACCOUNTS.blank.email, is_primary: 1, is_demo_only: 1 },
    { user_id: 2, identifier_type: 'mobile', identifier_value: DEMO_ACCOUNTS.blank.mobile, is_primary: 1, is_demo_only: 1 }
  ];
  const audits = [];

  return {
    audits,
    async checkHealth() {
      return { connected: true, schemaReady: true, mysqlVersion: '8.0.46-test', database: 'krushi_test' };
    },
    async query(sql, params = []) {
      if (sql.includes('FROM user_auth_identifiers uai')) {
        const [type, val] = params;
        const match = identifiers.find((i) => i.identifier_type === type && i.identifier_value === val);
        if (!match) return [];
        return [users.find((u) => u.id === match.user_id)];
      }
      if (sql.includes('FROM user_auth_identifiers WHERE user_id = ?')) {
        return identifiers.filter((i) => i.user_id === params[0]);
      }
      if (sql.includes('FROM users u') && sql.includes('WHERE u.id = ?')) {
        return users.filter((u) => u.id === params[0]);
      }
      if (sql.startsWith('INSERT INTO audit_events')) {
        audits.push({ sql, params });
        return { insertId: audits.length };
      }
      if (sql.includes('FROM notifications')) {
        return [];
      }
      if (sql.includes('FROM notification_preferences')) {
        return [];
      }
      return [];
    },
    async withTransaction(fn) {
      return fn(this);
    }
  };
}

test('Central brand configuration sets K.R.U.S.H.I name', () => {
  assert.equal(brand.shortName, 'K.R.U.S.H.I');
  assert.equal(brand.fullName, 'Kisaan Real Time Update & Smart Harvesting Intelligence');
});

test('SQL splitter handles comments and semicolons cleanly', () => {
  const stmts = splitSqlStatements('-- comment\nCREATE TABLE a (id INT);\nINSERT INTO a VALUES (\'x;y\');');
  assert.equal(stmts.length, 2);
});

test('Identifier validation supports email and 10-digit demo mobile identifiers', () => {
  assert.equal(validateEmailIdentifier('LATUR.FILLED@demo.test'), 'latur.filled@demo.test');
  assert.equal(validateMobileIdentifier('0000000001'), '0000000001');
  assert.throws(() => validateEmailIdentifier('not-an-email'));
});

test('Both demo accounts sign in via email and mobile with session persistence', async () => {
  const db = createTestHarnessDb();
  const env = { ...getEnvConfig(), demoMode: true, isProduction: false };
  const app = createApp({ db, env, sessionStoreOverride: new session.MemoryStore() });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const loginEmail = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifierType: 'email',
        identifier: DEMO_ACCOUNTS.filled.email,
        password: DEMO_ACCOUNTS.filled.password
      })
    });
    assert.equal(loginEmail.status, 200);
    const cookie = loginEmail.headers.get('set-cookie').split(';')[0];
    const bodyEmail = await loginEmail.json();
    assert.equal(bodyEmail.user.displayName, 'Ganesh Patil');
    assert.equal(bodyEmail.authMode.otpBypassed, true);

    const meRes = await fetch(`http://127.0.0.1:${port}/api/auth/me`, {
      headers: { Cookie: cookie }
    });
    const meJson = await meRes.json();
    assert.equal(meJson.authenticated, true);
    assert.equal(meJson.user.id, 1);

    const loginMobileBlank = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifierType: 'mobile',
        identifier: DEMO_ACCOUNTS.blank.mobile,
        password: DEMO_ACCOUNTS.blank.password
      })
    });
    assert.equal(loginMobileBlank.status, 200);
    const bodyBlank = await loginMobileBlank.json();
    assert.equal(bodyBlank.user.demoVariant, 'blank');
    assert.equal(bodyBlank.user.onboardingCompleted, false);

    const unauthNotif = await fetch(`http://127.0.0.1:${port}/api/notifications`);
    assert.equal(unauthNotif.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
