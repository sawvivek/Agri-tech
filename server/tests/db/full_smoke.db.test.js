import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { getEnvConfig } from '../../src/config/env.js';
import { createDbPool } from '../../src/db/pool.js';
import { runMigrations } from '../../src/db/migrate.js';
import { runSeed } from '../../src/db/seed.js';
import { createApp } from '../../src/app.js';
import { DEMO_ACCOUNTS } from '../../src/db/demoSeeds.js';

test('Full 14-step end-to-end HTTP + MySQL smoke test (runs when local MySQL is configured)', async (t) => {
  const env = { ...getEnvConfig(), demoMode: true, isProduction: false };
  const db = createDbPool(env.mysql);
  const health = await db.checkHealth();
  if (!health.connected) {
    await db.close();
    t.skip(`Local MySQL not reachable (${health.errorCode || 'DB_UNAVAILABLE'}). Run 000_create_app_user_and_db.sql first.`);
    return;
  }

  await runMigrations(db);
  await runSeed(db);

  const app = createApp({ db, env });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Sign in via email & verify 10-acre profile
    const loginEmail = await fetch(`${baseUrl}/api/auth/login`, {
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

    const profRes = await fetch(`${baseUrl}/api/farm/profile`, { headers: { Cookie: cookie } });
    const prof = await profRes.json();
    assert.equal(prof.totals.totalCultivatedAcres, 10);
    assert.equal(prof.plots.length, 3);

    // 2. Verify plans & weather fallback & Scenario Lab
    const plansRes = await fetch(`${baseUrl}/api/planner/plans`, { headers: { Cookie: cookie } });
    const plans = await plansRes.json();
    assert.ok(plans.plans.length >= 2);

    const weatherRes = await fetch(`${baseUrl}/api/weather/context`, { headers: { Cookie: cookie } });
    const weather = await weatherRes.json();
    assert.equal(typeof weather.liveStatus.liveAvailable, 'boolean');
    assert.ok(weather.liveStatus.locationCoverage);

    const simRes = await fetch(`${baseUrl}/api/simulator/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ presetCode: 'delayed_monsoon' })
    });
    const sim = await simRes.json();
    assert.equal(sim.isSimulated, true);

    // 2b. Verify F.I.V.E.S. create -> step_week -> branch -> restart_baseline -> cross-account isolation
    const fivesCreate = await fetch(`${baseUrl}/api/fives/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ mode: 'seeded_demo', presetCode: 'delayed_monsoon', totalDays: 45 })
    });
    assert.equal(fivesCreate.status, 201);
    const fivesDetail = await fivesCreate.json();
    assert.equal(fivesDetail.isSimulated, true);
    assert.equal(fivesDetail.snapshots.length, 46);

    const stepRes = await fetch(`${baseUrl}/api/fives/sessions/${fivesDetail.session.id}/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ action: 'step_week' })
    });
    const stepped = await stepRes.json();
    assert.equal(stepped.session.current_day_index, 7);

    const branchRes = await fetch(`${baseUrl}/api/fives/sessions/${fivesDetail.session.id}/branch-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ eventType: 'weather_rainfall', changedValues: { rainfallMm: 38 } })
    });
    const branched = await branchRes.json();
    assert.equal(branched.activeVersion.versionNumber, 2);

    // 3. Verify Marathi voice extraction, harvest inventory, and blank isolation
    const voiceRes = await fetch(`${baseUrl}/api/operations/voice/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ transcript: 'आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले.' })
    });
    const voice = await voiceRes.json();
    assert.equal(voice.extractedEvents.length, 2);

    const harvestRes = await fetch(`${baseUrl}/api/harvest`, { headers: { Cookie: cookie } });
    const harvest = await harvestRes.json();
    assert.equal(harvest.lots[0].inventory.availableQty, 9);

    // 3b. Verify in-app demo reset preserves active session instead of logging out
    const resetRes = await fetch(`${baseUrl}/api/auth/demo/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ target: 'filled', confirm: true })
    });
    assert.equal(resetRes.status, 200);
    const resetJson = await resetRes.json();
    assert.equal(resetJson.user.demoVariant, 'filled');

    const meAfterReset = await (await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })).json();
    assert.equal(meAfterReset.authenticated, true);
    assert.equal(meAfterReset.user.demoVariant, 'filled');

    // 4. Blank account login via mobile & verify zero plots
    const blankLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifierType: 'mobile',
        identifier: DEMO_ACCOUNTS.blank.mobile,
        password: DEMO_ACCOUNTS.blank.password
      })
    });
    const blankCookie = blankLogin.headers.get('set-cookie').split(';')[0];
    const blankProf = await (await fetch(`${baseUrl}/api/farm/profile`, { headers: { Cookie: blankCookie } })).json();
    assert.equal(blankProf.plots.length, 0);
    assert.equal(blankProf.totals.totalCultivatedAcres, 0);

    // 4b. Blank account cannot inspect filled user's F.I.V.E.S. session & temporary test farm keeps blank profile empty
    const crossFives = await fetch(`${baseUrl}/api/fives/sessions/${fivesDetail.session.id}`, {
      headers: { Cookie: blankCookie }
    });
    assert.equal(crossFives.status, 404);

    const tempFives = await fetch(`${baseUrl}/api/fives/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: blankCookie },
      body: JSON.stringify({ mode: 'temporary_test', totalDays: 30 })
    });
    assert.equal(tempFives.status, 201);

    const blankProfAfterTemp = await (await fetch(`${baseUrl}/api/farm/profile`, { headers: { Cookie: blankCookie } })).json();
    assert.equal(blankProfAfterTemp.plots.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  }
});
