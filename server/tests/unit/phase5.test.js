import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScenarioAssessment } from '../../src/services/riskEngine.js';
import {
  DEMO_SYNTHETIC_COHORT,
  performChronologicalSplit,
  trainAndEvaluateSeasonalModel
} from '../../src/services/mlAdapter.js';

test('Three measures stay strictly separate and scenario runs are reproducible by seed', () => {
  const sampleAllocs = [
    {
      plot_id: 1,
      plot_name: 'Plot A',
      crop_name_en: 'Soybean',
      allocated_acres: 4.0,
      total_cost_paise: 5000000,
      expected_yield_qtl_per_acre: 7.0,
      expected_price_per_qtl_paise: 460000,
      cost_origin: 'illustrative_demo',
      sowing_window: 'Mid-June'
    }
  ];

  const run1 = computeScenarioAssessment({
    allocations: sampleAllocs,
    targetNetIncomePaise: 5000000,
    scenarioInputs: { monsoonDelayDays: 25, waterAvailabilityFactor: 0.8 },
    waterSources: [{ availability_status: 'unknown', quantity_status: 'unknown' }],
    electricityProfiles: [{ verification_status: 'unconfirmed' }],
    randomSeed: 202607,
    iterations: 300
  });

  const run2 = computeScenarioAssessment({
    allocations: sampleAllocs,
    targetNetIncomePaise: 5000000,
    scenarioInputs: { monsoonDelayDays: 25, waterAvailabilityFactor: 0.8 },
    waterSources: [{ availability_status: 'unknown', quantity_status: 'unknown' }],
    electricityProfiles: [{ verification_status: 'unconfirmed' }],
    randomSeed: 202607,
    iterations: 300
  });

  assert.equal(run1.isSimulated, true);
  assert.equal(run1.targetAchievement.probabilityPct, run2.targetAchievement.probabilityPct);
  assert.equal(run1.financialLoss.probabilityPct, run2.financialLoss.probabilityPct);
  assert.equal(run1.modelConfidence.scorePct, run2.modelConfidence.scorePct);
  assert.match(run1.modelConfidence.label, /NOT a probability of crop success/i);
  assert.notEqual(run1.targetAchievement.probabilityPct, run1.modelConfidence.scorePct);
});

test('Missing cost/yield inputs refuse Monte Carlo fabrication and missing deadlines report not validated', () => {
  const missingInputsRun = computeScenarioAssessment({
    allocations: [
      {
        plot_id: 2,
        plot_name: 'Plot B',
        crop_name_en: 'Soybean',
        allocated_acres: 3.5,
        total_cost_paise: null,
        expected_yield_qtl_per_acre: null,
        expected_price_per_qtl_paise: null,
        sowing_window: null
      }
    ],
    targetNetIncomePaise: null,
    scenarioInputs: { heavyRainAtSensitiveWindow: true },
    waterSources: [],
    electricityProfiles: []
  });

  assert.equal(missingInputsRun.targetAchievement.available, false);
  assert.equal(missingInputsRun.financialLoss.available, false);
  assert.equal(missingInputsRun.simulationsRun, 0);
  assert.equal(missingInputsRun.affectedDecisions[0].decisionDeadline, 'not validated');
  assert.equal(missingInputsRun.affectedDecisions[0].deadlineValidated, false);
});

test('ML adapter gates live training on insufficient/synthetic data and enforces chronological split', () => {
  // Attempt to feed synthetic data into live_farmer path -> must exclude synthetic rows and fail gate
  const liveAttempt = trainAndEvaluateSeasonalModel({
    observations: DEMO_SYNTHETIC_COHORT,
    cohortType: 'live_farmer',
    minLiveSeasons: 3,
    minLiveSamples: 30
  });
  assert.equal(liveAttempt.validationPassed, false);
  assert.equal(liveAttempt.usedDeterministicFallback, true);
  assert.equal(liveAttempt.sampleCount, 0);

  // Chronological split on synthetic cohort: train years strictly < test year
  const split = performChronologicalSplit(DEMO_SYNTHETIC_COHORT);
  assert.equal(split.valid, true);
  assert.ok(Math.max(...split.trainYears) < Math.min(...split.testYears));

  const demoRun = trainAndEvaluateSeasonalModel({
    observations: DEMO_SYNTHETIC_COHORT,
    cohortType: 'demo_synthetic'
  });
  assert.equal(demoRun.validationPassed, true);
  assert.equal(demoRun.chronologicalSplit.leakageCheckPassed, true);
  assert.match(demoRun.label, /SYNTHETIC TRAINING DATA/i);
});
