import { AppError } from '../utils/errors.js';
import {
  normalizeAreaToAcres,
  sumNormalizedAcres,
  validateAllocationWithinPlot
} from '../utils/areaUnits.js';
import {
  ALLOWED_LANGUAGES,
  optionalString,
  requireNonEmptyString,
  validateEnum,
  validateOptionalNumber
} from '../utils/validation.js';
import { recordAuditEvent } from './auditService.js';

export const ALLOWED_ARRANGEMENTS = new Set(['owned', 'leased', 'sharecropped', 'family_managed', 'other']);
export const ALLOWED_PLOT_STATUS = new Set(['active', 'fallow']);
export const ALLOWED_OBJECTIVES = new Set([
  'reduce_loss',
  'improve_earnings',
  'conserve_water',
  'maintain_plan',
  'balance_risk_return'
]);
export const ALLOWED_WATER_TYPES = new Set([
  'rain',
  'open_well',
  'borewell',
  'farm_pond',
  'canal',
  'community',
  'other'
]);
export const ALLOWED_WATER_AVAILABILITY = new Set(['unknown', 'adequate', 'limited', 'dry']);
export const ALLOWED_POWER_PATTERNS = new Set([
  'unknown',
  'intermittent',
  'day_shift',
  'night_shift',
  'rotational',
  'varies'
]);
export const ALLOWED_SEASONS = new Set(['Kharif', 'Rabi', 'Summer', 'Perennial']);
export const ALLOWED_PATTERNS = new Set(['sole', 'intercrop', 'sequential', 'fallow']);

export async function getFullFarmProfile(db, userId) {
  const userRows = await db.query(
    `SELECT u.id, u.display_name, u.preferred_language, u.is_demo, u.demo_variant,
            fp.primary_language, fp.additional_languages_json, fp.onboarding_step, fp.onboarding_completed,
            fp.state, fp.district, fp.taluka, fp.village, fp.pin_code, fp.location_method,
            fp.approx_cultivated_acres, fp.primary_objective, fp.preferred_market, fp.target_net_income_paise,
            fp.data_origin AS profile_origin
     FROM users u
     LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
     WHERE u.id = ? LIMIT 1`,
    [userId]
  );

  if (!userRows.length) {
    throw new AppError(404, 'NOT_FOUND', 'Farmer account not found.');
  }

  const profileRow = userRows[0];
  const farms = await db.query(
    'SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC',
    [userId]
  );
  const plots = await db.query(
    'SELECT * FROM plots WHERE user_id = ? AND is_archived = 0 ORDER BY id ASC',
    [userId]
  );
  const blocks = await db.query(
    'SELECT * FROM plot_blocks WHERE user_id = ? ORDER BY plot_id ASC, id ASC',
    [userId]
  );
  const waterSources = await db.query(
    'SELECT * FROM water_sources WHERE user_id = ? ORDER BY id ASC',
    [userId]
  );
  const electricityProfiles = await db.query(
    'SELECT * FROM electricity_profiles WHERE user_id = ? ORDER BY id ASC',
    [userId]
  );
  const cropAssignments = await db.query(
    'SELECT * FROM crop_assignments WHERE user_id = ? ORDER BY crop_year DESC, season ASC, id ASC',
    [userId]
  );
  const auditHistory = await db.query(
    'SELECT id, entity_type, entity_id, action, summary, data_origin, created_at FROM audit_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
    [userId]
  );

  const totalCultivatedAcres = sumNormalizedAcres(plots, 'normalized_acres');
  const arrangementBreakdown = {};
  for (const arr of ALLOWED_ARRANGEMENTS) {
    arrangementBreakdown[arr] = sumNormalizedAcres(
      plots.filter((p) => p.cultivation_arrangement === arr),
      'normalized_acres'
    );
  }

  const missingPrompts = [];
  if (!profileRow.district || !profileRow.taluka) {
    missingPrompts.push({
      key: 'location',
      message: 'District and taluka are needed to match Maharashtra regional crop rules.'
    });
  }
  if (!plots.length) {
    missingPrompts.push({
      key: 'plots',
      message: 'Add at least one cultivated plot (owned, leased, sharecropped, or family-managed).'
    });
  }
  if (waterSources.some((w) => w.quantity_status === 'unknown' || w.availability_status === 'unknown')) {
    missingPrompts.push({
      key: 'water_unknown',
      message: 'Water quantity or current level is marked unknown — update when you observe well/pond status.'
    });
  }
  if (electricityProfiles.some((e) => e.verification_status === 'unconfirmed')) {
    missingPrompts.push({
      key: 'electricity_unconfirmed',
      message: 'Agricultural pump power schedule is unconfirmed; update actual hours when known.'
    });
  }
  if (plots.some((p) => !p.soil_type && p.soil_health_card_status === 'not_uploaded')) {
    missingPrompts.push({
      key: 'soil_optional',
      message: 'Soil details / Soil Health Card are optional and currently unrecorded.'
    });
  }

  const enrichedPlots = plots.map((plot) => {
    const plotBlocks = blocks.filter((b) => b.plot_id === plot.id);
    const plotCrops = cropAssignments.filter((c) => c.plot_id === plot.id);
    return {
      ...plot,
      blocks: plotBlocks,
      blocksTotalAcres: sumNormalizedAcres(plotBlocks, 'normalized_acres'),
      cropAssignments: plotCrops
    };
  });

  return {
    profile: {
      userId: profileRow.id,
      displayName: profileRow.display_name,
      preferredLanguage: profileRow.preferred_language,
      isDemo: Boolean(profileRow.is_demo),
      demoVariant: profileRow.demo_variant,
      additionalLanguages: typeof profileRow.additional_languages_json === 'string'
        ? JSON.parse(profileRow.additional_languages_json || '[]')
        : (profileRow.additional_languages_json || []),
      onboardingStep: Number(profileRow.onboarding_step || 1),
      onboardingCompleted: Boolean(profileRow.onboarding_completed),
      state: profileRow.state || 'Maharashtra',
      district: profileRow.district || null,
      taluka: profileRow.taluka || null,
      village: profileRow.village || null,
      pinCode: profileRow.pin_code || null,
      locationMethod: profileRow.location_method || 'none',
      approxCultivatedAcres: profileRow.approx_cultivated_acres !== null ? Number(profileRow.approx_cultivated_acres) : null,
      primaryObjective: profileRow.primary_objective || null,
      preferredMarket: profileRow.preferred_market || null,
      targetNetIncomePaise: profileRow.target_net_income_paise !== null ? Number(profileRow.target_net_income_paise) : null,
      dataOrigin: profileRow.profile_origin || 'farmer_reported'
    },
    farms,
    plots: enrichedPlots,
    waterSources,
    electricityProfiles,
    cropAssignments,
    totals: {
      plotCount: plots.length,
      totalCultivatedAcres,
      arrangementBreakdown
    },
    missingPrompts,
    auditHistory
  };
}

export async function updateOnboardingProfile(db, userId, payload) {
  const existing = await db.query('SELECT * FROM farmer_profiles WHERE user_id = ? LIMIT 1', [userId]);
  if (!existing.length) {
    throw new AppError(404, 'NOT_FOUND', 'Farmer profile not found.');
  }
  const prev = existing[0];

  const primaryLanguage = payload.primaryLanguage !== undefined
    ? validateEnum(payload.primaryLanguage, ALLOWED_LANGUAGES, 'primaryLanguage')
    : prev.primary_language;
  const onboardingStep = payload.onboardingStep !== undefined
    ? Math.max(1, Math.min(10, Number(payload.onboardingStep) || 1))
    : prev.onboarding_step;
  const onboardingCompleted = payload.onboardingCompleted !== undefined
    ? (payload.onboardingCompleted ? 1 : 0)
    : prev.onboarding_completed;
  const state = payload.state !== undefined ? (optionalString(payload.state, 120) || 'Maharashtra') : prev.state;
  const district = payload.district !== undefined ? optionalString(payload.district, 120) : prev.district;
  const taluka = payload.taluka !== undefined ? optionalString(payload.taluka, 120) : prev.taluka;
  const village = payload.village !== undefined ? optionalString(payload.village, 160) : prev.village;
  const pinCode = payload.pinCode !== undefined ? optionalString(payload.pinCode, 12) : prev.pin_code;
  const locationMethod = payload.locationMethod !== undefined
    ? validateEnum(payload.locationMethod, new Set(['none', 'manual', 'gps', 'demo_synthetic']), 'locationMethod')
    : prev.location_method;
  const latitude = payload.latitude !== undefined ? validateOptionalNumber(payload.latitude, 'latitude', { min: -90, max: 90 }) : null;
  const longitude = payload.longitude !== undefined ? validateOptionalNumber(payload.longitude, 'longitude', { min: -180, max: 180 }) : null;
  const locationConfirmed = payload.locationConfirmed === true ? 1 : 0;
  const preferredMarket = payload.preferredMarket !== undefined ? optionalString(payload.preferredMarket, 160) : prev.preferred_market;
  const approxCultivatedAcres = payload.approxCultivatedAcres !== undefined
    ? validateOptionalNumber(payload.approxCultivatedAcres, 'approxCultivatedAcres', { min: 0.05, max: 10000 })
    : prev.approx_cultivated_acres;
  const primaryObjective = payload.primaryObjective !== undefined
    ? (payload.primaryObjective ? validateEnum(payload.primaryObjective, ALLOWED_OBJECTIVES, 'primaryObjective') : null)
    : prev.primary_objective;
  const targetNetIncomePaise = payload.targetNetIncomePaise !== undefined
    ? (targetValueOrNull(payload.targetNetIncomePaise))
    : prev.target_net_income_paise;

  function targetValueOrNull(v) {
    if (v === null || v === '') return null;
    return Math.round(validateOptionalNumber(v, 'targetNetIncomePaise', { min: 0, max: 10000000000 }));
  }

  await db.withTransaction(async (txDb) => {
    await txDb.query(
      `UPDATE farmer_profiles
       SET primary_language = ?, onboarding_step = ?, onboarding_completed = ?,
           state = ?, district = ?, taluka = ?, village = ?, pin_code = ?, location_method = ?,
           approx_cultivated_acres = ?, primary_objective = ?, preferred_market = ?, target_net_income_paise = ?
       WHERE user_id = ?`,
      [
        primaryLanguage,
        onboardingStep,
        onboardingCompleted,
        state,
        district,
        taluka,
        village,
        pinCode,
        locationMethod,
        approxCultivatedAcres,
        primaryObjective,
        preferredMarket,
        targetNetIncomePaise,
        userId
      ]
    );
    await txDb.query('UPDATE users SET preferred_language = ? WHERE id = ?', [primaryLanguage, userId]);

    // Ensure at least one farm record exists once district/taluka or cultivated acres are saved
    const farms = await txDb.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
    if (!farms.length && (district || taluka || village || pinCode || approxCultivatedAcres || latitude !== null)) {
      const farmName = village ? `${village} Farm` : 'My Cultivated Farm';
      await txDb.query(
        `INSERT INTO farms
          (user_id, name, state, district, taluka, village, pin_code, latitude, longitude, location_origin, location_confirmed, total_reported_area, area_unit, normalized_acres, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'acre', ?, 'farmer_reported')`,
        [
          userId,
          farmName,
          state || 'Maharashtra',
          district,
          taluka,
          village,
          pinCode,
          latitude,
          longitude,
          locationMethod === 'gps' ? 'gps' : locationMethod === 'none' ? 'none' : 'manual',
          locationConfirmed,
          approxCultivatedAcres,
          approxCultivatedAcres
        ]
      );
    } else if (farms.length && (district || taluka || village || pinCode || approxCultivatedAcres || locationConfirmed || latitude !== null || payload.replaceLocation)) {
      if (payload.replaceLocation) {
        await txDb.query(
          `UPDATE farms
           SET state = ?,
               district = ?,
               taluka = ?,
               village = ?,
               pin_code = ?,
               latitude = ?,
               longitude = ?,
               location_origin = ?,
               location_confirmed = ?
           WHERE id = ? AND user_id = ?`,
          [
            state || 'Maharashtra',
            district,
            taluka,
            village,
            pinCode,
            latitude,
            longitude,
            latitude !== null ? 'gps' : 'manual',
            locationConfirmed,
            farms[0].id,
            userId
          ]
        );
      } else {
        await txDb.query(
          `UPDATE farms
           SET state = COALESCE(?, state),
               district = COALESCE(?, district),
               taluka = COALESCE(?, taluka),
               village = COALESCE(?, village),
               pin_code = COALESCE(?, pin_code),
               latitude = COALESCE(?, latitude),
               longitude = COALESCE(?, longitude),
               location_confirmed = CASE WHEN ? = 1 THEN 1 ELSE location_confirmed END,
               total_reported_area = COALESCE(?, total_reported_area),
               normalized_acres = COALESCE(?, normalized_acres)
           WHERE id = ? AND user_id = ?`,
          [state, district, taluka, village, pinCode, latitude, longitude, locationConfirmed, approxCultivatedAcres, approxCultivatedAcres, farms[0].id, userId]
        );
      }
    }

    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'farmer_profile',
      entityId: userId,
      action: 'update_onboarding',
      summary: `Updated onboarding profile (step ${onboardingStep}, completed=${Boolean(onboardingCompleted)})`,
      dataOrigin: 'farmer_reported'
    });
  });

  return getFullFarmProfile(db, userId);
}

async function ensureUserFarmId(txDb, userId, requestedFarmId = null) {
  if (requestedFarmId) {
    const owned = await txDb.query('SELECT id FROM farms WHERE id = ? AND user_id = ? LIMIT 1', [requestedFarmId, userId]);
    if (!owned.length) {
      throw new AppError(403, 'FORBIDDEN', 'Farm does not belong to the signed-in farmer.');
    }
    return owned[0].id;
  }
  const existing = await txDb.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  if (existing.length) return existing[0].id;

  const profileRows = await txDb.query('SELECT state, district, taluka, village FROM farmer_profiles WHERE user_id = ? LIMIT 1', [userId]);
  const prof = profileRows[0] || {};
  const res = await txDb.query(
    `INSERT INTO farms (user_id, name, state, district, taluka, village, location_origin, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, 'manual', 'farmer_reported')`,
    [userId, 'My Farm', prof.state || 'Maharashtra', prof.district || null, prof.taluka || null, prof.village || null]
  );
  return res.insertId;
}

export async function createOrUpdateFarm(db, userId, payload) {
  const name = requireNonEmptyString(payload.name, 'farm name', 160);
  const state = optionalString(payload.state, 120) || 'Maharashtra';
  const district = optionalString(payload.district, 120);
  const taluka = optionalString(payload.taluka, 120);
  const village = optionalString(payload.village, 160);
  const latitude = validateOptionalNumber(payload.latitude, 'latitude', { min: -90, max: 90 });
  const longitude = validateOptionalNumber(payload.longitude, 'longitude', { min: -180, max: 180 });
  const areaUnit = payload.areaUnit || 'acre';
  const normalizedAcres = payload.totalReportedArea ? normalizeAreaToAcres(payload.totalReportedArea, areaUnit) : null;
  const notes = optionalString(payload.notes, 1000);

  if (payload.id) {
    const owned = await db.query('SELECT id FROM farms WHERE id = ? AND user_id = ? LIMIT 1', [payload.id, userId]);
    if (!owned.length) throw new AppError(404, 'NOT_FOUND', 'Farm not found.');
    await db.query(
      `UPDATE farms SET name = ?, state = ?, district = ?, taluka = ?, village = ?,
        latitude = ?, longitude = ?, total_reported_area = ?, area_unit = ?, normalized_acres = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [name, state, district, taluka, village, latitude, longitude, payload.totalReportedArea || null, areaUnit, normalizedAcres, notes, payload.id, userId]
    );
  } else {
    await db.query(
      `INSERT INTO farms (user_id, name, state, district, taluka, village, latitude, longitude, location_origin, total_reported_area, area_unit, normalized_acres, notes, data_origin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
      [userId, name, state, district, taluka, village, latitude, longitude, latitude !== null ? 'gps' : 'manual', payload.totalReportedArea || null, areaUnit, normalizedAcres, notes]
    );
  }

  return getFullFarmProfile(db, userId);
}

export async function createPlot(db, userId, payload) {
  const plotName = requireNonEmptyString(payload.plotName, 'plotName', 160);
  const areaUnit = payload.areaUnit || 'acre';
  const normalizedAcres = normalizeAreaToAcres(payload.areaValue, areaUnit);
  const arrangement = validateEnum(payload.cultivationArrangement || 'owned', ALLOWED_ARRANGEMENTS, 'cultivationArrangement');
  const status = validateEnum(payload.status || 'active', ALLOWED_PLOT_STATUS, 'status');
  const villageLocation = optionalString(payload.villageLocation, 160);
  const plotDistrict = optionalString(payload.district, 120);
  const plotTaluka = optionalString(payload.taluka, 120);
  const plotPinCode = optionalString(payload.pinCode, 12);
  const plotLatitude = validateOptionalNumber(payload.latitude, 'latitude', { min: -90, max: 90 });
  const plotLongitude = validateOptionalNumber(payload.longitude, 'longitude', { min: -180, max: 180 });
  const plotLocationConfirmed = payload.locationConfirmed === true ? 1 : 0;
  const soilType = optionalString(payload.soilType, 120);
  const soilPh = validateOptionalNumber(payload.soilPh, 'soilPh', { min: 3, max: 10 });
  const soilHealthCardStatus = validateEnum(
    payload.soilHealthCardStatus || 'not_uploaded',
    new Set(['not_uploaded', 'pending', 'attached', 'unknown']),
    'soilHealthCardStatus'
  );
  const soilNotes = optionalString(payload.soilNotes, 500);
  const notes = optionalString(payload.notes, 500);

  await db.withTransaction(async (txDb) => {
    const farmId = await ensureUserFarmId(txDb, userId, payload.farmId || null);
    const res = await txDb.query(
      `INSERT INTO plots
        (farm_id, user_id, plot_name, village_location, district, taluka, pin_code, latitude, longitude, location_confirmed, area_value, area_unit, normalized_acres,
         cultivation_arrangement, status, soil_type, soil_ph, soil_health_card_status, soil_notes, notes, data_origin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
      [
        farmId,
        userId,
        plotName,
        villageLocation,
        plotDistrict,
        plotTaluka,
        plotPinCode,
        plotLatitude,
        plotLongitude,
        plotLocationConfirmed,
        Number(payload.areaValue),
        areaUnit,
        normalizedAcres,
        arrangement,
        status,
        soilType,
        soilPh,
        soilHealthCardStatus,
        soilNotes,
        notes
      ]
    );

    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'plot',
      entityId: res.insertId,
      action: 'create_plot',
      summary: `Added plot "${plotName}" (${payload.areaValue} ${areaUnit}, ${arrangement})`,
      dataOrigin: 'farmer_reported'
    });
  });

  return getFullFarmProfile(db, userId);
}

export async function updatePlot(db, userId, plotId, payload) {
  const existing = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [plotId, userId]);
  if (!existing.length) throw new AppError(404, 'NOT_FOUND', 'Plot not found.');
  const prev = existing[0];

  const plotName = payload.plotName !== undefined ? requireNonEmptyString(payload.plotName, 'plotName', 160) : prev.plot_name;
  const areaUnit = payload.areaUnit || prev.area_unit;
  const areaValue = payload.areaValue !== undefined ? Number(payload.areaValue) : Number(prev.area_value);
  const normalizedAcres = normalizeAreaToAcres(areaValue, areaUnit);
  const arrangement = payload.cultivationArrangement !== undefined
    ? validateEnum(payload.cultivationArrangement, ALLOWED_ARRANGEMENTS, 'cultivationArrangement')
    : prev.cultivation_arrangement;
  const status = payload.status !== undefined
    ? validateEnum(payload.status, ALLOWED_PLOT_STATUS, 'status')
    : prev.status;

  await db.withTransaction(async (txDb) => {
    await txDb.query(
      `UPDATE plots
       SET plot_name = ?, village_location = ?, area_value = ?, area_unit = ?, normalized_acres = ?,
           cultivation_arrangement = ?, status = ?, soil_type = ?, soil_ph = ?, soil_health_card_status = ?,
           soil_notes = ?, notes = ?
       WHERE id = ? AND user_id = ?`,
      [
        plotName,
        payload.villageLocation !== undefined ? optionalString(payload.villageLocation, 160) : prev.village_location,
        areaValue,
        areaUnit,
        normalizedAcres,
        arrangement,
        status,
        payload.soilType !== undefined ? optionalString(payload.soilType, 120) : prev.soil_type,
        payload.soilPh !== undefined ? validateOptionalNumber(payload.soilPh, 'soilPh', { min: 3, max: 10 }) : prev.soil_ph,
        payload.soilHealthCardStatus !== undefined ? payload.soilHealthCardStatus : prev.soil_health_card_status,
        payload.soilNotes !== undefined ? optionalString(payload.soilNotes, 500) : prev.soil_notes,
        payload.notes !== undefined ? optionalString(payload.notes, 500) : prev.notes,
        plotId,
        userId
      ]
    );
    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'plot',
      entityId: plotId,
      action: 'update_plot',
      summary: `Updated plot "${plotName}" (${areaValue} ${areaUnit}, ${arrangement})`,
      before: { area_value: prev.area_value, area_unit: prev.area_unit, cultivation_arrangement: prev.cultivation_arrangement },
      after: { area_value: areaValue, area_unit: areaUnit, cultivation_arrangement: arrangement },
      dataOrigin: 'farmer_reported'
    });
  });

  return getFullFarmProfile(db, userId);
}

export async function archivePlot(db, userId, plotId, { confirm }) {
  if (confirm !== true) {
    throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Please confirm before removing a plot.');
  }
  const existing = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [plotId, userId]);
  if (!existing.length) throw new AppError(404, 'NOT_FOUND', 'Plot not found.');

  await db.withTransaction(async (txDb) => {
    await txDb.query('UPDATE plots SET is_archived = 1 WHERE id = ? AND user_id = ?', [plotId, userId]);
    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'plot',
      entityId: plotId,
      action: 'archive_plot',
      summary: `Archived plot "${existing[0].plot_name}" (preserved audit history)`,
      dataOrigin: 'farmer_reported'
    });
  });

  return getFullFarmProfile(db, userId);
}

export async function createPlotBlock(db, userId, plotId, payload) {
  const plotRows = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [plotId, userId]);
  if (!plotRows.length) throw new AppError(404, 'NOT_FOUND', 'Plot not found.');
  const plot = plotRows[0];

  const blockName = requireNonEmptyString(payload.blockName, 'blockName', 120);
  const areaUnit = payload.areaUnit || 'acre';
  const normalizedAcres = normalizeAreaToAcres(payload.areaValue, areaUnit);

  const existingBlocks = await db.query('SELECT normalized_acres FROM plot_blocks WHERE plot_id = ? AND user_id = ?', [plotId, userId]);
  const existingTotal = sumNormalizedAcres(existingBlocks, 'normalized_acres');

  const check = validateAllocationWithinPlot({
    plotAcres: Number(plot.normalized_acres),
    existingAllocatedAcres: existingTotal,
    newAllocatedAcres: normalizedAcres,
    allowOverAllocationConfirm: payload.allowOverAllocationConfirm === true
  });

  if (!check.ok) {
    throw new AppError(
      409,
      'BLOCK_EXCEEDS_PLOT',
      `Total block area (${check.nextTotal} acres) exceeds plot area (${check.plotAcres} acres). Confirm explicitly if intentional.`,
      check
    );
  }

  await db.query(
    `INSERT INTO plot_blocks (plot_id, user_id, block_name, area_value, area_unit, normalized_acres, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
    [plotId, userId, blockName, Number(payload.areaValue), areaUnit, normalizedAcres, optionalString(payload.notes, 400)]
  );

  return getFullFarmProfile(db, userId);
}

export async function upsertWaterSource(db, userId, payload) {
  const sourceType = validateEnum(payload.sourceType, ALLOWED_WATER_TYPES, 'sourceType');
  const label = requireNonEmptyString(payload.label, 'label', 160);
  const availability = validateEnum(payload.availabilityStatus || 'unknown', ALLOWED_WATER_AVAILABILITY, 'availabilityStatus');
  const quantityStatus = validateEnum(payload.quantityStatus || 'unknown', new Set(['unknown', 'measured', 'estimated']), 'quantityStatus');
  const volumeLiters = payload.estimatedVolumeLiters !== undefined && payload.estimatedVolumeLiters !== ''
    ? Math.round(validateOptionalNumber(payload.estimatedVolumeLiters, 'estimatedVolumeLiters', { min: 0, max: 1000000000 }))
    : null;
  const depthFeet = payload.depthFeet !== undefined && payload.depthFeet !== ''
    ? Math.round(validateOptionalNumber(payload.depthFeet, 'depthFeet', { min: 1, max: 2000 }))
    : null;

  await db.withTransaction(async (txDb) => {
    const farmId = await ensureUserFarmId(txDb, userId, payload.farmId || null);
    if (payload.plotId) {
      const plotCheck = await txDb.query('SELECT id FROM plots WHERE id = ? AND user_id = ?', [payload.plotId, userId]);
      if (!plotCheck.length) throw new AppError(403, 'FORBIDDEN', 'Plot does not belong to this farmer.');
    }

    if (payload.id) {
      const owned = await txDb.query('SELECT id FROM water_sources WHERE id = ? AND user_id = ?', [payload.id, userId]);
      if (!owned.length) throw new AppError(404, 'NOT_FOUND', 'Water source not found.');
      await txDb.query(
        `UPDATE water_sources SET plot_id = ?, source_type = ?, label = ?, availability_status = ?,
          quantity_status = ?, estimated_volume_liters = ?, depth_feet = ?, notes = ?, last_observed_at = CURRENT_TIMESTAMP
         WHERE id = ? AND user_id = ?`,
        [payload.plotId || null, sourceType, label, availability, quantityStatus, volumeLiters, depthFeet, optionalString(payload.notes, 500), payload.id, userId]
      );
    } else {
      await txDb.query(
        `INSERT INTO water_sources
          (farm_id, plot_id, user_id, source_type, label, availability_status, quantity_status, estimated_volume_liters, depth_feet, notes, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
        [farmId, payload.plotId || null, userId, sourceType, label, availability, quantityStatus, volumeLiters, depthFeet, optionalString(payload.notes, 500)]
      );
    }
  });

  return getFullFarmProfile(db, userId);
}

export async function upsertElectricityProfile(db, userId, payload) {
  const pattern = validateEnum(payload.supplyPattern || 'unknown', ALLOWED_POWER_PATTERNS, 'supplyPattern');
  const hours = validateOptionalNumber(payload.usualHoursPerDay, 'usualHoursPerDay', { min: 0, max: 24 });
  const verificationStatus = validateEnum(
    payload.verificationStatus || 'farmer_reported',
    new Set(['unconfirmed', 'farmer_reported', 'feeder_verified']),
    'verificationStatus'
  );

  await db.withTransaction(async (txDb) => {
    const farmId = await ensureUserFarmId(txDb, userId, payload.farmId || null);
    if (payload.id) {
      const owned = await txDb.query('SELECT id FROM electricity_profiles WHERE id = ? AND user_id = ?', [payload.id, userId]);
      if (!owned.length) throw new AppError(404, 'NOT_FOUND', 'Electricity profile not found.');
      await txDb.query(
        `UPDATE electricity_profiles
         SET supply_pattern = ?, usual_hours_per_day = ?, schedule_notes = ?, verification_status = ?
         WHERE id = ? AND user_id = ?`,
        [pattern, hours, optionalString(payload.scheduleNotes, 500), verificationStatus, payload.id, userId]
      );
    } else {
      await txDb.query(
        `INSERT INTO electricity_profiles (farm_id, plot_id, user_id, supply_pattern, usual_hours_per_day, schedule_notes, verification_status, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
        [farmId, payload.plotId || null, userId, pattern, hours, optionalString(payload.scheduleNotes, 500), verificationStatus]
      );
    }
  });

  return getFullFarmProfile(db, userId);
}

export async function createCropAssignment(db, userId, payload) {
  const plotRows = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [payload.plotId, userId]);
  if (!plotRows.length) throw new AppError(404, 'NOT_FOUND', 'Plot not found.');
  const plot = plotRows[0];

  const season = validateEnum(payload.season, ALLOWED_SEASONS, 'season');
  const cropYear = requireNonEmptyString(payload.cropYear || '2026-27', 'cropYear', 16);
  const cropName = requireNonEmptyString(payload.cropName, 'cropName', 120);
  const croppingPattern = validateEnum(payload.croppingPattern || 'sole', ALLOWED_PATTERNS, 'croppingPattern');
  const unit = payload.allocatedAreaUnit || 'acre';
  const allocatedAcres = normalizeAreaToAcres(payload.allocatedAreaValue, unit);

  // For sole cropping in the same season/year, check area against plot unless confirmed (intercrop/sequential can share land)
  if (croppingPattern === 'sole') {
    const sameSeasonRows = await db.query(
      `SELECT allocated_acres FROM crop_assignments
       WHERE plot_id = ? AND user_id = ? AND season = ? AND crop_year = ? AND cropping_pattern = 'sole'`,
      [plot.id, userId, season, cropYear]
    );
    const existingSole = sumNormalizedAcres(sameSeasonRows, 'allocated_acres');
    const check = validateAllocationWithinPlot({
      plotAcres: Number(plot.normalized_acres),
      existingAllocatedAcres: existingSole,
      newAllocatedAcres: allocatedAcres,
      allowOverAllocationConfirm: payload.allowOverAllocationConfirm === true
    });
    if (!check.ok) {
      throw new AppError(
        409,
        'CROP_EXCEEDS_PLOT',
        `Sole-crop allocations for ${season} (${check.nextTotal} acres) exceed plot area (${check.plotAcres} acres). Choose intercrop/sequential or confirm.`,
        check
      );
    }
  }

  await db.query(
    `INSERT INTO crop_assignments
      (farm_id, plot_id, block_id, user_id, season, crop_year, crop_name, variety, cropping_pattern,
       allocated_area_value, allocated_area_unit, allocated_acres, status, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
    [
      plot.farm_id,
      plot.id,
      payload.blockId || null,
      userId,
      season,
      cropYear,
      cropName,
      optionalString(payload.variety, 120),
      croppingPattern,
      Number(payload.allocatedAreaValue),
      unit,
      allocatedAcres,
      validateEnum(payload.status || 'planned', new Set(['planned', 'active', 'harvested', 'historical']), 'status'),
      optionalString(payload.notes, 400)
    ]
  );

  return getFullFarmProfile(db, userId);
}

export async function deleteCropAssignment(db, userId, assignmentId) {
  const res = await db.query('DELETE FROM crop_assignments WHERE id = ? AND user_id = ?', [assignmentId, userId]);
  if (res.affectedRows === 0) throw new AppError(404, 'NOT_FOUND', 'Crop assignment not found.');
  return getFullFarmProfile(db, userId);
}
