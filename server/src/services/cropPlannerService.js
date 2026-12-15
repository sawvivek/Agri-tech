import { AppError } from '../utils/errors.js';
import { sumNormalizedAcres } from '../utils/areaUnits.js';
import { sumPaise } from '../utils/money.js';
import { requireNonEmptyString, optionalString, validateEnum } from '../utils/validation.js';
import { ALLOWED_OBJECTIVES, ALLOWED_SEASONS } from './farmProfileService.js';
import { recordAuditEvent } from './auditService.js';

/**
 * Deterministic agronomic feasibility evaluator.
 * Strictly forbids unvalidated or illustrative rules from becoming 'verified_feasible'.
 */
export function evaluateCropFeasibilityForPlot({
  cropRule = null,
  customCropName = null,
  plot,
  waterSources = [],
  district = null,
  season
}) {
  const missingInputs = [];
  if (!plot?.soil_type) {
    missingInputs.push('Plot soil type/depth is not recorded');
  }
  const hasKnownWater = waterSources.some((w) => w.availability_status !== 'unknown');
  if (!waterSources.length || !hasKnownWater) {
    missingInputs.push('Water availability is currently unknown or unrecorded');
  }

  if (!cropRule) {
    return {
      feasibilityStatus: 'not_validated',
      explanation: customCropName
        ? `No verified regional rule found for "${customCropName}" in ${district || 'your district'} (${season}). Cannot confirm suitability.`
        : 'No matching crop rule found in the verified registry.',
      missingInputs,
      sourceNote: 'No verified ICAR-CRIDA or Maharashtra Agricultural University rule matched.'
    };
  }

  if (cropRule.rule_status === 'unavailable') {
    return {
      feasibilityStatus: 'not_validated',
      explanation: `Not validated for ${district || cropRule.state} (${season}): ${cropRule.constraints_text || cropRule.limitations}`,
      missingInputs,
      sourceNote: cropRule.source_organization || 'Unvalidated'
    };
  }

  if (cropRule.rule_status === 'illustrative_demo') {
    return {
      feasibilityStatus: 'illustrative_demo',
      explanation: `Sample / illustrative demo rule only — NOT verified agronomic advice. ${cropRule.constraints_text || ''}`,
      missingInputs,
      sourceNote: `${cropRule.source_organization || 'Demo fixture'} (${cropRule.rule_status})`
    };
  }

  const districtMismatch = district && cropRule.district && district.toLowerCase() !== cropRule.district.toLowerCase();
  const needsConfirmedWater =
    cropRule.water_requirement_level === 'supplemental_irrigation' ||
    cropRule.water_requirement_level === 'high_irrigation';
  const hasDryOnlyWater = waterSources.length > 0 && waterSources.every((w) => w.availability_status === 'dry');

  if (cropRule.rule_status === 'conditional' || districtMismatch || (needsConfirmedWater && (!hasKnownWater || hasDryOnlyWater))) {
    const reasons = [];
    if (districtMismatch) {
      reasons.push(`Rule was authored for ${cropRule.district}, whereas your farm is in ${district}`);
    }
    if (needsConfirmedWater && (!hasKnownWater || hasDryOnlyWater)) {
      reasons.push(`Crop needs ${cropRule.water_requirement_level.replace('_', ' ')}, while current water availability is ${hasDryOnlyWater ? 'dry' : 'unknown'}`);
    }
    if (cropRule.rule_status === 'conditional') {
      reasons.push(cropRule.constraints_text);
    }
    return {
      feasibilityStatus: 'conditional',
      explanation: `Conditional match (${cropRule.source_organization}): ${reasons.join('; ')}.`,
      missingInputs,
      sourceNote: `${cropRule.source_organization} — ${cropRule.source_title}`
    };
  }

  // Only verified rules matching season, district/zone, and resource prerequisites reach here
  return {
    feasibilityStatus: 'verified_feasible',
    explanation: `Verified regional fit for ${cropRule.district || cropRule.state} (${season}) per ${cropRule.source_organization}. Varieties: ${cropRule.variety || 'See source'}. ${cropRule.constraints_text || ''}`,
    missingInputs,
    sourceNote: `${cropRule.source_organization} (${cropRule.publication_date || 'current'})`
  };
}

export function computeAllocationFinancials(alloc) {
  const fields = [
    alloc.inputCostPaise,
    alloc.labourCostPaise,
    alloc.irrigationCostPaise,
    alloc.machineryCostPaise,
    alloc.otherCostPaise
  ];
  const anyCostEntered = fields.some((v) => v !== null && v !== undefined && Number.isInteger(Number(v)));
  if (!anyCostEntered) {
    return {
      totalCostPaise: null,
      costOrigin: 'not_enough_data',
      estimatedRevenuePaise: null
    };
  }
  const totalCostPaise = sumPaise(fields.map((v) => (v === null || v === undefined ? 0 : Number(v))));
  let estimatedRevenuePaise = null;
  if (alloc.expectedYieldQtlPerAcre && alloc.expectedPricePerQtlPaise) {
    estimatedRevenuePaise = Math.round(
      Number(alloc.allocatedAcres) * Number(alloc.expectedYieldQtlPerAcre) * Number(alloc.expectedPricePerQtlPaise)
    );
  }
  return {
    totalCostPaise,
    costOrigin: alloc.costOrigin || 'farmer_entered',
    estimatedRevenuePaise
  };
}

export async function getCropCatalogueAndSources(db) {
  const sources = await db.query('SELECT * FROM source_registry ORDER BY id ASC');
  const seasons = await db.query('SELECT * FROM crop_seasons ORDER BY id ASC');
  const crops = await db.query('SELECT * FROM crop_catalog ORDER BY id ASC');
  const rules = await db.query(
    `SELECT cr.*, cc.crop_code, cc.name_en, cc.name_mr, cc.name_hi, cc.category, cc.icon_key,
            sr.organization AS source_organization, sr.title AS source_title, sr.url AS source_url,
            sr.publication_date, sr.verification_status AS source_verification_status
     FROM crop_rules cr
     INNER JOIN crop_catalog cc ON cc.id = cr.crop_id
     LEFT JOIN source_registry sr ON sr.id = cr.source_id
     ORDER BY FIELD(cr.rule_status, 'verified', 'conditional', 'illustrative_demo', 'unavailable'), cr.id ASC`
  );
  return { sources, seasons, crops, rules };
}

export async function listPlansForUser(db, userId) {
  const plans = await db.query('SELECT * FROM farm_plans WHERE user_id = ? ORDER BY updated_at DESC, id DESC', [userId]);
  const versions = await db.query('SELECT * FROM plan_versions WHERE user_id = ? ORDER BY plan_id ASC, version_number DESC', [userId]);
  const allocations = await db.query(
    `SELECT ppa.*, p.plot_name, p.normalized_acres AS plot_acres, p.cultivation_arrangement,
            cc.name_en AS crop_name_en, cc.name_mr AS crop_name_mr, cc.name_hi AS crop_name_hi,
            cr.rule_status, cr.variety, sr.organization AS source_organization
     FROM plan_plot_allocations ppa
     INNER JOIN plan_versions pv ON pv.id = ppa.plan_version_id
     INNER JOIN plots p ON p.id = ppa.plot_id
     LEFT JOIN crop_catalog cc ON cc.id = ppa.crop_id
     LEFT JOIN crop_rules cr ON cr.id = ppa.crop_rule_id
     LEFT JOIN source_registry sr ON sr.id = cr.source_id
     WHERE pv.user_id = ?
     ORDER BY ppa.id ASC`,
    [userId]
  );

  const approvals = await db.query('SELECT * FROM plan_approvals WHERE user_id = ? ORDER BY approved_at DESC', [userId]);

  const enriched = plans.map((plan) => {
    const planVersions = versions
      .filter((v) => v.plan_id === plan.id)
      .map((v) => ({
        ...v,
        allocations: allocations.filter((a) => a.plan_version_id === v.id)
      }));
    return {
      ...plan,
      versions: planVersions,
      currentVersion: planVersions.find((v) => v.id === plan.current_version_id) || planVersions[0] || null
    };
  });

  return { plans: enriched, approvals };
}

export async function createPlanWithVersion(db, userId, payload) {
  const season = validateEnum(payload.season, ALLOWED_SEASONS, 'season');
  const objective = validateEnum(payload.objective || 'balance_risk_return', ALLOWED_OBJECTIVES, 'objective');
  const planTitle = requireNonEmptyString(payload.planTitle, 'planTitle', 190);
  const cropYear = requireNonEmptyString(payload.cropYear || '2026-27', 'cropYear', 16);
  const allocationsInput = Array.isArray(payload.allocations) ? payload.allocations : [];
  if (!allocationsInput.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'At least one plot crop allocation is required.');
  }

  return db.withTransaction(async (txDb) => {
    const farmRows = payload.farmId
      ? await txDb.query('SELECT * FROM farms WHERE id = ? AND user_id = ? LIMIT 1', [payload.farmId, userId])
      : await txDb.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
    if (!farmRows.length) {
      throw new AppError(400, 'NO_FARM', 'Please complete farm location and plots before creating a crop plan.');
    }
    const farm = farmRows[0];

    const plots = await txDb.query('SELECT * FROM plots WHERE user_id = ? AND farm_id = ? AND is_archived = 0', [userId, farm.id]);
    const plotById = Object.fromEntries(plots.map((p) => [p.id, p]));
    const waterSources = await txDb.query('SELECT * FROM water_sources WHERE user_id = ? AND farm_id = ?', [userId, farm.id]);
    const rules = await txDb.query(
      `SELECT cr.*, sr.organization AS source_organization, sr.title AS source_title, sr.publication_date
       FROM crop_rules cr LEFT JOIN source_registry sr ON sr.id = cr.source_id`
    );

    // Check per-plot total allocated acres does not exceed plot acres
    const perPlotSum = new Map();
    for (const item of allocationsInput) {
      const plot = plotById[Number(item.plotId)];
      if (!plot) throw new AppError(403, 'FORBIDDEN', 'One of the selected plots does not belong to your farm.');
      const acres = Number(item.allocatedAcres);
      if (!Number.isFinite(acres) || acres <= 0) {
        throw new AppError(400, 'INVALID_AREA', 'Allocated acres must be greater than 0.');
      }
      perPlotSum.set(plot.id, Number(((perPlotSum.get(plot.id) || 0) + acres).toFixed(4)));
    }
    for (const [plotId, sumAcres] of perPlotSum.entries()) {
      const plot = plotById[plotId];
      if (sumAcres > Number(plot.normalized_acres) + 0.0001 && !payload.allowOverAllocationConfirm) {
        throw new AppError(
          409,
          'ALLOCATION_EXCEEDS_PLOT',
          `Allocated acres (${sumAcres}) exceed ${plot.plot_name} size (${Number(plot.normalized_acres)} acres).`
        );
      }
    }

    let planId = payload.existingPlanId ? Number(payload.existingPlanId) : null;
    let nextVersionNumber = 1;

    if (planId) {
      const existingPlans = await txDb.query('SELECT * FROM farm_plans WHERE id = ? AND user_id = ? LIMIT 1', [planId, userId]);
      if (!existingPlans.length) throw new AppError(404, 'NOT_FOUND', 'Plan not found.');
      const maxVer = await txDb.query('SELECT COALESCE(MAX(version_number), 0) AS maxVer FROM plan_versions WHERE plan_id = ?', [planId]);
      nextVersionNumber = Number(maxVer[0]?.maxVer || 0) + 1;
    } else {
      const planRes = await txDb.query(
        `INSERT INTO farm_plans
          (user_id, farm_id, plan_title, season, crop_year, objective, target_net_income_paise, budget_limit_paise, status, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        [
          userId,
          farm.id,
          planTitle,
          season,
          cropYear,
          objective,
          payload.targetNetIncomePaise || null,
          payload.budgetLimitPaise || null,
          payload.dataOrigin || 'farmer_reported'
        ]
      );
      planId = planRes.insertId;
    }

    const totalAllocatedAcres = sumNormalizedAcres(allocationsInput, 'allocatedAcres');
    const evaluatedRows = [];
    const totalCostParts = [];
    let hasAllCostInputs = true;

    for (const item of allocationsInput) {
      const plot = plotById[Number(item.plotId)];
      const cropId = item.cropId ? Number(item.cropId) : null;
      const matchingRule =
        rules.find((r) => (item.cropRuleId ? r.id === Number(item.cropRuleId) : cropId && r.crop_id === cropId && r.season === season)) ||
        rules.find((r) => cropId && r.crop_id === cropId) ||
        null;

      const evalResult = evaluateCropFeasibilityForPlot({
        cropRule: matchingRule,
        customCropName: optionalString(item.customCropName, 120),
        plot,
        waterSources,
        district: farm.district,
        season
      });

      const financials = computeAllocationFinancials(item);
      if (financials.totalCostPaise === null) {
        hasAllCostInputs = false;
      } else {
        totalCostParts.push(financials.totalCostPaise);
      }

      evaluatedRows.push({
        item,
        plot,
        cropId,
        matchingRule,
        evalResult,
        financials
      });
    }

    const estimatedCostTotalPaise = hasAllCostInputs && totalCostParts.length ? sumPaise(totalCostParts) : null;

    const verRes = await txDb.query(
      `INSERT INTO plan_versions
        (plan_id, user_id, version_number, status, total_allocated_acres, estimated_cost_min_paise, estimated_cost_max_paise, assumptions_json, created_by_origin)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?)`,
      [
        planId,
        userId,
        nextVersionNumber,
        totalAllocatedAcres,
        estimatedCostTotalPaise,
        estimatedCostTotalPaise,
        payload.assumptions ? JSON.stringify(payload.assumptions) : null,
        payload.dataOrigin || 'farmer_reported'
      ]
    );
    const versionId = verRes.insertId;

    for (const row of evaluatedRows) {
      await txDb.query(
        `INSERT INTO plan_plot_allocations
          (plan_version_id, plot_id, block_id, crop_id, custom_crop_name, crop_rule_id, allocated_acres,
           feasibility_status, explanation_text, missing_inputs_json, input_cost_paise, labour_cost_paise,
           irrigation_cost_paise, machinery_cost_paise, other_cost_paise, total_cost_paise, cost_origin,
           expected_yield_qtl_per_acre, expected_price_per_qtl_paise, sowing_window, harvest_window)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          versionId,
          row.plot.id,
          row.item.blockId || null,
          row.cropId,
          optionalString(row.item.customCropName, 120),
          row.matchingRule ? row.matchingRule.id : null,
          Number(row.item.allocatedAcres),
          row.evalResult.feasibilityStatus,
          row.evalResult.explanation,
          JSON.stringify(row.evalResult.missingInputs),
          row.item.inputCostPaise ?? null,
          row.item.labourCostPaise ?? null,
          row.item.irrigationCostPaise ?? null,
          row.item.machineryCostPaise ?? null,
          row.item.otherCostPaise ?? null,
          row.financials.totalCostPaise,
          row.financials.costOrigin,
          row.item.expectedYieldQtlPerAcre ?? null,
          row.item.expectedPricePerQtlPaise ?? null,
          row.matchingRule?.sowing_window || null,
          row.matchingRule?.harvest_window || null
        ]
      );
    }

    await txDb.query('UPDATE farm_plans SET current_version_id = COALESCE(current_version_id, ?) WHERE id = ?', [versionId, planId]);

    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'plan_version',
      entityId: versionId,
      action: 'create_plan_version',
      summary: `Saved draft v${nextVersionNumber} for "${planTitle}" (${totalAllocatedAcres} acres)`,
      dataOrigin: payload.dataOrigin || 'farmer_reported'
    });

    const [plan] = await txDb.query('SELECT * FROM farm_plans WHERE id = ?', [planId]);
    const [version] = await txDb.query('SELECT * FROM plan_versions WHERE id = ?', [versionId]);
    return { plan, version };
  });
}

export async function approvePlanVersion(db, userId, planId, versionId, { decisionReason = null, dataOrigin = 'farmer_reported' } = {}) {
  return db.withTransaction(async (txDb) => {
    const verRows = await txDb.query(
      'SELECT * FROM plan_versions WHERE id = ? AND plan_id = ? AND user_id = ? LIMIT 1',
      [versionId, planId, userId]
    );
    if (!verRows.length) {
      throw new AppError(404, 'NOT_FOUND', 'Plan version not found.');
    }

    // Mark previously approved versions superseded without deleting or overwriting them
    await txDb.query(
      "UPDATE plan_versions SET status = 'superseded' WHERE plan_id = ? AND user_id = ? AND status = 'approved' AND id <> ?",
      [planId, userId, versionId]
    );
    await txDb.query(
      "UPDATE plan_versions SET status = 'approved', approval_notes = ?, approved_at = CURRENT_TIMESTAMP WHERE id = ?",
      [optionalString(decisionReason, 500), versionId]
    );
    await txDb.query(
      "UPDATE farm_plans SET status = 'approved', current_version_id = ? WHERE id = ? AND user_id = ?",
      [versionId, planId, userId]
    );
    await txDb.query(
      'INSERT INTO plan_approvals (plan_id, plan_version_id, user_id, decision_reason, data_origin) VALUES (?, ?, ?, ?, ?)',
      [planId, versionId, userId, optionalString(decisionReason, 500), dataOrigin]
    );

    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'plan_approval',
      entityId: versionId,
      action: 'approve_plan_version',
      summary: `Farmer approved plan #${planId} version #${verRows[0].version_number}`,
      dataOrigin
    });

    return listPlansForUser(txDb, userId);
  });
}

export async function evaluateFarmerProposal(db, userId, { plotId, season, cropId = null, customCropName = null }) {
  const plots = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [plotId, userId]);
  if (!plots.length) throw new AppError(404, 'NOT_FOUND', 'Plot not found.');
  const plot = plots[0];

  const farms = await db.query('SELECT * FROM farms WHERE id = ? LIMIT 1', [plot.farm_id]);
  const farm = farms[0] || {};
  const waterSources = await db.query('SELECT * FROM water_sources WHERE user_id = ? AND farm_id = ?', [userId, plot.farm_id]);

  const rules = await db.query(
    `SELECT cr.*, sr.organization AS source_organization, sr.title AS source_title, sr.publication_date
     FROM crop_rules cr LEFT JOIN source_registry sr ON sr.id = cr.source_id
     WHERE cr.season = ?`,
    [validateEnum(season, ALLOWED_SEASONS, 'season')]
  );

  const matchingRule = cropId
    ? rules.find((r) => r.crop_id === Number(cropId)) || null
    : null;

  return evaluateCropFeasibilityForPlot({
    cropRule: matchingRule,
    customCropName: optionalString(customCropName, 120),
    plot,
    waterSources,
    district: farm.district,
    season
  });
}
