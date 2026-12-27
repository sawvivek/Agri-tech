import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import session from 'express-session';
import {
  FIVES_METADATA,
  applyMidRunBranchEvent,
  getFivesSessionDetail,
  runDeterministicFivesHorizon
} from '../../src/services/simulationEngine.js';
import { createApp } from '../../src/app.js';
import { getEnvConfig } from '../../src/config/env.js';

const BASE_ALLOCATIONS = [
  {
    blockKey: 'blk-1',
    plotId: 101,
    plotName: 'Plot A',
    plotTotalAcres: 4.0,
    arrangement: 'owned',
    cropName: 'Soybean',
    croppingPattern: 'sole',
    allocatedAcres: 4.0,
    inputCostPaise: 4200000,
    labourCostPaise: 1200000,
    expectedYieldQtlPerAcre: 6.5,
    expectedPricePerQtlPaise: 460000
  }
];

test('F.I.V.E.S. metadata reflects official title and supporting tagline', () => {
  assert.match(FIVES_METADATA.moduleName, /F\.I\.V\.E\.S\./);
  assert.equal(FIVES_METADATA.supportingLine, 'A five-star test of agricultural resourcefulness');
});

test('Same baseline, seed and events produce identical F.I.V.E.S. snapshots and results', () => {
  const opts = {
    startDate: '2026-06-15',
    totalDays: 90,
    mode: 'seeded_demo',
    plots: [{ id: 101, plot_name: 'Plot A', normalized_acres: 4.0 }],
    initialAllocations: BASE_ALLOCATIONS,
    scenarioConfig: { monsoonDelayDays: 25, assumeSyntheticWaterBalance: true },
    targetNetIncomePaise: 3000000,
    randomSeed: 202607
  };

  const run1 = runDeterministicFivesHorizon(opts);
  const run2 = runDeterministicFivesHorizon(opts);

  assert.equal(run1.snapshots.length, 91);
  assert.deepEqual(run1.snapshots, run2.snapshots);
  assert.deepEqual(run1.resultSummary, run2.resultSummary);
});

test('Missing water inputs honestly keep water balance incomplete without inventing volumes', () => {
  const run = runDeterministicFivesHorizon({
    startDate: '2026-06-15',
    totalDays: 30,
    mode: 'my_farm',
    plots: [{ id: 101, plot_name: 'Plot A', normalized_acres: 4.0 }],
    initialAllocations: [
      {
        ...BASE_ALLOCATIONS[0],
        inputCostPaise: null,
        labourCostPaise: null,
        expectedYieldQtlPerAcre: null,
        expectedPricePerQtlPaise: null
      }
    ],
    waterSources: [{ availability_status: 'unknown', quantity_status: 'unknown' }],
    scenarioConfig: { assumeSyntheticWaterBalance: false }
  });

  assert.equal(run.snapshots[0].soilMoisturePct, null);
  assert.equal(run.snapshots[0].waterBalanceStatus, 'water balance incomplete');
  assert.equal(run.resultSummary.threeMeasures.targetAchievement.available, false);
  assert.equal(run.resultSummary.threeMeasures.financialLoss.available, false);
});

test('Mid-run branch preserves prior snapshots (< branchDay) and splits plot without exceeding parent area', () => {
  const baseRun = runDeterministicFivesHorizon({
    startDate: '2026-06-15',
    totalDays: 60,
    mode: 'seeded_demo',
    plots: [{ id: 101, plot_name: 'Plot A', normalized_acres: 4.0 }],
    initialAllocations: BASE_ALLOCATIONS,
    scenarioConfig: { monsoonDelayDays: 10, assumeSyntheticWaterBalance: true },
    randomSeed: 202607
  });

  const branchedRun = runDeterministicFivesHorizon({
    startDate: '2026-06-15',
    totalDays: 60,
    mode: 'seeded_demo',
    plots: [{ id: 101, plot_name: 'Plot A', normalized_acres: 4.0 }],
    initialAllocations: BASE_ALLOCATIONS,
    scenarioConfig: { monsoonDelayDays: 10, assumeSyntheticWaterBalance: true },
    midRunEvents: [
      {
        virtualDayIndex: 25,
        eventType: 'split_plot',
        title: 'Split Plot A on Day 25',
        changedValues: { plotId: 101, newBlockAcres: 1.5, newCropName: 'Apple', ruleValidationStatus: 'UNVALIDATED_EXPERIMENT' }
      }
    ],
    randomSeed: 202607,
    fromDayIndex: 25,
    priorSnapshots: baseRun.snapshots
  });

  // Days 0..24 remain bit-for-bit identical
  for (let d = 0; d < 25; d += 1) {
    assert.deepEqual(branchedRun.snapshots[d], baseRun.snapshots[d]);
  }
  // On Day 25, Plot A splits cleanly into 2.5 + 1.5 = 4.0 acres, second block flagged UNVALIDATED_EXPERIMENT
  const blocksD25 = branchedRun.snapshots[25].blocks;
  assert.equal(blocksD25.length, 2);
  const sumAcres = blocksD25.reduce((s, b) => s + b.allocatedAcres, 0);
  assert.equal(sumAcres, 4.0);
  assert.equal(blocksD25[1].ruleValidationStatus, 'UNVALIDATED_EXPERIMENT');
});

test('F.I.V.E.S. enforces cross-farmer session isolation and over-split area guard', async () => {
  const fakeDb = {
    async checkHealth() { return { connected: true, schemaReady: true }; },
    async query(sql, params) {
      if (sql.includes('FROM simulation_sessions WHERE id = ? AND user_id = ?')) {
        // Session 99 belongs ONLY to user 1, NOT user 2
        if (Number(params[0]) === 99 && Number(params[1]) === 1) {
          return [{ id: 99, user_id: 1, farm_id: 1, total_days: 60, current_day_index: 15, virtual_start_date: '2026-06-15' }];
        }
        return [];
      }
      if (sql.includes('FROM simulation_versions')) {
        return [{ id: 5, session_id: 99, user_id: 1, version_number: 1, is_active: 1, label: 'Baseline v1', provenance_json: '{}', input_snapshot_json: '{}' }];
      }
      if (sql.includes('FROM simulation_events')) return [];
      if (sql.includes('FROM simulation_snapshots')) {
        return [{ day_index: 15, state_json: { blocks: [{ plotId: 101, plotName: 'Plot A', plotTotalAcres: 4.0, allocatedAcres: 4.0 }] } }];
      }
      if (sql.includes('FROM simulation_results')) return [];
      return [];
    }
  };

  await assert.rejects(
    () => getFivesSessionDetail(fakeDb, 2, 99),
    (err) => err.code === 'NOT_FOUND'
  );

  await assert.rejects(
    () =>
      applyMidRunBranchEvent(fakeDb, 1, 99, {
        virtualDayIndex: 15,
        eventType: 'split_plot',
        changedValues: { plotId: 101, newBlockAcres: 5.0, newCropName: 'Soybean' }
      }),
    (err) => err.code === 'BLOCK_EXCEEDS_PLOT'
  );

  // Also test HTTP 401 protection on /api/fives/bootstrap
  const app = createApp({ db: fakeDb, env: getEnvConfig(), sessionStoreOverride: new session.MemoryStore() });
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, r));
  try {
    const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/fives/bootstrap`);
    assert.equal(res.status, 401);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});
