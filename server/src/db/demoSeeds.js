import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { createNotificationIfUnique } from '../services/notificationService.js';
import { recordAuditEvent } from '../services/auditService.js';

export const DEMO_ACCOUNTS = {
  filled: {
    uuid: '11111111-1111-4111-8111-111111111101',
    displayName: 'Ganesh Patil',
    email: 'latur.filled@demo.test',
    mobile: '0000000001',
    password: 'Demo-Filled@2027!',
    preferredLanguage: 'mr',
    demoVariant: 'filled',
    onboardingCompleted: 1,
    onboardingStep: 10,
    state: 'Maharashtra',
    district: 'Latur',
    taluka: 'Udgir',
    village: 'Demo Village',
    approxCultivatedAcres: 10.0,
    primaryObjective: 'balance_risk_return',
    dataOrigin: 'demo_synthetic'
  },
  blank: {
    uuid: '11111111-1111-4111-8111-111111111102',
    displayName: 'Blank Farmer',
    email: 'farmer.blank@demo.test',
    mobile: '0000000002',
    password: 'Demo-Blank@2027!',
    preferredLanguage: 'mr',
    demoVariant: 'blank',
    onboardingCompleted: 0,
    onboardingStep: 1,
    state: 'Maharashtra',
    district: null,
    taluka: null,
    village: null,
    approxCultivatedAcres: null,
    primaryObjective: null,
    dataOrigin: 'farmer_reported'
  }
};

export async function ensureDemoUserAccount(db, accountSpec) {
  const existingUsers = await db.query(
    'SELECT id FROM users WHERE demo_variant = ? AND is_demo = 1 LIMIT 1',
    [accountSpec.demoVariant]
  );

  let userId;
  let created = false;

  if (existingUsers.length) {
    userId = existingUsers[0].id;
  } else {
    const passwordHash = await bcrypt.hash(accountSpec.password, 10);
    const res = await db.query(
      `INSERT INTO users
        (uuid, display_name, preferred_language, role, password_hash, is_demo, demo_variant, email_verified, phone_verified)
       VALUES (?, ?, ?, 'demo', ?, 1, ?, 1, 1)`,
      [
        accountSpec.uuid || crypto.randomUUID(),
        accountSpec.displayName,
        accountSpec.preferredLanguage,
        passwordHash,
        accountSpec.demoVariant
      ]
    );
    userId = res.insertId;
    created = true;
  }

  // Ensure both email and mobile login identifiers resolve to the exact same user
  await db.query(
    `INSERT IGNORE INTO user_auth_identifiers
      (user_id, identifier_type, identifier_value, is_primary, is_demo_only)
     VALUES (?, 'email', ?, 1, 1)`,
    [userId, accountSpec.email]
  );

  await db.query(
    `INSERT IGNORE INTO user_auth_identifiers
      (user_id, identifier_type, identifier_value, is_primary, is_demo_only)
     VALUES (?, 'mobile', ?, 1, 1)`,
    [userId, accountSpec.mobile]
  );

  // Only create farmer_profiles if missing so re-seeding never overwrites farmer edits
  const profileRows = await db.query('SELECT user_id FROM farmer_profiles WHERE user_id = ? LIMIT 1', [userId]);
  if (!profileRows.length) {
    await db.query(
      `INSERT INTO farmer_profiles
        (user_id, primary_language, additional_languages_json, onboarding_step, onboarding_completed,
         state, district, taluka, village, location_method, approx_cultivated_acres, primary_objective, data_origin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        accountSpec.preferredLanguage,
        JSON.stringify(accountSpec.demoVariant === 'filled' ? ['hi', 'en'] : []),
        accountSpec.onboardingStep,
        accountSpec.onboardingCompleted,
        accountSpec.state,
        accountSpec.district,
        accountSpec.taluka,
        accountSpec.village,
        accountSpec.demoVariant === 'filled' ? 'demo_synthetic' : 'none',
        accountSpec.approxCultivatedAcres,
        accountSpec.primaryObjective,
        accountSpec.dataOrigin
      ]
    );
  }

  await db.query('INSERT IGNORE INTO notification_preferences (user_id) VALUES (?)', [userId]);

  if (accountSpec.demoVariant === 'filled') {
    await createNotificationIfUnique(db, {
      userId,
      category: 'info',
      titleText: 'Synthetic Demo Profile Active (Ganesh Patil)',
      bodyText: 'You are viewing the fictional 10-acre Latur/Udgir sample farm. Records marked Sample data are synthetic demonstration fixtures.',
      whyItMatters: 'Keeps real farm decisions separate from demonstration fixtures.',
      whatToDo: 'Explore the profile, crop planner, weather dashboard, or Scenario Lab.',
      reliabilityLabel: 'Demo synthetic fixture',
      dedupeKey: 'phase1-demo-filled-welcome',
      dataOrigin: 'demo_synthetic',
      sourceName: 'K.R.U.S.H.I Demo Seed'
    });
  } else {
    await createNotificationIfUnique(db, {
      userId,
      category: 'info',
      titleText: 'Welcome — Blank Farmer Profile',
      bodyText: 'Start onboarding step by step to add your location, plots, and cultivation arrangements.',
      whyItMatters: 'Your profile starts empty with zero pre-filled plots or synthetic history.',
      whatToDo: 'Complete Step 1 of onboarding at your own pace.',
      reliabilityLabel: 'System welcome note',
      dedupeKey: 'phase1-demo-blank-welcome',
      dataOrigin: 'system_rule',
      sourceName: 'K.R.U.S.H.I'
    });
  }

  if (created) {
    await recordAuditEvent(db, {
      userId,
      actorUserId: userId,
      entityType: 'user',
      entityId: userId,
      action: 'seed_demo_account',
      summary: `Seeded ${accountSpec.demoVariant} demo account (${accountSpec.displayName})`,
      dataOrigin: accountSpec.dataOrigin
    });
  }

  return { userId, created };
}

export async function seedPhase2FilledFarm(db, filledUserId) {
  const existingFarms = await db.query('SELECT id FROM farms WHERE user_id = ? LIMIT 1', [filledUserId]);
  if (existingFarms.length) {
    return { seeded: false, farmId: existingFarms[0].id };
  }

  const farmRes = await db.query(
    `INSERT INTO farms
      (user_id, name, state, district, taluka, village, location_origin, total_reported_area, area_unit, normalized_acres, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, 'demo_synthetic', 10.0, 'acre', 10.0000, ?, 'demo_synthetic')`,
    [
      filledUserId,
      'Ganesh Patil Sample Farm (Synthetic)',
      'Maharashtra',
      'Latur',
      'Udgir',
      'Demo Village',
      'Fictional synthetic demonstration farm — not a real person or verified GPS coordinate.'
    ]
  );
  const farmId = farmRes.insertId;

  const plotARes = await db.query(
    `INSERT INTO plots
      (farm_id, user_id, plot_name, village_location, area_value, area_unit, normalized_acres,
       cultivation_arrangement, status, soil_type, soil_health_card_status, notes, data_origin)
     VALUES (?, ?, 'Plot A', 'Demo Village', 4.000, 'acre', 4.0000, 'owned', 'active', 'Medium-deep black soil (farmer reported)', 'not_uploaded', 'Owned and cultivated by Ganesh Patil (sample)', 'demo_synthetic')`,
    [farmId, filledUserId]
  );
  const plotAId = plotARes.insertId;

  const plotBRes = await db.query(
    `INSERT INTO plots
      (farm_id, user_id, plot_name, village_location, area_value, area_unit, normalized_acres,
       cultivation_arrangement, status, soil_type, soil_health_card_status, notes, data_origin)
     VALUES (?, ?, 'Plot B', 'Demo Village', 3.500, 'acre', 3.5000, 'leased', 'active', 'Medium black soil (farmer reported)', 'not_uploaded', 'Leased and cultivated (sample arrangement)', 'demo_synthetic')`,
    [farmId, filledUserId]
  );
  const plotBId = plotBRes.insertId;

  const plotCRes = await db.query(
    `INSERT INTO plots
      (farm_id, user_id, plot_name, village_location, area_value, area_unit, normalized_acres,
       cultivation_arrangement, status, soil_type, soil_health_card_status, notes, data_origin)
     VALUES (?, ?, 'Plot C', 'Demo Village', 2.500, 'acre', 2.5000, 'family_managed', 'active', 'Light-medium soil (farmer reported)', 'not_uploaded', 'Family-managed and cultivated (sample)', 'demo_synthetic')`,
    [farmId, filledUserId]
  );
  const plotCId = plotCRes.insertId;

  // Crop blocks on Plot A (2.5 + 1.5 = 4.0 acres)
  const blockA1Res = await db.query(
    `INSERT INTO plot_blocks (plot_id, user_id, block_name, area_value, area_unit, normalized_acres, notes, data_origin)
     VALUES (?, ?, 'Block A1 (Lower)', 2.500, 'acre', 2.5000, 'Sample block inside Plot A', 'demo_synthetic')`,
    [plotAId, filledUserId]
  );
  const blockA1Id = blockA1Res.insertId;

  await db.query(
    `INSERT INTO plot_blocks (plot_id, user_id, block_name, area_value, area_unit, normalized_acres, notes, data_origin)
     VALUES (?, ?, 'Block A2 (Upper)', 1.500, 'acre', 1.5000, 'Sample block inside Plot A', 'demo_synthetic')`,
    [plotAId, filledUserId]
  );

  // Sample crop allocations (farmer-reported sample history, NOT agronomic proof)
  await db.query(
    `INSERT INTO crop_assignments
      (farm_id, plot_id, block_id, user_id, season, crop_year, crop_name, cropping_pattern, allocated_area_value, allocated_area_unit, allocated_acres, status, notes, data_origin)
     VALUES
      (?, ?, NULL, ?, 'Kharif', '2026-27', 'Soybean', 'sole', 4.000, 'acre', 4.0000, 'historical', 'Sample Kharif soybean history on Plot A', 'demo_synthetic'),
      (?, ?, NULL, ?, 'Kharif', '2026-27', 'Soybean', 'sole', 1.500, 'acre', 1.5000, 'historical', 'Sample Kharif soybean history on Plot B part', 'demo_synthetic'),
      (?, ?, NULL, ?, 'Kharif', '2026-27', 'Tur (Pigeon Pea)', 'sole', 2.000, 'acre', 2.0000, 'historical', 'Sample Kharif tur history on Plot B part', 'demo_synthetic'),
      (?, ?, NULL, ?, 'Kharif', '2026-27', 'Tur (Pigeon Pea)', 'sole', 2.500, 'acre', 2.5000, 'historical', 'Sample Kharif tur history on Plot C', 'demo_synthetic'),
      (?, ?, ?, ?, 'Rabi', '2025-26', 'Gram (Chana)', 'sequential', 2.500, 'acre', 2.5000, 'historical', 'Sample Rabi gram following Kharif on Plot A Block A1', 'demo_synthetic'),
      (?, ?, NULL, ?, 'Rabi', '2025-26', 'Gram (Chana)', 'sequential', 2.000, 'acre', 2.0000, 'historical', 'Sample Rabi gram history on Plot C', 'demo_synthetic')`,
    [
      farmId, plotAId, filledUserId,
      farmId, plotBId, filledUserId,
      farmId, plotBId, filledUserId,
      farmId, plotCId, filledUserId,
      farmId, plotAId, blockA1Id, filledUserId,
      farmId, plotCId, filledUserId
    ]
  );

  // Water sources: borewell + farm_pond with quantities, depth, reliable supply & availability explicitly UNKNOWN
  await db.query(
    `INSERT INTO water_sources
      (farm_id, plot_id, user_id, source_type, label, availability_status, quantity_status, estimated_volume_liters, depth_feet, notes, data_origin)
     VALUES
      (?, ?, ?, 'borewell', 'Sample Borewell (Plot A)', 'unknown', 'unknown', NULL, NULL, 'Quantities, depth, and reliable supply remain unknown until measured/recorded.', 'demo_synthetic'),
      (?, NULL, ?, 'farm_pond', 'Sample Farm Pond (Shared)', 'unknown', 'unknown', NULL, NULL, 'Stored volume and current water availability remain unknown until observed.', 'demo_synthetic')`,
    [farmId, plotAId, filledUserId, farmId, filledUserId]
  );

  // Electricity profile: intermittent & unconfirmed
  await db.query(
    `INSERT INTO electricity_profiles
      (farm_id, plot_id, user_id, supply_pattern, usual_hours_per_day, schedule_notes, verification_status, data_origin)
     VALUES
      (?, NULL, ?, 'intermittent', NULL, 'Not yet confirmed — farmer-reported intermittent agricultural pump supply.', 'unconfirmed', 'demo_synthetic')`,
    [farmId, filledUserId]
  );

  return { seeded: true, farmId, plotIds: { plotAId, plotBId, plotCId } };
}

export async function seedPhase6FilledOperationsAndLedger(db, filledUserId) {
  const existingOps = await db.query('SELECT id FROM farm_operations WHERE user_id = ? LIMIT 1', [filledUserId]);
  if (existingOps.length) return { seeded: false };

  const farms = await db.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [filledUserId]);
  if (!farms.length) return { seeded: false };
  const farmId = farms[0].id;

  const plots = await db.query('SELECT id, plot_name FROM plots WHERE user_id = ? AND is_archived = 0', [filledUserId]);
  const plotA = plots.find((p) => p.plot_name === 'Plot A');
  const plotB = plots.find((p) => p.plot_name === 'Plot B');
  const plotC = plots.find((p) => p.plot_name === 'Plot C');
  if (!plotA || !plotB || !plotC) return { seeded: false };

  const op1 = await db.query(
    `INSERT INTO farm_operations
      (user_id, farm_id, plot_id, season, crop_name, operation_type, status, occurred_at, quantity_value, quantity_unit, quantity_origin, cost_paise, notes, voice_transcript, voice_language, data_origin)
     VALUES (?, ?, ?, 'Kharif', 'Soybean', 'irrigation', 'completed', '2026-07-14 08:30:00', 2.00, 'hours', 'demo_synthetic', NULL, 'Sample diary entry: Irrigated Field A (Plot A) for two hours', 'आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले.', 'mr', 'demo_synthetic')`,
    [filledUserId, farmId, plotA.id]
  );

  const op2 = await db.query(
    `INSERT INTO farm_operations
      (user_id, farm_id, plot_id, season, crop_name, operation_type, status, occurred_at, quantity_value, quantity_unit, quantity_origin, cost_paise, notes, voice_transcript, voice_language, data_origin)
     VALUES (?, ?, ?, 'Kharif', 'Soybean', 'fertiliser', 'completed', '2026-07-14 09:00:00', NULL, NULL, 'unknown', 120000, 'Sample diary entry: Spent ₹1,200 on fertiliser for Plot A', 'आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले.', 'mr', 'demo_synthetic')`,
    [filledUserId, farmId, plotA.id]
  );

  await db.query(
    `INSERT INTO farm_operations
      (user_id, farm_id, plot_id, season, crop_name, operation_type, status, planned_date, occurred_at, quantity_value, quantity_unit, quantity_origin, cost_paise, notes, data_origin)
     VALUES
      (?, ?, ?, 'Kharif', 'Soybean', 'sowing', 'completed', '2026-06-24', '2026-06-24 07:30:00', 4.00, 'acres', 'demo_synthetic', 1800000, 'Sample Kharif soybean sowing & seed treatment on Plot A', 'demo_synthetic'),
      (?, ?, ?, 'Kharif', 'Soybean', 'weeding', 'due', '2026-07-22', NULL, NULL, NULL, 'unknown', NULL, 'Sample pending interculture / weeding check on Plot A Soybean', 'demo_synthetic'),
      (?, ?, ?, 'Kharif', 'Tur (Pigeon Pea)', 'sowing', 'completed', '2026-06-26', '2026-06-26 09:00:00', 2.50, 'acres', 'demo_synthetic', 950000, 'Sample Tur sowing on Plot C', 'demo_synthetic')`,
    [filledUserId, farmId, plotA.id, filledUserId, farmId, plotA.id, filledUserId, farmId, plotC.id]
  );

  await db.query(
    `INSERT INTO ledger_transactions
      (user_id, farm_id, plot_id, operation_id, season, crop_name, tx_direction, category, amount_paise, paid_paise, outstanding_paise, tx_date, counterparty, notes, data_origin)
     VALUES
      (?, ?, ?, ?, 'Kharif', 'Soybean', 'expense', 'fertiliser', 120000, 120000, 0, '2026-07-14', 'Sample Agro Kendra', 'Sample fertiliser expense (₹1,200) matching Plot A diary example', 'demo_synthetic'),
      (?, ?, ?, ?, 'Kharif', 'Soybean', 'expense', 'seeds', 1800000, 1800000, 0, '2026-06-24', 'Sample Seed Store', 'Sample soybean seed & treatment on Plot A', 'demo_synthetic'),
      (?, ?, ?, NULL, 'Kharif', 'Soybean', 'expense', 'labour', 600000, 600000, 0, '2026-07-05', 'Local Farm Labour', 'Sample weeding & field prep labour on Plot B', 'demo_synthetic'),
      (?, ?, ?, NULL, 'Kharif', 'Tur (Pigeon Pea)', 'expense', 'seeds', 950000, 950000, 0, '2026-06-26', 'Sample Seed Store', 'Sample tur seed & sowing cost on Plot C', 'demo_synthetic'),
      (?, ?, ?, ?, 'Kharif', 'Soybean', 'expense', 'irrigation', 45000, 45000, 0, '2026-07-14', 'Pump / Diesel Share', 'Sample 2-hour pump run power/maintenance share on Plot A', 'demo_synthetic')`,
    [
      filledUserId, farmId, plotA.id, op2.insertId,
      filledUserId, farmId, plotA.id, op1.insertId,
      filledUserId, farmId, plotB.id,
      filledUserId, farmId, plotC.id,
      filledUserId, farmId, plotA.id, op1.insertId
    ]
  );

  await db.query(
    `INSERT INTO crop_health_observations
      (user_id, farm_id, plot_id, crop_name, crop_stage, symptom_text, observed_severity, observed_at, advisory_guidance, guidance_status, notes, data_origin)
     VALUES
      (?, ?, ?, 'Soybean', 'Vegetative (30 DAS)', 'Mild leaf yellowing on 3 border rows near field bund (sample observation)', 'mild', '2026-07-24 10:00:00',
       'Observation logged (not an automated disease diagnosis). Next safe steps: inspect underside of leaves across 5-10 plants, check drainage near bund, and consult KVK Latur / Agriculture Officer before any chemical spray.',
       'safe_next_steps_only', 'Synthetic demo observation — no fabricated pesticide dosage.', 'demo_synthetic')`,
    [filledUserId, farmId, plotA.id]
  );

  return { seeded: true };
}

export async function seedPhase7FilledHarvestAndReview(db, filledUserId, env = {}) {
  const existingLots = await db.query('SELECT id FROM harvest_lots WHERE user_id = ? LIMIT 1', [filledUserId]);
  if (existingLots.length) return { seeded: false };

  const farms = await db.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [filledUserId]);
  if (!farms.length) return { seeded: false };
  const farmId = farms[0].id;

  const plots = await db.query('SELECT id, plot_name FROM plots WHERE user_id = ? AND is_archived = 0', [filledUserId]);
  const plotA = plots.find((p) => p.plot_name === 'Plot A');
  const plotB = plots.find((p) => p.plot_name === 'Plot B');
  if (!plotA || !plotB) return { seeded: false };

  // Harvest Lot 1: Plot A Soybean (26.0 quintal harvested, 0.5 damaged, 1.5 retained -> 24.0 available before partial sale)
  const lot1 = await db.query(
    `INSERT INTO harvest_lots
      (user_id, farm_id, plot_id, season, crop_name, harvest_date, harvested_qty, unit, qty_origin,
       quality_grade, moisture_pct, moisture_measured, damaged_qty, retained_qty, storage_location, batch_reference, notes, data_origin)
     VALUES (?, ?, ?, 'Kharif', 'Soybean', '2026-10-12', 26.000, 'quintal', 'demo_synthetic',
             'FAQ Sample', 11.50, 0, 0.500, 1.500, 'On-farm tarpaulin store (Sample)', 'LOT-SOY-A1', 'Synthetic harvest lot on Plot A (moisture estimated, not lab-tested)', 'demo_synthetic')`,
    [filledUserId, farmId, plotA.id]
  );

  await db.query(
    `INSERT INTO storage_movements
      (user_id, harvest_lot_id, movement_type, quantity, unit, storage_cost_paise, movement_date, notes, data_origin)
     VALUES (?, ?, 'in', 24.000, 'quintal', 150000, '2026-10-12', 'Stored 24 qtl net after 0.5 qtl damaged & 1.5 qtl seed retention (sample)', 'demo_synthetic')`,
    [filledUserId, lot1.insertId]
  );

  // Partial sale: 15.0 quintals sold @ ₹4,600/qtl = ₹69,000 gross; deductions ₹1,200 + transport ₹1,800 + fees ₹600 = ₹3,600 -> net ₹65,400; ₹50,000 received, ₹15,400 outstanding!
  const netPaise = 6540000;
  const receivedPaise = 5000000;
  const outstandingPaise = 1540000;

  const ledgerSale = await db.query(
    `INSERT INTO ledger_transactions
      (user_id, farm_id, plot_id, season, crop_name, tx_direction, category, amount_paise, paid_paise, outstanding_paise,
       tx_date, counterparty, notes, data_origin)
     VALUES (?, ?, ?, 'Kharif', 'Soybean', 'income', 'sale_proceeds', ?, ?, ?, '2026-10-18', 'Sample Trader (Latur APMC)', 'Partial sale 15 qtl Soybean (₹15,400 balance pending — sample)', 'demo_synthetic')`,
    [filledUserId, farmId, plotA.id, netPaise, receivedPaise, outstandingPaise]
  );

  await db.query(
    `INSERT INTO sale_records
      (user_id, harvest_lot_id, farm_id, plot_id, crop_name, sale_date, quantity_sold, unit, price_per_unit_paise,
       gross_amount_paise, deductions_paise, transport_cost_paise, fees_paise, net_amount_paise,
       amount_received_paise, outstanding_paise, buyer_name, market_name, ledger_tx_id, notes, data_origin)
     VALUES (?, ?, ?, ?, 'Soybean', '2026-10-18', 15.000, 'quintal', 460000,
             6900000, 120000, 180000, 60000, ?, ?, ?, 'Sample Trader', 'Latur APMC (Sample)', ?, 'Partial sale leaves 9.0 quintals in storage', 'demo_synthetic')`,
    [filledUserId, lot1.insertId, farmId, plotA.id, netPaise, receivedPaise, outstandingPaise, ledgerSale.insertId]
  );

  await db.query(
    `INSERT INTO storage_movements
      (user_id, harvest_lot_id, movement_type, quantity, unit, movement_date, notes, data_origin)
     VALUES (?, ?, 'sale_dispatch', 15.000, 'quintal', '2026-10-18', 'Dispatched 15 qtl for partial sale; 9 qtl remaining', 'demo_synthetic')`,
    [filledUserId, lot1.insertId]
  );

  // Sample Crop-Loss Documentation Case (Checklist Only — NOT a claim approval!)
  await db.query(
    `INSERT INTO crop_loss_cases
      (user_id, farm_id, plot_id, crop_name, season, event_type, event_date, affected_acres, estimated_damage_pct,
       damage_origin, evidence_notes, attachment_paths_json, scheme_candidate_name, scheme_match_status,
       official_portal_url, checklist_json, deadline_text, deadline_validated, status, data_origin)
     VALUES (?, ?, ?, 'Soybean', 'Kharif', 'Mid-season dry spell / localized pod stress (sample)', '2026-08-22', 1.500, 25,
             'farmer_estimated', 'Sample farmer-estimated pod stress on Plot B; requires official survey & policy verification.', '[]',
             'Pradhan Mantri Fasal Bima Yojana (PMFBY) — Candidate Checklist Only', 'more_info_needed',
             'https://pmfby.gov.in/',
             ?, 'Verify current Latur district PMFBY notification window on pmfby.gov.in or helpline 14447 (no universal deadline claimed).', 0, 'preparing', 'demo_synthetic')`,
    [
      filledUserId,
      farmId,
      plotB.id,
      JSON.stringify([
        { item: 'Take time-stamped plot photos of affected rows', done: false },
        { item: 'Confirm PMFBY policy enrolment & survey number on pmfby.gov.in', done: false },
        { item: 'Farmer ID / Aadhaar required ONLY for external government scheme portal, not general K.R.U.S.H.I use', done: false }
      ])
    ]
  );

  return { seeded: true, harvestLotId: lot1.insertId, envReady: Boolean(env) };
}



