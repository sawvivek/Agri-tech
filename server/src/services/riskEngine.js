import { AppError } from '../utils/errors.js';
import { sumPaise } from '../utils/money.js';
import { createPlanWithVersion, approvePlanVersion, evaluateCropFeasibilityForPlot } from './cropPlannerService.js';
import { recordAuditEvent } from './auditService.js';

export const SCENARIO_PRESETS = {
  baseline_check: {
    code: 'baseline_check',
    label: 'Baseline Plan Inspection (No Shock)',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    }
  },
  delayed_monsoon: {
    code: 'delayed_monsoon',
    label: 'Delayed Monsoon / Delayed Onset (25 days)',
    defaults: {
      monsoonDelayDays: 25,
      drySpellDays: 0,
      waterAvailabilityFactor: 0.85,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    }
  },
  dry_spell: {
    code: 'dry_spell',
    label: 'Initial Rain Followed by Prolonged Dry Spell (18 days)',
    defaults: {
      monsoonDelayDays: 5,
      drySpellDays: 18,
      waterAvailabilityFactor: 0.7,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 5,
      salePriceChangePct: 0
    }
  },
  borewell_shortage: {
    code: 'borewell_shortage',
    label: 'Reduced Borewell Availability',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 10,
      waterAvailabilityFactor: 0.55,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 4,
      salePriceChangePct: 0
    }
  },
  farm_pond_shortage: {
    code: 'farm_pond_shortage',
    label: 'Farm-Pond Water Shortage',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 12,
      waterAvailabilityFactor: 0.6,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    }
  },
  power_outage_shift: {
    code: 'power_outage_shift',
    label: 'Agricultural Power Supply Shift / Outage',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 6,
      waterAvailabilityFactor: 0.8,
      powerShiftImpactPct: 35,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 6,
      salePriceChangePct: 0
    }
  },
  heavy_rain_window: {
    code: 'heavy_rain_window',
    label: 'Heavy Rainfall at Sensitive Operation Window',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: true,
      pestConcernReported: false,
      inputCostChangePct: 8,
      salePriceChangePct: -5
    }
  },
  pest_concern: {
    code: 'pest_concern',
    label: 'Reported Pest/Disease Concern (Risk Review Only)',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 4,
      waterAvailabilityFactor: 0.95,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: true,
      inputCostChangePct: 10,
      salePriceChangePct: -4
    }
  },
  input_price_hike: {
    code: 'input_price_hike',
    label: 'Input Price Increase (+18%)',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 18,
      salePriceChangePct: 0
    }
  },
  sale_price_drop: {
    code: 'sale_price_drop',
    label: 'Expected Sale-Price Decrease (-15%)',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 0,
      salePriceChangePct: -15
    }
  },
  custom_crop_area: {
    code: 'custom_crop_area',
    label: 'Farmer-Proposed Crop / Area Change',
    defaults: {
      monsoonDelayDays: 0,
      drySpellDays: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    }
  }
};

/**
 * Reproducible seeded PRNG (Mulberry32) so identical scenarios produce exact same Monte Carlo distributions.
 */
export function createSeededRng(seed = 202607) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure deterministic + justified-Monte-Carlo scenario computation.
 * Strictly separates:
 *  1) Target achievement probability (or unavailable when target/distributions missing)
 *  2) Financial loss probability (or unavailable when cost/revenue distributions missing)
 *  3) Model/data confidence (evidence completeness — NEVER a crop success probability)
 */
export function computeScenarioAssessment({
  allocations = [],
  targetNetIncomePaise = null,
  scenarioInputs = {},
  waterSources = [],
  electricityProfiles = [],
  randomSeed = 202607,
  iterations = 400
}) {
  const safeInputs = {
    monsoonDelayDays: Math.min(60, Math.max(0, Number(scenarioInputs.monsoonDelayDays || 0))),
    drySpellDays: Math.min(45, Math.max(0, Number(scenarioInputs.drySpellDays || 0))),
    waterAvailabilityFactor: Math.min(1.2, Math.max(0.1, Number(scenarioInputs.waterAvailabilityFactor ?? 1.0))),
    powerShiftImpactPct: Math.min(100, Math.max(0, Number(scenarioInputs.powerShiftImpactPct || 0))),
    heavyRainAtSensitiveWindow: Boolean(scenarioInputs.heavyRainAtSensitiveWindow),
    pestConcernReported: Boolean(scenarioInputs.pestConcernReported),
    inputCostChangePct: Math.min(100, Math.max(-50, Number(scenarioInputs.inputCostChangePct || 0))),
    salePriceChangePct: Math.min(50, Math.max(-70, Number(scenarioInputs.salePriceChangePct || 0)))
  };

  if (!allocations.length) {
    return {
      isSimulated: true,
      scenarioInputs: safeInputs,
      riskBand: 'Unknown',
      riskDrivers: ['No saved crop allocations found for baseline comparison.'],
      baselineSummary: { totalCostPaise: null, expectedGrossRevenuePaise: null, expectedNetReturnPaise: null },
      scenarioSummary: { totalCostPaise: null, expectedGrossRevenuePaise: null, expectedNetReturnPaise: null },
      targetAchievement: {
        available: false,
        probabilityPct: null,
        targetDefinition: 'Farmer-selected net return target',
        reasonUnavailable: 'No crop allocations or cost/yield assumptions available to simulate.'
      },
      financialLoss: {
        available: false,
        probabilityPct: null,
        lossDefinition: 'Simulated gross revenue minus included costs < 0',
        reasonUnavailable: 'Cost and yield/price assumptions are missing.'
      },
      modelConfidence: {
        scorePct: 10,
        band: 'Low / Unknown',
        label: 'Evidence & data completeness — NOT a success probability',
        missingFactors: ['Farm plots and crop allocations', 'Cost and yield assumptions', 'Water/power observations']
      },
      affectedDecisions: [],
      alternatives: [],
      simulationsRun: 0,
      randomSeed,
      modelVersion: '1.0-deterministic'
    };
  }

  // Check whether every allocation has defined cost + yield + price assumptions
  const hasCompleteFinancials = allocations.every(
    (a) =>
      a.total_cost_paise !== null &&
      a.total_cost_paise !== undefined &&
      a.expected_yield_qtl_per_acre !== null &&
      a.expected_price_per_qtl_paise !== null
  );

  const baselineCostPaise = hasCompleteFinancials
    ? sumPaise(allocations.map((a) => Number(a.total_cost_paise)))
    : null;
  const baselineRevenuePaise = hasCompleteFinancials
    ? sumPaise(
        allocations.map((a) =>
          Math.round(Number(a.allocated_acres) * Number(a.expected_yield_qtl_per_acre) * Number(a.expected_price_per_qtl_paise))
        )
      )
    : null;
  const baselineNetPaise =
    baselineCostPaise !== null && baselineRevenuePaise !== null ? baselineRevenuePaise - baselineCostPaise : null;

  // Compute scenario deterministic stress factor (correlated weather/water stresses combined carefully, not double-counted)
  const delayPenalty = safeInputs.monsoonDelayDays > 14 ? Math.min(0.28, (safeInputs.monsoonDelayDays - 14) * 0.012) : 0;
  const drySpellPenalty = safeInputs.drySpellDays > 10 ? Math.min(0.30, (safeInputs.drySpellDays - 10) * 0.014) : 0;
  const waterPenalty = safeInputs.waterAvailabilityFactor < 0.85 ? (0.85 - safeInputs.waterAvailabilityFactor) * 0.35 : 0;
  const powerPenalty = safeInputs.powerShiftImpactPct > 0 ? (safeInputs.powerShiftImpactPct / 100) * 0.12 : 0;
  const rainWindowPenalty = safeInputs.heavyRainAtSensitiveWindow ? 0.12 : 0;
  const pestPenalty = safeInputs.pestConcernReported ? 0.14 : 0;

  // Bounded combined stress factor (diminishing marginal overlap rather than naive additive sum)
  const survivalProduct =
    (1 - delayPenalty) *
    (1 - drySpellPenalty) *
    (1 - waterPenalty) *
    (1 - powerPenalty) *
    (1 - rainWindowPenalty) *
    (1 - pestPenalty);
  const scenarioYieldFactor = Number(Math.max(0.25, survivalProduct).toFixed(4));

  const scenarioCostPaise = hasCompleteFinancials
    ? Math.round(baselineCostPaise * (1 + safeInputs.inputCostChangePct / 100))
    : null;
  const scenarioRevenuePaise = hasCompleteFinancials
    ? Math.round(baselineRevenuePaise * scenarioYieldFactor * (1 + safeInputs.salePriceChangePct / 100))
    : null;
  const scenarioNetPaise =
    scenarioCostPaise !== null && scenarioRevenuePaise !== null ? scenarioRevenuePaise - scenarioCostPaise : null;

  // Risk drivers (rule-based)
  const riskDrivers = [];
  if (safeInputs.monsoonDelayDays >= 14) riskDrivers.push(`Monsoon onset delayed ${safeInputs.monsoonDelayDays} days (past optimal VNMKV June sowing window)`);
  if (safeInputs.drySpellDays >= 12) riskDrivers.push(`Prolonged dry spell (${safeInputs.drySpellDays} days) stresses flowering/pod filling`);
  if (safeInputs.waterAvailabilityFactor < 0.8) riskDrivers.push(`Water availability reduced to ${Math.round(safeInputs.waterAvailabilityFactor * 100)}% of baseline assumption`);
  if (safeInputs.powerShiftImpactPct > 0) riskDrivers.push(`Pump power shift/outage impact (${safeInputs.powerShiftImpactPct}%) constrains timely irrigation`);
  if (safeInputs.heavyRainAtSensitiveWindow) riskDrivers.push('Heavy rain at sensitive operation window risks spraying/harvest loss');
  if (safeInputs.pestConcernReported) riskDrivers.push('Reported pest/disease concern — requires field inspection/KVK check (no automated diagnosis)');
  if (safeInputs.inputCostChangePct > 0) riskDrivers.push(`Input costs increased by +${safeInputs.inputCostChangePct}%`);
  if (safeInputs.salePriceChangePct < 0) riskDrivers.push(`Expected sale price decreased by ${safeInputs.salePriceChangePct}%`);
  if (!riskDrivers.length) riskDrivers.push('No acute simulated shock applied beyond baseline seasonal uncertainty.');

  const totalStressPct = Math.round((1 - scenarioYieldFactor) * 100) + Math.max(0, safeInputs.inputCostChangePct) + Math.max(0, -safeInputs.salePriceChangePct);
  let riskBand = 'Lower';
  if (!hasCompleteFinancials && !riskDrivers.length) riskBand = 'Unknown';
  else if (totalStressPct >= 30 || (scenarioNetPaise !== null && scenarioNetPaise < 0)) riskBand = 'Elevated';
  else if (totalStressPct >= 12) riskBand = 'Moderate';

  // Seeded Monte Carlo ONLY when complete cost + yield + price assumptions exist
  let targetAchievement;
  let financialLoss;
  let simulationsRun = 0;

  if (hasCompleteFinancials) {
    const rng = createSeededRng(randomSeed);
    let lossCount = 0;
    let targetHitCount = 0;
    const netSamples = [];

    for (let i = 0; i < iterations; i += 1) {
      // Single shared weather/yield shock factor + bounded price shock (Box-Muller-like triangular spread)
      const yieldDraw = 0.78 + (rng() + rng()) * 0.22; // centered ~1.0, range 0.78..1.22
      const priceDraw = 0.84 + (rng() + rng()) * 0.16; // centered ~1.0, range 0.84..1.16
      const costDraw = 0.94 + (rng() + rng()) * 0.08;  // centered ~1.02

      const simRev = Math.round(scenarioRevenuePaise * yieldDraw * priceDraw);
      const simCost = Math.round(scenarioCostPaise * costDraw);
      const simNet = simRev - simCost;
      netSamples.push(simNet);
      if (simNet < 0) lossCount += 1;
      if (targetNetIncomePaise !== null && simNet >= Number(targetNetIncomePaise)) targetHitCount += 1;
    }

    simulationsRun = iterations;
    const lossProbPct = Number(((lossCount / iterations) * 100).toFixed(1));
    financialLoss = {
      available: true,
      probabilityPct: lossProbPct,
      lossDefinition: 'Simulated revenue minus included plan costs < ₹0 (excludes unrecorded household/fixed overhead).',
      assumptionBasis: 'Seeded illustrative range (±22% yield, ±16% price) on farmer/demo assumptions — NOT calibrated historical actuarial odds.'
    };

    if (targetNetIncomePaise !== null && Number(targetNetIncomePaise) > 0) {
      targetAchievement = {
        available: true,
        probabilityPct: Number(((targetHitCount / iterations) * 100).toFixed(1)),
        targetNetIncomePaise: Number(targetNetIncomePaise),
        targetDefinition: `Net return >= ₹${Math.round(Number(targetNetIncomePaise) / 100).toLocaleString('en-IN')}`,
        assumptionBasis: 'Derived from seeded scenario assumptions only.'
      };
    } else {
      targetAchievement = {
        available: false,
        probabilityPct: null,
        targetDefinition: 'No target net income selected',
        reasonUnavailable: 'Set an optional rupee target in your profile or plan to measure target-achievement probability.'
      };
    }
  } else {
    targetAchievement = {
      available: false,
      probabilityPct: null,
      targetDefinition: 'Farmer-selected net return target',
      reasonUnavailable: 'Missing input cost, expected yield, or sale price assumptions. Unknown values are not fabricated.'
    };
    financialLoss = {
      available: false,
      probabilityPct: null,
      lossDefinition: 'Revenue minus included costs < 0',
      reasonUnavailable: 'Cannot run Monte Carlo loss distribution without entered cost and expected price/yield assumptions.'
    };
  }

  // Model / Data Confidence (strictly evidence quality — NOT crop success probability!)
  const missingFactors = [];
  let confScore = 90;
  const hasUnknownWater = !waterSources.length || waterSources.some((w) => w.quantity_status === 'unknown' || w.availability_status === 'unknown');
  if (hasUnknownWater) {
    confScore -= 25;
    missingFactors.push('Water volume/availability is marked unknown');
  }
  const hasUnconfirmedPower = !electricityProfiles.length || electricityProfiles.some((e) => e.verification_status === 'unconfirmed');
  if (hasUnconfirmedPower) {
    confScore -= 15;
    missingFactors.push('Agricultural power schedule is unconfirmed');
  }
  if (!hasCompleteFinancials) {
    confScore -= 30;
    missingFactors.push('Input cost, yield, or expected sale price assumptions missing');
  }
  if (allocations.some((a) => a.cost_origin === 'illustrative_demo')) {
    confScore -= 15;
    missingFactors.push('Uses synthetic/illustrative demo cost assumptions');
  }
  confScore = Math.max(10, Math.min(95, confScore));

  const modelConfidence = {
    scorePct: confScore,
    band: confScore >= 70 ? 'Moderate Evidence' : confScore >= 45 ? 'Limited Evidence' : 'Low Evidence',
    label: 'Evidence & data completeness — NOT a probability of crop success',
    missingFactors
  };

  // Affected decisions & supported alternatives
  const affectedDecisions = allocations.map((alloc) => {
    const cropName = alloc.crop_name_en || alloc.custom_crop_name || 'Crop';
    const hasValidatedWindow = Boolean(alloc.sowing_window) && !safeInputs.heavyRainAtSensitiveWindow && !safeInputs.pestConcernReported;
    return {
      plotId: alloc.plot_id,
      plotName: alloc.plot_name,
      cropName,
      allocatedAcres: Number(alloc.allocated_acres),
      impactNote:
        safeInputs.monsoonDelayDays >= 21 && /soybean/i.test(cropName)
          ? 'ICAR-CRIDA Latur plan recommends Soybean+Tur (4:2) intercrop or moisture-conservation furrows on 3-4 week monsoon delay.'
          : safeInputs.drySpellDays >= 12
            ? 'Intercultural hoeing to form soil mulch + protective irrigation from farm pond/borewell if water is available.'
            : safeInputs.pestConcernReported
              ? 'Document visible symptoms and consult local KVK/extension officer before spraying.'
              : 'Monitor field moisture and input costs under current assumptions.',
      decisionDeadline: hasValidatedWindow ? alloc.sowing_window : 'not validated',
      deadlineValidated: hasValidatedWindow
    };
  });

  const alternatives = [
    {
      code: 'continue_current',
      title: 'Continue Current Approved Plan',
      advantage: 'Zero switching cost; follows baseline plot layout.',
      disadvantage: `Absorbs ${Math.round((1 - scenarioYieldFactor) * 100)}% simulated stress impact if shock occurs.`,
      additionalCostPaise: 0,
      uncertainty: 'Depends on rainfall timing and unconfirmed water/power supply.'
    },
    {
      code: 'modify_activity',
      title: 'Modify Affected Activity (Moisture Conservation / Timing Shift)',
      advantage: 'Applies ICAR-CRIDA furrow/mulching or shifts irrigation timing without changing crops.',
      disadvantage: 'Adds modest labour/operation cost (+₹600/acre illustrative estimate).',
      additionalCostPaise: Math.round(allocations.reduce((s, a) => s + Number(a.allocated_acres || 0), 0) * 60000),
      uncertainty: 'Effectiveness depends on actual field moisture when performed.'
    },
    {
      code: 'switch_to_intercrop',
      title: 'Compare Feasible Contingency Plan (Soybean + Tur 4:2 Intercrop)',
      advantage: 'Backed by ICAR-CRIDA Latur contingency plan for 4-week monsoon delay; spreads weather risk across two crops.',
      disadvantage: 'Requires row spacing adjustment and dual harvesting schedule.',
      additionalCostPaise: null,
      uncertainty: 'Actual seed availability and harvest timing differ from sole soybean.'
    }
  ];

  return {
    isSimulated: true,
    scenarioInputs: safeInputs,
    riskBand,
    riskDrivers,
    baselineSummary: {
      totalCostPaise: baselineCostPaise,
      expectedGrossRevenuePaise: baselineRevenuePaise,
      expectedNetReturnPaise: baselineNetPaise
    },
    scenarioSummary: {
      totalCostPaise: scenarioCostPaise,
      expectedGrossRevenuePaise: scenarioRevenuePaise,
      expectedNetReturnPaise: scenarioNetPaise,
      yieldStressFactor: scenarioYieldFactor
    },
    targetAchievement,
    financialLoss,
    modelConfidence,
    affectedDecisions,
    alternatives,
    simulationsRun,
    randomSeed,
    modelVersion: '1.0-deterministic-mc'
  };
}

export async function runAndPersistScenario(db, userId, payload) {
  const presetCode = SCENARIO_PRESETS[payload.presetCode] ? payload.presetCode : 'baseline_check';
  const preset = SCENARIO_PRESETS[presetCode];

  const farms = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  if (!farms.length) {
    throw new AppError(400, 'NO_FARM', 'Complete farm profile before running scenarios.');
  }
  const farm = farms[0];

  const waterSources = await db.query('SELECT * FROM water_sources WHERE user_id = ? AND farm_id = ?', [userId, farm.id]);
  const electricityProfiles = await db.query('SELECT * FROM electricity_profiles WHERE user_id = ? AND farm_id = ?', [userId, farm.id]);

  // Load approved plan or latest draft plan
  const plans = await db.query(
    "SELECT * FROM farm_plans WHERE user_id = ? ORDER BY FIELD(status, 'approved', 'draft', 'archived'), updated_at DESC LIMIT 1",
    [userId]
  );
  const baselinePlan = plans[0] || null;
  let allocations = [];
  if (baselinePlan?.current_version_id) {
    allocations = await db.query(
      `SELECT ppa.*, p.plot_name, cc.name_en AS crop_name_en
       FROM plan_plot_allocations ppa
       INNER JOIN plots p ON p.id = ppa.plot_id
       LEFT JOIN crop_catalog cc ON cc.id = ppa.crop_id
       WHERE ppa.plan_version_id = ?`,
      [baselinePlan.current_version_id]
    );
  }

  // Optional farmer-proposed custom crop/area override inside the simulation ONLY
  let proposalEvaluation = null;
  if (payload.proposedCustomCropName || payload.proposedCropId) {
    const firstPlot = allocations[0] ? { id: allocations[0].plot_id, plot_name: allocations[0].plot_name } : null;
    const rules = payload.proposedCropId
      ? await db.query(
          `SELECT cr.*, sr.organization AS source_organization, sr.title AS source_title, sr.publication_date
           FROM crop_rules cr LEFT JOIN source_registry sr ON sr.id = cr.source_id
           WHERE cr.crop_id = ? LIMIT 1`,
          [payload.proposedCropId]
        )
      : [];
    proposalEvaluation = evaluateCropFeasibilityForPlot({
      cropRule: rules[0] || null,
      customCropName: payload.proposedCustomCropName || null,
      plot: firstPlot || { soil_type: null },
      waterSources,
      district: farm.district,
      season: baselinePlan?.season || 'Kharif'
    });
  }

  const mergedInputs = {
    ...preset.defaults,
    ...(payload.overrides || {})
  };
  const randomSeed = Number.isInteger(Number(payload.randomSeed)) ? Number(payload.randomSeed) : 202607;

  const computed = computeScenarioAssessment({
    allocations,
    targetNetIncomePaise: baselinePlan?.target_net_income_paise ?? null,
    scenarioInputs: mergedInputs,
    waterSources,
    electricityProfiles,
    randomSeed,
    iterations: 400
  });

  if (proposalEvaluation) {
    computed.farmerProposalEvaluation = proposalEvaluation;
  }

  // Save ONLY in scenario_runs with is_simulated = 1 (never overwrites baseline plan or live weather/history)
  const insertRes = await db.query(
    `INSERT INTO scenario_runs
      (user_id, farm_id, baseline_plan_version_id, preset_code, title, is_simulated, simulated_date,
       random_seed, iterations, inputs_json, baseline_summary_json, scenario_summary_json,
       target_achievement_json, financial_loss_json, model_confidence_json, risk_band,
       affected_decisions_json, alternatives_json, model_version)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      farm.id,
      baselinePlan?.current_version_id ?? null,
      preset.code,
      preset.label,
      payload.simulatedDate || 'Simulated Kharif Week 3',
      randomSeed,
      computed.simulationsRun ?? 0,
      JSON.stringify(computed.scenarioInputs ?? mergedInputs),
      JSON.stringify(computed.baselineSummary ?? {}),
      JSON.stringify(computed.scenarioSummary ?? {}),
      JSON.stringify(computed.targetAchievement ?? {}),
      JSON.stringify(computed.financialLoss ?? {}),
      JSON.stringify(computed.modelConfidence ?? {}),
      computed.riskBand ?? 'Unknown',
      JSON.stringify(computed.affectedDecisions ?? []),
      JSON.stringify(computed.alternatives ?? []),
      computed.modelVersion ?? '1.0-deterministic'
    ]
  );

  return {
    scenarioRunId: insertRes.insertId,
    preset,
    baselinePlan,
    ...computed
  };
}

export async function applyScenarioAsApprovedRevision(db, userId, { scenarioRunId, confirm, decisionReason, alternativeCode }) {
  if (confirm !== true) {
    throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Farmer confirmation is required before saving a plan revision.');
  }

  const runs = await db.query('SELECT * FROM scenario_runs WHERE id = ? AND user_id = ? LIMIT 1', [scenarioRunId, userId]);
  if (!runs.length) throw new AppError(404, 'NOT_FOUND', 'Scenario run not found.');
  const run = runs[0];

  const plans = await db.query(
    'SELECT * FROM farm_plans WHERE user_id = ? AND current_version_id = ? LIMIT 1',
    [userId, run.baseline_plan_version_id]
  );
  if (!plans.length) throw new AppError(404, 'NOT_FOUND', 'Baseline plan not found for revision.');
  const plan = plans[0];

  const baseAllocs = await db.query('SELECT * FROM plan_plot_allocations WHERE plan_version_id = ?', [run.baseline_plan_version_id]);
  const crops = await db.query('SELECT id, crop_code FROM crop_catalog');
  const cropByCode = Object.fromEntries(crops.map((c) => [c.crop_code, c.id]));

  const inputs = typeof run.inputs_json === 'string' ? JSON.parse(run.inputs_json) : run.inputs_json;
  const costFactor = 1 + Number(inputs.inputCostChangePct || 0) / 100;

  const revisedAllocs = baseAllocs.map((a) => {
    const nextCropId =
      alternativeCode === 'switch_to_intercrop' && a.crop_id === cropByCode.soybean && cropByCode.soybean_tur_4_2
        ? cropByCode.soybean_tur_4_2
        : a.crop_id;
    return {
      plotId: a.plot_id,
      blockId: a.block_id,
      cropId: nextCropId,
      customCropName: a.custom_crop_name,
      allocatedAcres: Number(a.allocated_acres),
      inputCostPaise: a.input_cost_paise !== null ? Math.round(Number(a.input_cost_paise) * costFactor) : null,
      labourCostPaise: a.labour_cost_paise,
      irrigationCostPaise: a.irrigation_cost_paise,
      machineryCostPaise: a.machinery_cost_paise,
      otherCostPaise: a.other_cost_paise,
      costOrigin: a.cost_origin,
      expectedYieldQtlPerAcre: a.expected_yield_qtl_per_acre,
      expectedPricePerQtlPaise: a.expected_price_per_qtl_paise
    };
  });

  const { version } = await createPlanWithVersion(db, userId, {
    existingPlanId: plan.id,
    farmId: plan.farm_id,
    planTitle: plan.plan_title,
    season: plan.season,
    cropYear: plan.crop_year,
    objective: plan.objective,
    targetNetIncomePaise: plan.target_net_income_paise,
    dataOrigin: plan.data_origin,
    assumptions: {
      revisedFromScenarioId: run.id,
      presetCode: run.preset_code,
      alternativeChosen: alternativeCode || 'modify_activity'
    },
    allocations: revisedAllocs
  });

  const approved = await approvePlanVersion(db, userId, plan.id, version.id, {
    decisionReason: decisionReason || `Farmer approved revision from Scenario Lab (${run.preset_code})`,
    dataOrigin: plan.data_origin
  });

  await recordAuditEvent(db, {
    userId,
    actorUserId: userId,
    entityType: 'plan_revision',
    entityId: version.id,
    action: 'apply_scenario_revision',
    summary: `Farmer approved new plan version v${version.version_number} from scenario #${run.id}`,
    dataOrigin: plan.data_origin
  });

  return approved;
}
