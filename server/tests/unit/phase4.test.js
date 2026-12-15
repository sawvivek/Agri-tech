import test from 'node:test';
import assert from 'node:assert/strict';
import { createWeatherProvider } from '../../src/services/weatherProvider.js';
import { evaluateWeatherOrResourceImpact } from '../../src/services/weatherDecisionService.js';
import { createNotificationIfUnique } from '../../src/services/notificationService.js';

test('Missing IMD credentials return liveAvailable: false and demo fixtures are explicitly non-live', async () => {
  const provider = createWeatherProvider({ integrations: {} });
  const liveRes = await provider.fetchLiveDistrictWeather('Latur');
  assert.equal(liveRes.liveAvailable, false);
  assert.equal(liveRes.isLive, false);

  const fixture = provider.getDemoFixture('Latur', 'LATUR_DEMO_DELAYED_ONSET');
  assert.equal(fixture.isLive, false);
  assert.match(fixture.sourceLabel, /not live/i);
});

test('Weather-to-decision maps affected plots, favourable updates, and unvalidated deadlines honestly', () => {
  const plots = [{ id: 10, plot_name: 'Plot A' }];
  const allocWithoutWindow = [
    { plan_version_id: 1, plot_id: 10, crop_name_en: 'Soybean', sowing_window: null }
  ];

  const heavyImpacts = evaluateWeatherOrResourceImpact({
    eventKind: 'simulated_fixture',
    rainfallMm: 92,
    warningLevel: 'orange',
    isSimulatedFixture: true,
    sourceLabel: 'Demo weather data — not live',
    allocations: allocWithoutWindow,
    plots
  });
  assert.equal(heavyImpacts.length, 1);
  assert.equal(heavyImpacts[0].severity, 'urgent');
  assert.equal(heavyImpacts[0].deadlineValidated, 0);
  assert.equal(heavyImpacts[0].decisionDeadlineText, 'decision window not validated');

  const goodNews = evaluateWeatherOrResourceImpact({
    eventKind: 'farmer_rainfall',
    rainfallMm: 42,
    warningLevel: 'none',
    isSimulatedFixture: false,
    sourceLabel: 'Farmer-reported rainfall',
    allocations: [{ plan_version_id: 1, plot_id: 10, crop_name_en: 'Soybean', sowing_window: 'Mid-June' }],
    plots
  });
  assert.equal(goodNews[0].severity, 'favourable');
  assert.equal(goodNews[0].deadlineValidated, 1);
});

test('Duplicate alert prevention avoids inserting the same dedupe_key twice', async () => {
  const inserted = [];
  const fakeDb = {
    async query(sql, params) {
      if (sql.includes('SELECT id FROM notifications WHERE user_id = ? AND dedupe_key = ?')) {
        return inserted.some((r) => r.dedupeKey === params[1]) ? [{ id: 1 }] : [];
      }
      if (sql.startsWith('INSERT INTO notifications')) {
        inserted.push({ dedupeKey: params[12] });
        return { insertId: inserted.length };
      }
      return [];
    }
  };

  const first = await createNotificationIfUnique(fakeDb, {
    userId: 1,
    category: 'attention',
    titleText: 'Alert 1',
    bodyText: 'Check drainage',
    dedupeKey: 'alert-2026-12-16-plot10'
  });
  const second = await createNotificationIfUnique(fakeDb, {
    userId: 1,
    category: 'attention',
    titleText: 'Alert 1',
    bodyText: 'Check drainage',
    dedupeKey: 'alert-2026-12-16-plot10'
  });

  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.equal(inserted.length, 1);
});
