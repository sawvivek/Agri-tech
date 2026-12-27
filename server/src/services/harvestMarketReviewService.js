import { AppError } from '../utils/errors.js';
import { rupeesToPaise, sumPaise } from '../utils/money.js';
import { optionalString, requireNonEmptyString, validateEnum, validateOptionalNumber, validatePositiveInt } from '../utils/validation.js';
import { createMarketDataProvider } from './marketProvider.js';
import { recordAuditEvent } from './auditService.js';

export function computeLotInventory(lot, movements = [], sales = []) {
  const harvested = Number(lot.harvested_qty || 0);
  const damaged = Number(lot.damaged_qty || 0);
  const retained = Number(lot.retained_qty || 0);
  const storageLoss = movements
    .filter((m) => m.harvest_lot_id === lot.id && m.movement_type === 'loss')
    .reduce((acc, m) => acc + Number(m.quantity || 0), 0);
  const soldQty = sales
    .filter((s) => s.harvest_lot_id === lot.id)
    .reduce((acc, s) => acc + Number(s.quantity_sold || 0), 0);

  const availableQty = Number(Math.max(0, harvested - damaged - retained - storageLoss - soldQty).toFixed(3));
  return {
    harvestedQty: harvested,
    damagedQty: damaged,
    retainedQty: retained,
    storageLossQty: Number(storageLoss.toFixed(3)),
    soldQty: Number(soldQty.toFixed(3)),
    availableQty
  };
}

export function computeSaleFinancials({ quantitySold, pricePerUnitPaise, deductionsPaise = 0, transportCostPaise = 0, feesPaise = 0, amountReceivedPaise = 0 }) {
  const qty = Number(quantitySold);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new AppError(400, 'INVALID_QUANTITY', 'Quantity sold must be greater than 0.');
  }
  const grossAmountPaise = Math.round(qty * Number(pricePerUnitPaise));
  const totalDeductionsPaise = sumPaise([Number(deductionsPaise), Number(transportCostPaise), Number(feesPaise)]);
  const netAmountPaise = grossAmountPaise - totalDeductionsPaise;
  const received = Math.max(0, Number(amountReceivedPaise));
  const outstandingPaise = Math.max(0, netAmountPaise - received);

  return {
    grossAmountPaise,
    netAmountPaise,
    amountReceivedPaise: received,
    outstandingPaise
  };
}

export function compareSellNowVsStore({ availableQty, currentOfferedPricePaise, expectedFuturePricePaise = null, storageCostPerMonthPaise = null, months = 2, spoilageRiskPct = null }) {
  if (!currentOfferedPricePaise || storageCostPerMonthPaise === null || expectedFuturePricePaise === null) {
    return {
      comparable: false,
      reason: 'Not enough data: enter current offered price, expected future price assumption, and storage cost/month to compare honestly.',
      sellNowNetPaise: currentOfferedPricePaise ? Math.round(availableQty * currentOfferedPricePaise) : null,
      storeLaterNetPaise: null
    };
  }
  const sellNowNetPaise = Math.round(availableQty * Number(currentOfferedPricePaise));
  const lossFactor = spoilageRiskPct ? 1 - Number(spoilageRiskPct) / 100 : 1;
  const effectiveQty = availableQty * Math.max(0, lossFactor);
  const grossFuturePaise = Math.round(effectiveQty * Number(expectedFuturePricePaise));
  const totalStorageCostPaise = Math.round(Number(storageCostPerMonthPaise) * Number(months));
  const storeLaterNetPaise = grossFuturePaise - totalStorageCostPaise;

  return {
    comparable: true,
    sellNowNetPaise,
    storeLaterNetPaise,
    differencePaise: storeLaterNetPaise - sellNowNetPaise,
    caveat: 'Price comparison is NOT a guarantee of future mandi price; quality deterioration, moisture loss, and arrivals remain uncertain.'
  };
}

export async function getHarvestMarketReviewData(db, userId, env) {
  const farms = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  const profRows = await db.query('SELECT preferred_market FROM farmer_profiles WHERE user_id = ? LIMIT 1', [userId]);
  const userRows = await db.query('SELECT demo_variant FROM users WHERE id = ? LIMIT 1', [userId]);
  const farm = farms[0] || null;
  const district = farm?.district || 'Latur';
  const preferredMarket =
    profRows[0]?.preferred_market ||
    (userRows[0]?.demo_variant === 'filled' ? 'Udgir APMC' : null);

  const lots = await db.query(
    `SELECT hl.*, p.plot_name
     FROM harvest_lots hl
     INNER JOIN plots p ON p.id = hl.plot_id
     WHERE hl.user_id = ?
     ORDER BY hl.harvest_date DESC, hl.id DESC`,
    [userId]
  );
  const movements = await db.query(
    'SELECT * FROM storage_movements WHERE user_id = ? ORDER BY movement_date DESC, id DESC',
    [userId]
  );
  const sales = await db.query(
    `SELECT sr.*, p.plot_name
     FROM sale_records sr
     LEFT JOIN plots p ON p.id = sr.plot_id
     WHERE sr.user_id = ?
     ORDER BY sr.sale_date DESC, sr.id DESC`,
    [userId]
  );
  const lossCases = await db.query(
    `SELECT clc.*, p.plot_name
     FROM crop_loss_cases clc
     INNER JOIN plots p ON p.id = clc.plot_id
     WHERE clc.user_id = ?
     ORDER BY clc.created_at DESC`,
    [userId]
  );
  const reviews = await db.query(
    'SELECT * FROM season_reviews WHERE user_id = ? ORDER BY created_at DESC',
    [userId]
  );

  const enrichedLots = lots.map((lot) => ({
    ...lot,
    inventory: computeLotInventory(lot, movements, sales),
    movements: movements.filter((m) => m.harvest_lot_id === lot.id),
    sales: sales.filter((s) => s.harvest_lot_id === lot.id)
  }));

  const marketProvider = createMarketDataProvider(env);
  const market = await marketProvider.fetchMarketPrices({
    state: farm?.state || 'Maharashtra',
    district,
    commodity: env?.selectedCommodity || null,
    preferredMarket
  });

  return {
    district,
    preferredMarket,
    lots: enrichedLots,
    sales,
    lossCases,
    market,
    reviews
  };
}

export async function createHarvestLot(db, userId, env, payload) {
  const plotId = validatePositiveInt(payload.plotId, 'plotId');
  const plots = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [plotId, userId]);
  if (!plots.length) throw new AppError(403, 'FORBIDDEN', 'Plot does not belong to your farm.');
  const plot = plots[0];

  const cropName = requireNonEmptyString(payload.cropName, 'cropName', 120);
  const season = validateEnum(payload.season || 'Kharif', new Set(['Kharif', 'Rabi', 'Summer', 'Perennial']), 'season');
  const harvestedQty = validateOptionalNumber(payload.harvestedQty, 'harvestedQty', { min: 0.01, max: 100000 });
  if (harvestedQty === null) throw new AppError(400, 'VALIDATION_ERROR', 'Harvested quantity is required.');
  const unit = validateEnum(payload.unit || 'quintal', new Set(['quintal', 'kg', 'tonne']), 'unit');
  const qtyOrigin = validateEnum(
    payload.qtyOrigin || 'farmer_reported',
    new Set(['measured', 'farmer_reported', 'estimated', 'demo_synthetic']),
    'qtyOrigin'
  );
  const damagedQty = validateOptionalNumber(payload.damagedQty ?? 0, 'damagedQty', { min: 0, max: harvestedQty }) ?? 0;
  const retainedQty = validateOptionalNumber(payload.retainedQty ?? 0, 'retainedQty', { min: 0, max: harvestedQty }) ?? 0;
  const dataOrigin = payload.dataOrigin === 'demo_synthetic' ? 'demo_synthetic' : 'farmer_reported';

  const res = await db.query(
    `INSERT INTO harvest_lots
      (user_id, farm_id, plot_id, season, crop_name, harvest_date, harvested_qty, unit, qty_origin,
       quality_grade, moisture_pct, moisture_measured, damaged_qty, retained_qty, storage_location, batch_reference, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      plot.farm_id,
      plot.id,
      season,
      cropName,
      payload.harvestDate || new Date().toISOString().slice(0, 10),
      harvestedQty,
      unit,
      qtyOrigin,
      optionalString(payload.qualityGrade, 80),
      validateOptionalNumber(payload.moisturePct, 'moisturePct', { min: 0, max: 100 }),
      payload.moistureMeasured ? 1 : 0,
      damagedQty,
      retainedQty,
      optionalString(payload.storageLocation, 160),
      optionalString(payload.batchReference, 80),
      optionalString(payload.notes, 500),
      dataOrigin
    ]
  );

  await db.query(
    `INSERT INTO storage_movements
      (user_id, harvest_lot_id, movement_type, quantity, unit, storage_cost_paise, movement_date, notes, data_origin)
     VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      res.insertId,
      Math.max(0, harvestedQty - damagedQty - retainedQty),
      unit,
      payload.storageCostRupees ? rupeesToPaise(payload.storageCostRupees) : 0,
      payload.harvestDate || new Date().toISOString().slice(0, 10),
      'Initial harvest lot intake',
      dataOrigin
    ]
  );

  return getHarvestMarketReviewData(db, userId, env);
}

export async function recordStorageMovement(db, userId, env, payload) {
  const lotId = validatePositiveInt(payload.harvestLotId, 'harvestLotId');
  const lots = await db.query('SELECT * FROM harvest_lots WHERE id = ? AND user_id = ? LIMIT 1', [lotId, userId]);
  if (!lots.length) throw new AppError(404, 'NOT_FOUND', 'Harvest lot not found.');
  const lot = lots[0];

  const movementType = validateEnum(
    payload.movementType,
    new Set(['in', 'out', 'loss', 'retention']),
    'movementType'
  );
  const qty = validateOptionalNumber(payload.quantity, 'quantity', { min: 0.001, max: 100000 });
  if (qty === null) throw new AppError(400, 'VALIDATION_ERROR', 'Movement quantity must be positive.');

  if (movementType === 'loss' || movementType === 'out') {
    const movements = await db.query('SELECT * FROM storage_movements WHERE harvest_lot_id = ?', [lotId]);
    const existingSales = await db.query('SELECT * FROM sale_records WHERE harvest_lot_id = ?', [lotId]);
    const inv = computeLotInventory(lot, movements, existingSales);
    if (qty > inv.availableQty + 0.0001) {
      throw new AppError(
        409,
        'EXCEEDS_AVAILABLE_STOCK',
        `Cannot record ${qty} ${lot.unit} ${movementType}; only ${inv.availableQty} ${lot.unit} remaining.`
      );
    }
  }

  const storageCostPaise = payload.storageCostRupees ? rupeesToPaise(payload.storageCostRupees) : 0;
  await db.query(
    `INSERT INTO storage_movements
      (user_id, harvest_lot_id, movement_type, quantity, unit, storage_cost_paise, movement_date, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'farmer_reported')`,
    [
      userId,
      lotId,
      movementType,
      qty,
      lot.unit,
      storageCostPaise,
      payload.movementDate || new Date().toISOString().slice(0, 10),
      optionalString(payload.notes, 400)
    ]
  );

  await recordAuditEvent(db, {
    userId,
    actorUserId: userId,
    entityType: 'storage_movement',
    entityId: lotId,
    action: `storage_${movementType}`,
    summary: `Recorded ${movementType} of ${qty} ${lot.unit} on ${lot.crop_name}`,
    dataOrigin: 'farmer_reported'
  });

  return getHarvestMarketReviewData(db, userId, env);
}

export async function recordPartialSale(db, userId, env, payload) {
  const lotId = validatePositiveInt(payload.harvestLotId, 'harvestLotId');
  const lots = await db.query('SELECT * FROM harvest_lots WHERE id = ? AND user_id = ? LIMIT 1', [lotId, userId]);
  if (!lots.length) throw new AppError(404, 'NOT_FOUND', 'Harvest lot not found.');
  const lot = lots[0];

  const movements = await db.query('SELECT * FROM storage_movements WHERE harvest_lot_id = ?', [lotId]);
  const existingSales = await db.query('SELECT * FROM sale_records WHERE harvest_lot_id = ?', [lotId]);
  const inv = computeLotInventory(lot, movements, existingSales);

  const qtySold = Number(payload.quantitySold);
  if (!Number.isFinite(qtySold) || qtySold <= 0) {
    throw new AppError(400, 'INVALID_QUANTITY', 'Quantity sold must be positive.');
  }
  if (qtySold > inv.availableQty + 0.0001) {
    throw new AppError(
      409,
      'EXCEEDS_AVAILABLE_STOCK',
      `Cannot sell ${qtySold} ${lot.unit}; only ${inv.availableQty} ${lot.unit} remaining in this harvest lot.`
    );
  }

  const pricePerUnitPaise = payload.pricePerUnitPaise !== undefined
    ? Number(payload.pricePerUnitPaise)
    : rupeesToPaise(payload.pricePerUnitRupees);
  const deductionsPaise = payload.deductionsPaise !== undefined
    ? Number(payload.deductionsPaise)
    : (rupeesToPaise(payload.deductionsRupees) || 0);
  const transportCostPaise = payload.transportCostPaise !== undefined
    ? Number(payload.transportCostPaise)
    : (rupeesToPaise(payload.transportCostRupees) || 0);
  const feesPaise = payload.feesPaise !== undefined
    ? Number(payload.feesPaise)
    : (rupeesToPaise(payload.feesRupees) || 0);
  const amountReceivedPaise = payload.amountReceivedPaise !== undefined
    ? Number(payload.amountReceivedPaise)
    : (payload.amountReceivedRupees !== undefined && payload.amountReceivedRupees !== ''
        ? rupeesToPaise(payload.amountReceivedRupees)
        : 0);

  const fin = computeSaleFinancials({
    quantitySold: qtySold,
    pricePerUnitPaise,
    deductionsPaise,
    transportCostPaise,
    feesPaise,
    amountReceivedPaise
  });
  const dataOrigin = payload.dataOrigin === 'demo_synthetic' ? 'demo_synthetic' : 'farmer_reported';
  const saleDate = payload.saleDate || new Date().toISOString().slice(0, 10);

  return db.withTransaction(async (txDb) => {
    // Reconcile sale proceeds directly into canonical ledger_transactions (single financial truth)
    const ledgerRes = await txDb.query(
      `INSERT INTO ledger_transactions
        (user_id, farm_id, plot_id, season, crop_name, tx_direction, category, amount_paise, paid_paise, outstanding_paise,
         tx_date, counterparty, receipt_path, notes, data_origin)
       VALUES (?, ?, ?, ?, ?, 'income', 'sale_proceeds', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        lot.farm_id,
        lot.plot_id,
        lot.season,
        lot.crop_name,
        fin.netAmountPaise,
        fin.amountReceivedPaise,
        fin.outstandingPaise,
        saleDate,
        optionalString(payload.buyerName, 160),
        optionalString(payload.receiptPath, 255),
        `Sale of ${qtySold} ${lot.unit} ${lot.crop_name} (${optionalString(payload.marketName, 120) || 'Buyer'})`,
        dataOrigin
      ]
    );

    await txDb.query(
      `INSERT INTO sale_records
        (user_id, harvest_lot_id, farm_id, plot_id, crop_name, sale_date, quantity_sold, unit, price_per_unit_paise,
         gross_amount_paise, deductions_paise, transport_cost_paise, fees_paise, net_amount_paise,
         amount_received_paise, outstanding_paise, buyer_name, market_name, receipt_path, ledger_tx_id, notes, data_origin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        lot.id,
        lot.farm_id,
        lot.plot_id,
        lot.crop_name,
        saleDate,
        qtySold,
        lot.unit,
        pricePerUnitPaise,
        fin.grossAmountPaise,
        deductionsPaise,
        transportCostPaise,
        feesPaise,
        fin.netAmountPaise,
        fin.amountReceivedPaise,
        fin.outstandingPaise,
        optionalString(payload.buyerName, 160),
        optionalString(payload.marketName, 160),
        optionalString(payload.receiptPath, 255),
        ledgerRes.insertId,
        optionalString(payload.notes, 500),
        dataOrigin
      ]
    );

    await txDb.query(
      `INSERT INTO storage_movements (user_id, harvest_lot_id, movement_type, quantity, unit, movement_date, notes, data_origin)
       VALUES (?, ?, 'sale_dispatch', ?, ?, ?, ?, ?)`,
      [userId, lot.id, qtySold, lot.unit, saleDate, `Dispatched ${qtySold} ${lot.unit} for sale`, dataOrigin]
    );

    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'sale_record',
      entityId: lot.id,
      action: 'record_partial_sale',
      summary: `Recorded sale of ${qtySold} ${lot.unit} ${lot.crop_name}; net ₹${(fin.netAmountPaise / 100).toFixed(2)}, outstanding ₹${(fin.outstandingPaise / 100).toFixed(2)}`,
      dataOrigin
    });

    return getHarvestMarketReviewData(txDb, userId, env);
  });
}

export async function createCropLossCase(db, userId, env, payload) {
  const plotId = validatePositiveInt(payload.plotId, 'plotId');
  const plots = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [plotId, userId]);
  if (!plots.length) throw new AppError(403, 'FORBIDDEN', 'Plot does not belong to your farm.');
  const plot = plots[0];

  const cropName = requireNonEmptyString(payload.cropName, 'cropName', 120);
  const eventType = requireNonEmptyString(payload.eventType, 'eventType', 120);
  const affectedAcres = validateOptionalNumber(payload.affectedAcres, 'affectedAcres', { min: 0.01, max: Number(plot.normalized_acres) });
  if (affectedAcres === null) throw new AppError(400, 'VALIDATION_ERROR', 'Affected acres must be within plot area.');
  const estimatedDamagePct = validateOptionalNumber(payload.estimatedDamagePct, 'estimatedDamagePct', { min: 0, max: 100 });

  // NEVER assert eligibility or guaranteed payout! Classify strictly as possible_match / more_info_needed / not_matched.
  const schemeMatchStatus = payload.isEnrolledInPmfby === true ? 'possible_match' : 'more_info_needed';
  const checklist = [
    { item: 'Time-stamped plot photos showing visible crop damage', done: Boolean(payload.attachmentPaths?.length) },
    { item: 'Verify active PMFBY enrolment / loanee status on official portal (pmfby.gov.in)', done: Boolean(payload.isEnrolledInPmfby) },
    { item: 'Note: Official PMFBY claim submission requires Farmer ID / policy details on the government portal only (not required for general farm use in K.R.U.S.H.I)', done: false },
    { item: 'Contact local Krishi Sevak / Taluka Agriculture Officer or insurance helpline (14447)', done: false }
  ];

  await db.query(
    `INSERT INTO crop_loss_cases
      (user_id, farm_id, plot_id, crop_name, season, event_type, event_date, affected_acres, estimated_damage_pct,
       damage_origin, evidence_notes, attachment_paths_json, scheme_candidate_name, scheme_match_status,
       official_portal_url, checklist_json, deadline_text, deadline_validated, status, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'farmer_estimated', ?, ?, ?, ?, ?, ?, ?, 0, 'preparing', ?)`,
    [
      userId,
      plot.farm_id,
      plot.id,
      cropName,
      payload.season || 'Kharif',
      eventType,
      payload.eventDate || new Date().toISOString().slice(0, 10),
      affectedAcres,
      estimatedDamagePct !== null ? Math.round(estimatedDamagePct) : null,
      optionalString(payload.evidenceNotes, 1000),
      JSON.stringify(payload.attachmentPaths || []),
      'Pradhan Mantri Fasal Bima Yojana (PMFBY) — Candidate Checklist Only',
      schemeMatchStatus,
      'https://pmfby.gov.in/',
      JSON.stringify(checklist),
      'Check current state/district PMFBY notification window at pmfby.gov.in or helpline 14447 (reporting window depends on event type & enrolment — not universally guaranteed).',
      payload.dataOrigin === 'demo_synthetic' ? 'demo_synthetic' : 'farmer_reported'
    ]
  );

  return getHarvestMarketReviewData(db, userId, env);
}

export async function generateSeasonReviewAndNextDraft(db, userId, env, { season = 'Kharif', cropYear = '2026-27', confirmNextSeason = false } = {}) {
  const farms = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  if (!farms.length) throw new AppError(400, 'NO_FARM', 'Complete farm profile before generating a season review.');
  const farm = farms[0];

  const plots = await db.query('SELECT * FROM plots WHERE user_id = ? AND is_archived = 0', [userId]);
  const plans = await db.query(
    'SELECT * FROM farm_plans WHERE user_id = ? AND season = ? ORDER BY updated_at DESC LIMIT 1',
    [userId, season]
  );
  const plan = plans[0] || null;
  let plannedCostPaise = null;
  let plannedAllocs = [];
  if (plan?.current_version_id) {
    const [pv] = await db.query('SELECT * FROM plan_versions WHERE id = ?', [plan.current_version_id]);
    plannedCostPaise = pv?.estimated_cost_min_paise ?? null;
    plannedAllocs = await db.query(
      `SELECT ppa.*, p.plot_name, cc.name_en AS crop_name_en
       FROM plan_plot_allocations ppa
       INNER JOIN plots p ON p.id = ppa.plot_id
       LEFT JOIN crop_catalog cc ON cc.id = ppa.crop_id
       WHERE ppa.plan_version_id = ?`,
      [plan.current_version_id]
    );
  }

  const ops = await db.query('SELECT * FROM farm_operations WHERE user_id = ?', [userId]);
  const txs = await db.query('SELECT * FROM ledger_transactions WHERE user_id = ? AND is_voided = 0', [userId]);
  const lots = await db.query('SELECT * FROM harvest_lots WHERE user_id = ?', [userId]);
  const movements = await db.query('SELECT * FROM storage_movements WHERE user_id = ?', [userId]);
  const sales = await db.query('SELECT * FROM sale_records WHERE user_id = ?', [userId]);

  const actualExpensePaise = sumPaise(
    txs.filter((t) => t.tx_direction === 'expense' || t.tx_direction === 'deduction').map((t) => Number(t.amount_paise))
  );
  const actualIncomeReceivedPaise = sumPaise(
    txs.filter((t) => t.tx_direction === 'income').map((t) => Number(t.paid_paise))
  );
  const totalOutstandingReceivablePaise = sumPaise(
    sales.map((s) => Number(s.outstanding_paise || 0))
  );
  const totalHarvestedQty = lots.reduce((s, l) => s + Number(l.harvested_qty || 0), 0);
  const totalDamagedQty = lots.reduce((s, l) => s + Number(l.damaged_qty || 0), 0);
  const totalSoldQty = sales.reduce((s, r) => s + Number(r.quantity_sold || 0), 0);
  const totalRemainingQty = lots.reduce((s, l) => s + computeLotInventory(l, movements, sales).availableQty, 0);

  const missingDataFlags = [];
  if (plannedCostPaise === null) missingDataFlags.push('Planned cost estimate was not entered; plan-vs-actual cost comparison is incomplete.');
  if (!lots.length) missingDataFlags.push('No harvest lot records entered yet; yield stays unknown.');
  if (!sales.length) missingDataFlags.push('No sale records entered yet; realised sale price stays unknown.');
  missingDataFlags.push('Water volume & pump hours remain farmer-reported/unmeasured unless metered.');

  const reportSnapshot = {
    season,
    cropYear,
    plannedCostPaise,
    actualExpensePaise,
    actualIncomeReceivedPaise,
    totalOutstandingReceivablePaise,
    operationsCompleted: ops.filter((o) => o.status === 'completed').length,
    operationsPendingOrDelayed: ops.filter((o) => o.status === 'due' || o.status === 'delayed' || o.status === 'planned').length,
    totalHarvestedQty: Number(totalHarvestedQty.toFixed(3)),
    totalDamagedQty: Number(totalDamagedQty.toFixed(3)),
    totalSoldQty: Number(totalSoldQty.toFixed(3)),
    totalRemainingQty: Number(totalRemainingQty.toFixed(3)),
    missingDataFlags
  };

  // Measured farmer-impact summary (strictly factual; never claim unmeasured savings or guarantees)
  const impactSummary = {
    economic: {
      plannedVsRecordedExpenditureDeltaPaise: plannedCostPaise !== null ? actualExpensePaise - plannedCostPaise : null,
      note: 'A lower recorded expense than planned is an expenditure difference, NOT automatically a saving without a verified counterfactual.',
      incomeReceivedPaise: actualIncomeReceivedPaise,
      outstandingPaymentPaise: totalOutstandingReceivablePaise
    },
    operational: {
      recordsOrganisedInOnePlace: ops.length + txs.length + lots.length + sales.length,
      timeSavedNote: 'Reduced administrative effort / time saved is farmer-reported unless timed.'
    },
    environmentalAndResource: {
      damagedCropRecordedQty: Number(totalDamagedQty.toFixed(3)),
      waterEfficiencyNote: 'Water or energy efficiency gains require comparable measured baseline volumes (currently unknown/unmeasured).'
    },
    socialAndIndirectContext: {
      note: 'Broader supply-chain or household stability outcomes are indirect context only, never guaranteed.'
    }
  };

  const nextSeasonDraft = {
    requiresFarmerConfirmation: true,
    confirmedByFarmer: Boolean(confirmNextSeason),
    previousSeasonComparison:
      txs.length > 0
        ? `Recorded ${txs.length} ledger transactions this season. Insufficient multi-season farmer records for live ML forecasting; carrying forward verified plot structures as a draft for confirmation.`
        : 'No prior season transactions recorded yet.',
    suggestedPlots: plots.map((p) => {
      const prevAlloc = plannedAllocs.find((a) => a.plot_id === p.id);
      return {
        plotId: p.id,
        plotName: p.plot_name,
        acres: Number(p.normalized_acres),
        arrangement: p.cultivation_arrangement,
        suggestedCrop: prevAlloc?.crop_name_en || null,
        requiresConfirmationNote: 'Confirm whether lease/arrangement, water availability, and crop choice remain unchanged for next season.'
      };
    })
  };

  await db.query(
    `INSERT INTO season_reviews
      (user_id, farm_id, season, crop_year, plan_version_id, report_snapshot_json, impact_summary_json, next_season_draft_json, farmer_confirmed_next_season)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       plan_version_id = VALUES(plan_version_id),
       report_snapshot_json = VALUES(report_snapshot_json),
       impact_summary_json = VALUES(impact_summary_json),
       next_season_draft_json = VALUES(next_season_draft_json),
       farmer_confirmed_next_season = VALUES(farmer_confirmed_next_season)`,
    [
      userId,
      farm.id,
      season,
      cropYear,
      plan?.current_version_id || null,
      JSON.stringify(reportSnapshot),
      JSON.stringify(impactSummary),
      JSON.stringify(nextSeasonDraft),
      confirmNextSeason ? 1 : 0
    ]
  );

  if (confirmNextSeason) {
    await recordAuditEvent(db, {
      userId,
      actorUserId: userId,
      entityType: 'season_review',
      entityId: `${season}-${cropYear}`,
      action: 'confirm_next_season_draft',
      summary: `Farmer confirmed next-season carry-forward draft from ${season} ${cropYear}`,
      dataOrigin: 'farmer_reported'
    });
  }

  return getHarvestMarketReviewData(db, userId, env);
}
