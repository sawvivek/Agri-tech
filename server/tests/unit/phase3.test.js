import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAllocationFinancials,
  evaluateCropFeasibilityForPlot
} from '../../src/services/cropPlannerService.js';
import { formatInrFromPaise, rupeesToPaise, sumPaise } from '../../src/utils/money.js';

test('Unvalidated and illustrative_demo rules can NEVER return verified_feasible', () => {
  const plot = { id: 1, plot_name: 'Plot A', soil_type: 'Black soil' };
  const water = [{ id: 1, availability_status: 'adequate' }];

  const unavailableEval = evaluateCropFeasibilityForPlot({
    cropRule: {
      rule_status: 'unavailable',
      state: 'Maharashtra',
      district: 'Latur',
      constraints_text: 'Not validated for Maharashtra',
      source_organization: 'Demo'
    },
    plot,
    waterSources: water,
    district: 'Latur',
    season: 'Rabi'
  });
  assert.equal(unavailableEval.feasibilityStatus, 'not_validated');

  const demoEval = evaluateCropFeasibilityForPlot({
    cropRule: {
      rule_status: 'illustrative_demo',
      state: 'Maharashtra',
      district: 'Latur',
      constraints_text: 'Synthetic only',
      source_organization: 'Demo Fixture'
    },
    plot,
    waterSources: water,
    district: 'Latur',
    season: 'Summer'
  });
  assert.equal(demoEval.feasibilityStatus, 'illustrative_demo');
  assert.notEqual(demoEval.feasibilityStatus, 'verified_feasible');

  const customUnknownEval = evaluateCropFeasibilityForPlot({
    cropRule: null,
    customCropName: 'Apple',
    plot,
    waterSources: water,
    district: 'Latur',
    season: 'Rabi'
  });
  assert.equal(customUnknownEval.feasibilityStatus, 'not_validated');
});

test('Verified Latur rule passes for rainfed Kharif Soybean, while supplemental Rabi Gram stays conditional if water is unknown', () => {
  const plot = { id: 1, plot_name: 'Plot A', soil_type: 'Medium-deep black soil' };
  const unknownWater = [{ id: 1, availability_status: 'unknown' }];

  const soybeanEval = evaluateCropFeasibilityForPlot({
    cropRule: {
      rule_status: 'verified',
      district: 'Latur',
      state: 'Maharashtra',
      water_requirement_level: 'rainfed_medium',
      variety: 'MAUS-71',
      source_organization: 'VNMKV Parbhani',
      publication_date: '2024-06'
    },
    plot,
    waterSources: unknownWater,
    district: 'Latur',
    season: 'Kharif'
  });
  assert.equal(soybeanEval.feasibilityStatus, 'verified_feasible');

  const gramEval = evaluateCropFeasibilityForPlot({
    cropRule: {
      rule_status: 'verified',
      district: 'Latur',
      state: 'Maharashtra',
      water_requirement_level: 'supplemental_irrigation',
      variety: 'Phule Vikram',
      source_organization: 'VNMKV Parbhani',
      source_title: 'Crop Calendar'
    },
    plot,
    waterSources: unknownWater,
    district: 'Latur',
    season: 'Rabi'
  });
  assert.equal(gramEval.feasibilityStatus, 'conditional');
});

test('Deterministic paise money arithmetic avoids floating-point drift and flags missing costs', () => {
  assert.equal(rupeesToPaise(1200.5), 120050);
  assert.equal(sumPaise([120050, 80050]), 200100);
  assert.equal(formatInrFromPaise(120000), '₹1,200');
  assert.equal(formatInrFromPaise(null), 'Not enough data');

  const noCost = computeAllocationFinancials({ allocatedAcres: 4.0 });
  assert.equal(noCost.totalCostPaise, null);
  assert.equal(noCost.costOrigin, 'not_enough_data');

  const withCost = computeAllocationFinancials({
    allocatedAcres: 4.0,
    inputCostPaise: 2400000,
    labourCostPaise: 1600000,
    expectedYieldQtlPerAcre: 7.0,
    expectedPricePerQtlPaise: 460000
  });
  assert.equal(withCost.totalCostPaise, 4000000);
  assert.equal(withCost.estimatedRevenuePaise, 12880000);
});
