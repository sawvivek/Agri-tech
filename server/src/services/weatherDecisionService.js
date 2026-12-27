import { AppError } from '../utils/errors.js';
import { optionalString, validateEnum, validateOptionalNumber } from '../utils/validation.js';
import { createWeatherProvider, DEMO_WEATHER_FIXTURES } from './weatherProvider.js';
import { createNotificationIfUnique } from './notificationService.js';
import { recordAuditEvent } from './auditService.js';

export function formatIstDateTime(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date);
}

/**
 * Pure deterministic weather/resource-to-decision mapper.
 * Maps incoming conditions ONLY to affected plots/crops/operations.
 */
export function evaluateWeatherOrResourceImpact({
  eventKind,
  rainfallMm = null,
  warningLevel = 'none',
  waterAvailability = null,
  powerStatus = null,
  isSimulatedFixture = false,
  sourceLabel,
  allocations = [],
  plots = []
}) {
  const impacts = [];
  const plotById = Object.fromEntries(plots.map((p) => [p.id, p]));

  const hasVerifiedSowingWindow = allocations.some((a) => Boolean(a.sowing_window));

  // Case 1: Heavy rainfall or orange/red warning -> affects standing plots / spraying / drainage
  if ((rainfallMm !== null && Number(rainfallMm) >= 65) || warningLevel === 'orange' || warningLevel === 'red') {
    for (const alloc of allocations) {
      const plot = plotById[alloc.plot_id];
      const cropName = alloc.crop_name_en || alloc.custom_crop_name || 'Planned crop';
      impacts.push({
        planVersionId: alloc.plan_version_id,
        plotId: alloc.plot_id,
        affectedCropName: cropName,
        severity: 'urgent',
        whatChanged: `${isSimulatedFixture ? '[SIMULATED FIXTURE] ' : ''}Heavy rain / weather warning (${rainfallMm ?? 'N/A'} mm, level: ${warningLevel}).`,
        whyItMatters: `High rainfall on ${plot?.plot_name || 'plot'} (${cropName}) can wash out spraying/fertiliser and cause waterlogging if furrows are blocked.`,
        recommendedActions: [
          'Pause pesticide or foliar spraying until rain stops',
          'Check field drainage outlets on low-lying plots',
          'Avoid field machinery movement on wet black soil'
        ],
        decisionDeadlineText: hasVerifiedSowingWindow
          ? 'Act before peak rainfall runoff; check local advisory'
          : 'decision window not validated',
        deadlineValidated: hasVerifiedSowingWindow ? 1 : 0,
        reliabilityLabel: sourceLabel
      });
    }
  } else if (rainfallMm !== null && Number(rainfallMm) >= 25 && Number(rainfallMm) < 65) {
    // Case 2: Favourable moisture improvement -> good news notification!
    const first = allocations[0];
    if (first) {
      const cropName = first.crop_name_en || first.custom_crop_name || 'Kharif crop';
      impacts.push({
        planVersionId: first.plan_version_id,
        plotId: first.plot_id,
        affectedCropName: cropName,
        severity: 'favourable',
        whatChanged: `${isSimulatedFixture ? '[SIMULATED FIXTURE] ' : ''}Beneficial rainfall recorded (${rainfallMm} mm).`,
        whyItMatters: `Improves topsoil moisture for ${cropName} and reduces immediate need for supplemental irrigation.`,
        recommendedActions: [
          'Verify field moisture before scheduling next sowing/interculture step',
          'Keep planned irrigation paused if soil is adequately moist'
        ],
        decisionDeadlineText: first.sowing_window
          ? `Aligned with ${first.sowing_window}`
          : 'decision window not validated',
        deadlineValidated: first.sowing_window ? 1 : 0,
        reliabilityLabel: sourceLabel
      });
    }
  } else if (rainfallMm !== null && Number(rainfallMm) < 15 && eventKind !== 'farmer_rainfall') {
    // Case 3: Dry / insufficient onset rain on soybean/tur plots
    for (const alloc of allocations) {
      const cropName = alloc.crop_name_en || alloc.custom_crop_name || '';
      if (/soybean|tur/i.test(cropName)) {
        impacts.push({
          planVersionId: alloc.plan_version_id,
          plotId: alloc.plot_id,
          affectedCropName: cropName,
          severity: 'attention',
          whatChanged: `${isSimulatedFixture ? '[SIMULATED FIXTURE] ' : ''}Low rain (${rainfallMm} mm) — below ICAR-CRIDA/VNMKV 75-100 mm sowing threshold.`,
          whyItMatters: `Sowing ${cropName} before cumulative 75-100 mm rain risks poor germination.`,
          recommendedActions: [
            'Wait for adequate cumulative sowing rain before planting',
            'Compare ICAR-CRIDA 4:2 Soybean+Tur contingency draft in Plan My Season / Scenario Lab'
          ],
          decisionDeadlineText: alloc.sowing_window || 'decision window not validated',
          deadlineValidated: alloc.sowing_window ? 1 : 0,
          reliabilityLabel: sourceLabel
        });
      }
    }
  }

  // Case 4: Water shortage or power outage/shift reported by farmer
  if (waterAvailability === 'limited' || waterAvailability === 'dry' || powerStatus === 'outage' || powerStatus === 'shifted') {
    for (const alloc of allocations) {
      const plot = plotById[alloc.plot_id];
      const cropName = alloc.crop_name_en || alloc.custom_crop_name || 'Planned crop';
      impacts.push({
        planVersionId: alloc.plan_version_id,
        plotId: alloc.plot_id,
        affectedCropName: cropName,
        severity: waterAvailability === 'dry' || powerStatus === 'outage' ? 'urgent' : 'attention',
        whatChanged: powerStatus
          ? `Agricultural electricity status changed to: ${powerStatus}`
          : `Farmer reported water availability: ${waterAvailability}`,
        whyItMatters: `Affects scheduled irrigation capacity on ${plot?.plot_name || 'plot'} (${cropName}).`,
        recommendedActions: [
          'Prioritize protective irrigation only for critical crop stages',
          'Review Scenario Lab water/power interruption impact before approving plan changes'
        ],
        decisionDeadlineText: 'decision window not validated',
        deadlineValidated: 0,
        reliabilityLabel: sourceLabel
      });
    }
  }

  return impacts;
}

export async function getWeatherAndResourceContext(db, userId, env, override = {}) {
  const provider = createWeatherProvider(env);
  const farms = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  const profRows = await db.query(
    'SELECT state, district, taluka, village, pin_code FROM farmer_profiles WHERE user_id = ? LIMIT 1',
    [userId]
  );
  const plots = await db.query(
    'SELECT id, plot_name, district, taluka, village_location AS village, pin_code, latitude, longitude FROM plots WHERE user_id = ? AND is_archived = 0 ORDER BY id ASC',
    [userId]
  );
  const farm = farms[0] || null;
  const prof = profRows[0] || null;

  const selectedPlotId = override?.plotId ? Number(override.plotId) : null;
  const selectedPlot = selectedPlotId ? plots.find((p) => Number(p.id) === selectedPlotId) : null;

  const hasCustomOverride = Boolean(
    override?.state ||
    override?.district ||
    override?.taluka ||
    override?.village ||
    override?.pinCode ||
    (override?.latitude !== undefined && override?.latitude !== null && override?.latitude !== '')
  );

  const state = optionalString(override?.state, 120) || farm?.state || prof?.state || 'Maharashtra';
  const district =
    optionalString(override?.district, 120) ||
    (hasCustomOverride ? null : (selectedPlot?.district || farm?.district || prof?.district || 'Latur'));
  const taluka = hasCustomOverride
    ? optionalString(override?.taluka, 120)
    : (selectedPlot?.taluka || farm?.taluka || prof?.taluka || null);
  const village = hasCustomOverride
    ? optionalString(override?.village, 160)
    : (selectedPlot?.village || farm?.village || prof?.village || null);
  const pinCode = hasCustomOverride
    ? optionalString(override?.pinCode, 12)
    : (selectedPlot?.pin_code || farm?.pin_code || prof?.pin_code || null);
  const latitude = hasCustomOverride
    ? validateOptionalNumber(override?.latitude, 'latitude', { min: -90, max: 90 })
    : (selectedPlot?.latitude ?? farm?.latitude ?? null);
  const longitude = hasCustomOverride
    ? validateOptionalNumber(override?.longitude, 'longitude', { min: -180, max: 180 })
    : (selectedPlot?.longitude ?? farm?.longitude ?? null);

  const liveStatus = await provider.fetchLiveDistrictWeather({
    state,
    district,
    taluka,
    village,
    pinCode,
    latitude,
    longitude
  });
  const weatherHistory = await db.query(
    `SELECT * FROM weather_records
     WHERE (user_id = ? OR user_id IS NULL) AND district = ?
     ORDER BY retrieved_at DESC, id DESC LIMIT 20`,
    [userId, district]
  );

  const waterSources = await db.query('SELECT * FROM water_sources WHERE user_id = ? ORDER BY id ASC', [userId]);
  const electricityProfiles = await db.query('SELECT * FROM electricity_profiles WHERE user_id = ? ORDER BY id ASC', [userId]);
  const events = await db.query(
    'SELECT * FROM water_power_events WHERE user_id = ? ORDER BY event_timestamp DESC, id DESC LIMIT 25',
    [userId]
  );
  const impacts = await db.query(
    `SELECT pwi.*, p.plot_name
     FROM plan_weather_impacts pwi
     LEFT JOIN plots p ON p.id = pwi.plot_id
     WHERE pwi.user_id = ?
     ORDER BY pwi.created_at DESC, pwi.id DESC LIMIT 20`,
    [userId]
  );

  // Build compact seasonal calendar from approved/active plans + crop assignments
  const activeAllocations = await db.query(
    `SELECT ppa.*, fp.season, fp.plan_title, fp.status AS plan_status, p.plot_name, cc.name_en AS crop_name_en
     FROM plan_plot_allocations ppa
     INNER JOIN farm_plans fp ON fp.current_version_id = ppa.plan_version_id
     INNER JOIN plots p ON p.id = ppa.plot_id
     LEFT JOIN crop_catalog cc ON cc.id = ppa.crop_id
     WHERE fp.user_id = ?
     ORDER BY ppa.id ASC`,
    [userId]
  );

  return {
    actualClock: {
      utc: new Date().toISOString(),
      istFormatted: formatIstDateTime(new Date()),
      timeZone: 'Asia/Kolkata'
    },
    district,
    locationContext: {
      state,
      district,
      taluka,
      village,
      pinCode,
      latitude,
      longitude,
      plotId: selectedPlot ? selectedPlot.id : null,
      plotName: selectedPlot ? selectedPlot.plot_name : null,
      isCustomQuery: hasCustomOverride || Boolean(selectedPlot),
      savedFarmLocation: {
        state: farm?.state || prof?.state || 'Maharashtra',
        district: farm?.district || prof?.district || null,
        taluka: farm?.taluka || prof?.taluka || null,
        village: farm?.village || prof?.village || null,
        pinCode: farm?.pin_code || prof?.pin_code || null,
        latitude: farm?.latitude ?? null,
        longitude: farm?.longitude ?? null
      }
    },
    plots,
    liveStatus,
    availableDemoFixtures: DEMO_WEATHER_FIXTURES.Latur,
    weatherHistory,
    waterSources,
    electricityProfiles,
    events,
    impacts,
    seasonalCalendar: activeAllocations
  };
}

export async function recordFarmerRainfallOrWeatherFixture(db, userId, env, payload) {
  const mode = payload.mode === 'demo_fixture' ? 'demo_fixture' : 'farmer_rainfall';
  const farms = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  const farm = farms[0] || null;
  const district = farm?.district || 'Latur';

  let recordData;
  if (mode === 'demo_fixture') {
    const provider = createWeatherProvider(env);
    const fixture = provider.getDemoFixture(district, payload.fixtureCode);
    recordData = {
      recordKind: 'simulated_fixture',
      providerName: fixture.providerName,
      providerVersion: fixture.providerVersion,
      sourceLabel: fixture.sourceLabel,
      locationCoverage: fixture.locationCoverage,
      isLive: 0,
      rainfallMm: fixture.rainfallMm,
      tempMinC: fixture.tempMinC,
      tempMaxC: fixture.tempMaxC,
      humidityPct: fixture.humidityPct,
      windKmph: fixture.windKmph,
      warningLevel: fixture.warningLevel,
      summaryText: fixture.summaryText
    };
  } else {
    const rainfallMm = validateOptionalNumber(payload.rainfallMm, 'rainfallMm', { min: 0, max: 1000 });
    if (rainfallMm === null) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Rainfall amount (mm) is required.');
    }
    recordData = {
      recordKind: 'farmer_rainfall',
      providerName: 'Farmer Rain Gauge / Field Observation',
      providerVersion: 'farmer-input',
      sourceLabel: 'Farmer-reported rainfall observation',
      locationCoverage: `Farmer field (${farm?.village || district})`,
      isLive: 0,
      rainfallMm,
      tempMinC: null,
      tempMaxC: null,
      humidityPct: null,
      windKmph: null,
      warningLevel: rainfallMm >= 65 ? 'orange' : 'none',
      summaryText: optionalString(payload.notes, 400) || `Farmer reported ${rainfallMm} mm rainfall.`
    };
  }

  const nowSql = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const insertRes = await db.query(
    `INSERT INTO weather_records
      (user_id, district, taluka, location_coverage, record_kind, provider_name, provider_version, source_label, is_live,
       observed_or_issued_at, retrieved_at, temp_min_c, temp_max_c, rainfall_mm, humidity_pct, wind_kmph, warning_level, summary_text)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      district,
      farm?.taluka || null,
      recordData.locationCoverage || `District-level (${district})`,
      recordData.recordKind,
      recordData.providerName,
      recordData.providerVersion,
      recordData.sourceLabel,
      recordData.isLive,
      nowSql,
      nowSql,
      recordData.tempMinC,
      recordData.tempMaxC,
      recordData.rainfallMm,
      recordData.humidityPct,
      recordData.windKmph,
      recordData.warningLevel,
      recordData.summaryText
    ]
  );

  // Map to affected plots/plans
  const plots = await db.query('SELECT * FROM plots WHERE user_id = ? AND is_archived = 0', [userId]);
  const allocations = await db.query(
    `SELECT ppa.*, cc.name_en AS crop_name_en
     FROM plan_plot_allocations ppa
     INNER JOIN farm_plans fp ON fp.current_version_id = ppa.plan_version_id
     LEFT JOIN crop_catalog cc ON cc.id = ppa.crop_id
     WHERE fp.user_id = ? AND fp.status = 'approved'`,
    [userId]
  );

  const impacts = evaluateWeatherOrResourceImpact({
    eventKind: recordData.recordKind,
    rainfallMm: recordData.rainfallMm,
    warningLevel: recordData.warningLevel,
    isSimulatedFixture: mode === 'demo_fixture',
    sourceLabel: recordData.sourceLabel,
    allocations,
    plots
  });

  for (const imp of impacts) {
    await db.query(
      `INSERT INTO plan_weather_impacts
        (user_id, plan_version_id, plot_id, weather_record_id, severity, what_changed, affected_crop_name,
         why_it_matters, recommended_actions_json, decision_deadline_text, deadline_validated, reliability_label)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        imp.planVersionId,
        imp.plotId,
        insertRes.insertId,
        imp.severity,
        imp.whatChanged,
        imp.affectedCropName,
        imp.whyItMatters,
        JSON.stringify(imp.recommendedActions),
        imp.decisionDeadlineText,
        imp.deadlineValidated,
        imp.reliabilityLabel
      ]
    );

    await createNotificationIfUnique(db, {
      userId,
      category: imp.severity,
      titleText: `${imp.affectedCropName}: ${imp.whatChanged}`.slice(0, 250),
      bodyText: imp.whyItMatters,
      whyItMatters: imp.whyItMatters,
      whatToDo: imp.recommendedActions[0] || null,
      decisionDeadlineText: imp.decisionDeadlineText,
      reliabilityLabel: imp.reliabilityLabel,
      affectedPlotId: imp.plotId,
      affectedCropName: imp.affectedCropName,
      relatedEntityType: 'weather_record',
      relatedEntityId: insertRes.insertId,
      dedupeKey: `weather-${recordData.recordKind}-${imp.plotId}-${imp.severity}-${new Date().toISOString().slice(0, 10)}`,
      dataOrigin: mode === 'demo_fixture' ? 'demo_synthetic' : 'farmer_reported',
      sourceName: recordData.sourceLabel
    });
  }

  return getWeatherAndResourceContext(db, userId, env);
}

export async function recordWaterOrPowerEvent(db, userId, env, payload) {
  const eventKind = validateEnum(
    payload.eventKind,
    new Set(['water_observation', 'rainfall_report', 'irrigation_event', 'power_schedule_change', 'power_outage', 'pump_run']),
    'eventKind'
  );
  const farms = await db.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  if (!farms.length) throw new AppError(400, 'NO_FARM', 'Create a farm before logging water or electricity events.');
  const farmId = farms[0].id;

  if (payload.plotId) {
    const owned = await db.query('SELECT id FROM plots WHERE id = ? AND user_id = ?', [payload.plotId, userId]);
    if (!owned.length) throw new AppError(403, 'FORBIDDEN', 'Plot does not belong to your account.');
  }

  const qtyVal = validateOptionalNumber(payload.quantityValue, 'quantityValue', { min: 0, max: 10000000 });
  const durationMinutes = payload.durationMinutes !== undefined && payload.durationMinutes !== ''
    ? Math.round(validateOptionalNumber(payload.durationMinutes, 'durationMinutes', { min: 1, max: 1440 }))
    : null;
  const quantityOrigin = validateEnum(
    payload.quantityOrigin || (qtyVal !== null ? 'farmer_reported' : 'unknown'),
    new Set(['measured', 'estimated', 'farmer_reported', 'unknown', 'demo_synthetic']),
    'quantityOrigin'
  );
  const availabilityRating = payload.availabilityRating
    ? validateEnum(payload.availabilityRating, new Set(['unknown', 'adequate', 'limited', 'dry']), 'availabilityRating')
    : null;
  const powerStatus = payload.powerStatus
    ? validateEnum(payload.powerStatus, new Set(['available', 'outage', 'shifted', 'intermittent', 'unknown']), 'powerStatus')
    : null;

  const eventTs = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const res = await db.query(
    `INSERT INTO water_power_events
      (user_id, farm_id, plot_id, water_source_id, event_kind, quantity_value, quantity_unit, quantity_origin,
       duration_minutes, availability_rating, power_status, event_timestamp, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
    [
      userId,
      farmId,
      payload.plotId || null,
      payload.waterSourceId || null,
      eventKind,
      qtyVal,
      optionalString(payload.quantityUnit, 40),
      quantityOrigin,
      durationMinutes,
      availabilityRating,
      powerStatus,
      eventTs,
      optionalString(payload.notes, 500)
    ]
  );

  // Sync latest observation back onto water_sources or electricity_profiles if selected
  if (payload.waterSourceId && availabilityRating) {
    await db.query(
      'UPDATE water_sources SET availability_status = ?, last_observed_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?',
      [availabilityRating, payload.waterSourceId, userId]
    );
  }
  if ((eventKind === 'power_schedule_change' || eventKind === 'power_outage') && powerStatus) {
    await db.query(
      "UPDATE electricity_profiles SET verification_status = 'farmer_reported', schedule_notes = ? WHERE user_id = ? LIMIT 1",
      [optionalString(payload.notes, 500) || `Farmer updated power status: ${powerStatus}`, userId]
    );
  }

  const plots = await db.query('SELECT * FROM plots WHERE user_id = ? AND is_archived = 0', [userId]);
  const allocations = await db.query(
    `SELECT ppa.*, cc.name_en AS crop_name_en
     FROM plan_plot_allocations ppa
     INNER JOIN farm_plans fp ON fp.current_version_id = ppa.plan_version_id
     LEFT JOIN crop_catalog cc ON cc.id = ppa.crop_id
     WHERE fp.user_id = ? AND fp.status = 'approved'`,
    [userId]
  );

  const impacts = evaluateWeatherOrResourceImpact({
    eventKind,
    waterAvailability: availabilityRating,
    powerStatus,
    isSimulatedFixture: false,
    sourceLabel: 'Farmer-reported resource update',
    allocations,
    plots
  });

  for (const imp of impacts) {
    await db.query(
      `INSERT INTO plan_weather_impacts
        (user_id, plan_version_id, plot_id, water_power_event_id, severity, what_changed, affected_crop_name,
         why_it_matters, recommended_actions_json, decision_deadline_text, deadline_validated, reliability_label)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        imp.planVersionId,
        imp.plotId,
        res.insertId,
        imp.severity,
        imp.whatChanged,
        imp.affectedCropName,
        imp.whyItMatters,
        JSON.stringify(imp.recommendedActions),
        imp.decisionDeadlineText,
        imp.deadlineValidated,
        imp.reliabilityLabel
      ]
    );

    await createNotificationIfUnique(db, {
      userId,
      category: imp.severity,
      titleText: `${imp.affectedCropName}: ${imp.whatChanged}`.slice(0, 250),
      bodyText: imp.whyItMatters,
      whyItMatters: imp.whyItMatters,
      whatToDo: imp.recommendedActions[0] || null,
      decisionDeadlineText: imp.decisionDeadlineText,
      reliabilityLabel: imp.reliabilityLabel,
      affectedPlotId: imp.plotId,
      affectedCropName: imp.affectedCropName,
      relatedEntityType: 'water_power_event',
      relatedEntityId: res.insertId,
      dedupeKey: `wpe-${eventKind}-${imp.plotId}-${powerStatus || availabilityRating}-${new Date().toISOString().slice(0, 10)}`,
      dataOrigin: 'farmer_reported',
      sourceName: 'Farmer Resource Log'
    });
  }

  await recordAuditEvent(db, {
    userId,
    actorUserId: userId,
    entityType: 'water_power_event',
    entityId: res.insertId,
    action: eventKind,
    summary: `Logged ${eventKind} (${powerStatus || availabilityRating || quantityOrigin})`,
    dataOrigin: 'farmer_reported'
  });

  return getWeatherAndResourceContext(db, userId, env);
}
