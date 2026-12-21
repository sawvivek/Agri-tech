import { AppError } from '../utils/errors.js';
import { rupeesToPaise, sumPaise } from '../utils/money.js';
import { optionalString, requireNonEmptyString, validateEnum, validateOptionalNumber, validatePositiveInt } from '../utils/validation.js';
import { recordAuditEvent } from './auditService.js';

export const ALLOWED_OP_TYPES = new Set([
  'sowing', 'irrigation', 'weeding', 'fertiliser', 'spraying',
  'labour', 'machinery', 'inspection', 'crop_health', 'harvesting', 'other'
]);
export const ALLOWED_OP_STATUS = new Set(['planned', 'due', 'completed', 'delayed', 'cancelled']);
export const ALLOWED_LEDGER_CATEGORIES = new Set([
  'seeds', 'fertiliser', 'pesticides', 'labour', 'machinery',
  'irrigation', 'transport', 'storage', 'harvesting', 'sale_proceeds', 'other'
]);
export const ALLOWED_DIRECTIONS = new Set(['expense', 'income', 'advance', 'deduction']);

export function computeLedgerSummary(transactions = [], plannedEstimatePaise = null) {
  const active = transactions.filter((tx) => !tx.is_voided);
  const spentSoFarPaise = sumPaise(
    active.filter((tx) => tx.tx_direction === 'expense' || tx.tx_direction === 'deduction').map((tx) => Number(tx.amount_paise))
  );
  const incomeReceivedPaise = sumPaise(
    active.filter((tx) => tx.tx_direction === 'income' || tx.tx_direction === 'advance').map((tx) => Number(tx.paid_paise || 0))
  );
  const outstandingIncomePaise = sumPaise(
    active.filter((tx) => tx.tx_direction === 'income').map((tx) => Number(tx.outstanding_paise || 0))
  );
  const outstandingPayablePaise = sumPaise(
    active.filter((tx) => tx.tx_direction === 'expense').map((tx) => Number(tx.outstanding_paise || 0))
  );

  const byPlot = {};
  for (const tx of active) {
    const key = tx.plot_name || 'Unallocated / Farm-wide';
    if (!byPlot[key]) byPlot[key] = { expensePaise: 0, incomePaise: 0 };
    if (tx.tx_direction === 'expense' || tx.tx_direction === 'deduction') {
      byPlot[key].expensePaise += Number(tx.amount_paise);
    } else {
      byPlot[key].incomePaise += Number(tx.paid_paise || tx.amount_paise);
    }
  }

  return {
    transactionCount: active.length,
    spentSoFarPaise,
    plannedEstimatePaise,
    estimatedRemainingCostPaise:
      plannedEstimatePaise !== null && plannedEstimatePaise !== undefined
        ? Number(plannedEstimatePaise) - spentSoFarPaise
        : null,
    incomeReceivedPaise,
    outstandingIncomePaise,
    outstandingPayablePaise,
    netRecordedPositionPaise: incomeReceivedPaise - spentSoFarPaise,
    byPlot
  };
}

export async function getOperationsAndLedger(db, userId) {
  const operations = await db.query(
    `SELECT fo.*, p.plot_name
     FROM farm_operations fo
     LEFT JOIN plots p ON p.id = fo.plot_id
     WHERE fo.user_id = ?
     ORDER BY COALESCE(fo.occurred_at, fo.planned_date) DESC, fo.id DESC
     LIMIT 100`,
    [userId]
  );

  const cropHealth = await db.query(
    `SELECT cho.*, p.plot_name, sr.organization AS advisory_org
     FROM crop_health_observations cho
     INNER JOIN plots p ON p.id = cho.plot_id
     LEFT JOIN source_registry sr ON sr.id = cho.advisory_source_id
     WHERE cho.user_id = ?
     ORDER BY cho.observed_at DESC, cho.id DESC
     LIMIT 50`,
    [userId]
  );

  const transactions = await db.query(
    `SELECT lt.*, p.plot_name
     FROM ledger_transactions lt
     LEFT JOIN plots p ON p.id = lt.plot_id
     WHERE lt.user_id = ?
     ORDER BY lt.tx_date DESC, lt.id DESC
     LIMIT 150`,
    [userId]
  );

  const plans = await db.query(
    `SELECT pv.estimated_cost_min_paise
     FROM farm_plans fp
     INNER JOIN plan_versions pv ON pv.id = fp.current_version_id
     WHERE fp.user_id = ? AND fp.status = 'approved'
     ORDER BY fp.updated_at DESC LIMIT 1`,
    [userId]
  );
  const plannedEstimatePaise = plans[0]?.estimated_cost_min_paise ?? null;

  return {
    operations,
    cropHealth,
    transactions,
    ledgerSummary: computeLedgerSummary(transactions, plannedEstimatePaise)
  };
}

export async function createOperationAndOptionalLedger(db, userId, payload) {
  const operationType = validateEnum(payload.operationType, ALLOWED_OP_TYPES, 'operationType');
  const status = validateEnum(payload.status || 'completed', ALLOWED_OP_STATUS, 'status');

  const farms = await db.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  if (!farms.length) throw new AppError(400, 'NO_FARM', 'Create a farm before logging operations.');
  const farmId = farms[0].id;

  if (payload.plotId) {
    const validPlotId = validatePositiveInt(payload.plotId, 'plotId');
    const plotCheck = await db.query('SELECT id FROM plots WHERE id = ? AND user_id = ?', [validPlotId, userId]);
    if (!plotCheck.length) throw new AppError(403, 'FORBIDDEN', 'Plot does not belong to your farm.');
  }

  const costPaise = payload.costRupees !== undefined && payload.costRupees !== null && payload.costRupees !== ''
    ? rupeesToPaise(payload.costRupees)
    : (payload.costPaise !== undefined && payload.costPaise !== null ? Number(payload.costPaise) : null);

  const qtyVal = validateOptionalNumber(payload.quantityValue, 'quantityValue', { min: 0, max: 1000000 });
  const qtyOrigin = validateEnum(
    payload.quantityOrigin || (qtyVal !== null ? 'farmer_reported' : 'unknown'),
    new Set(['measured', 'estimated', 'farmer_reported', 'unknown', 'demo_synthetic']),
    'quantityOrigin'
  );
  const dataOrigin = payload.dataOrigin === 'demo_synthetic' ? 'demo_synthetic' : 'farmer_reported';
  const occurredAt = payload.occurredAt || new Date().toISOString().slice(0, 19).replace('T', ' ');

  return db.withTransaction(async (txDb) => {
    const opRes = await txDb.query(
      `INSERT INTO farm_operations
        (user_id, farm_id, plot_id, season, crop_name, operation_type, status, planned_date, occurred_at,
         quantity_value, quantity_unit, quantity_origin, cost_paise, notes, attachment_path, voice_transcript, voice_language, data_origin)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        farmId,
        payload.plotId || null,
        payload.season || null,
        optionalString(payload.cropName, 120),
        operationType,
        status,
        payload.plannedDate || null,
        status === 'planned' ? null : occurredAt,
        qtyVal,
        optionalString(payload.quantityUnit, 40),
        qtyOrigin,
        costPaise,
        optionalString(payload.notes, 1000),
        optionalString(payload.attachmentPath, 255),
        optionalString(payload.voiceTranscript, 1000),
        optionalString(payload.voiceLanguage, 16),
        dataOrigin
      ]
    );
    const operationId = opRes.insertId;

    if (costPaise !== null && costPaise > 0) {
      const cat = ALLOWED_LEDGER_CATEGORIES.has(payload.ledgerCategory)
        ? payload.ledgerCategory
        : (operationType === 'fertiliser' ? 'fertiliser' : operationType === 'irrigation' ? 'irrigation' : operationType === 'spraying' ? 'pesticides' : operationType === 'labour' ? 'labour' : 'other');

      await txDb.query(
        `INSERT INTO ledger_transactions
          (user_id, farm_id, plot_id, operation_id, season, crop_name, tx_direction, category,
           amount_paise, paid_paise, outstanding_paise, tx_date, notes, data_origin)
         VALUES (?, ?, ?, ?, ?, ?, 'expense', ?, ?, ?, 0, ?, ?, ?)`,
        [
          userId,
          farmId,
          payload.plotId || null,
          operationId,
          payload.season || null,
          optionalString(payload.cropName, 120),
          cat,
          costPaise,
          costPaise,
          (occurredAt || new Date().toISOString()).slice(0, 10),
          optionalString(payload.notes, 500) || `${operationType} expense`,
          dataOrigin
        ]
      );
    }

    await recordAuditEvent(txDb, {
      userId,
      actorUserId: userId,
      entityType: 'farm_operation',
      entityId: operationId,
      action: 'create_operation',
      summary: `Recorded ${operationType} (${status})`,
      dataOrigin
    });

    return getOperationsAndLedger(txDb, userId);
  });
}

export async function createLedgerTransaction(db, userId, payload) {
  const txDirection = validateEnum(payload.txDirection || 'expense', ALLOWED_DIRECTIONS, 'txDirection');
  const category = validateEnum(payload.category || 'other', ALLOWED_LEDGER_CATEGORIES, 'category');
  const amountPaise = payload.amountPaise !== undefined ? Number(payload.amountPaise) : rupeesToPaise(payload.amountRupees);
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new AppError(400, 'INVALID_AMOUNT', 'Transaction amount must be greater than ₹0.');
  }
  const paidPaise = payload.paidRupees !== undefined && payload.paidRupees !== ''
    ? rupeesToPaise(payload.paidRupees)
    : (payload.paidPaise !== undefined ? Number(payload.paidPaise) : amountPaise);
  const outstandingPaise = Math.max(0, amountPaise - paidPaise);

  const farms = await db.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  if (!farms.length) throw new AppError(400, 'NO_FARM', 'Create a farm before recording transactions.');
  const farmId = farms[0].id;

  if (payload.plotId) {
    const validPlotId = validatePositiveInt(payload.plotId, 'plotId');
    const plotCheck = await db.query('SELECT id FROM plots WHERE id = ? AND user_id = ?', [validPlotId, userId]);
    if (!plotCheck.length) throw new AppError(403, 'FORBIDDEN', 'Plot does not belong to your farm.');
  }

  const txDate = payload.txDate || new Date().toISOString().slice(0, 10);
  const res = await db.query(
    `INSERT INTO ledger_transactions
      (user_id, farm_id, plot_id, season, crop_name, tx_direction, category, amount_paise, paid_paise, outstanding_paise,
       tx_date, counterparty, receipt_path, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      farmId,
      payload.plotId || null,
      payload.season || null,
      optionalString(payload.cropName, 120),
      txDirection,
      category,
      amountPaise,
      paidPaise,
      outstandingPaise,
      txDate,
      optionalString(payload.counterparty, 160),
      optionalString(payload.receiptPath, 255),
      optionalString(payload.notes, 500),
      payload.dataOrigin === 'demo_synthetic' ? 'demo_synthetic' : 'farmer_reported'
    ]
  );

  await recordAuditEvent(db, {
    userId,
    actorUserId: userId,
    entityType: 'ledger_transaction',
    entityId: res.insertId,
    action: 'create_transaction',
    summary: `Recorded ${txDirection} ₹${(amountPaise / 100).toFixed(2)} (${category})`,
    dataOrigin: payload.dataOrigin === 'demo_synthetic' ? 'demo_synthetic' : 'farmer_reported'
  });

  return getOperationsAndLedger(db, userId);
}

export async function updateLedgerTransaction(db, userId, txId, payload) {
  const existing = await db.query('SELECT * FROM ledger_transactions WHERE id = ? AND user_id = ? LIMIT 1', [txId, userId]);
  if (!existing.length) throw new AppError(404, 'NOT_FOUND', 'Transaction not found.');
  const prev = existing[0];

  const amountPaise = payload.amountRupees !== undefined ? rupeesToPaise(payload.amountRupees) : Number(prev.amount_paise);
  const paidPaise = payload.paidRupees !== undefined ? rupeesToPaise(payload.paidRupees) : Number(prev.paid_paise);
  const outstandingPaise = Math.max(0, amountPaise - paidPaise);
  const isVoided = payload.voidTransaction === true ? 1 : prev.is_voided;

  await db.query(
    `UPDATE ledger_transactions
     SET amount_paise = ?, paid_paise = ?, outstanding_paise = ?, notes = ?, is_voided = ?
     WHERE id = ? AND user_id = ?`,
    [amountPaise, paidPaise, outstandingPaise, payload.notes !== undefined ? optionalString(payload.notes, 500) : prev.notes, isVoided, txId, userId]
  );

  await recordAuditEvent(db, {
    userId,
    actorUserId: userId,
    entityType: 'ledger_transaction',
    entityId: txId,
    action: isVoided ? 'void_transaction' : 'edit_transaction',
    summary: `Updated ledger transaction #${txId}`,
    before: { amount_paise: prev.amount_paise, is_voided: prev.is_voided },
    after: { amount_paise: amountPaise, is_voided: isVoided },
    dataOrigin: 'farmer_reported'
  });

  return getOperationsAndLedger(db, userId);
}

export async function createCropHealthObservation(db, userId, payload) {
  const plotId = validatePositiveInt(payload.plotId, 'plotId');
  const plots = await db.query('SELECT * FROM plots WHERE id = ? AND user_id = ? AND is_archived = 0 LIMIT 1', [plotId, userId]);
  if (!plots.length) throw new AppError(403, 'FORBIDDEN', 'Plot does not belong to your farm.');
  const plot = plots[0];

  const cropName = requireNonEmptyString(payload.cropName, 'cropName', 120);
  const symptomText = requireNonEmptyString(payload.symptomText, 'symptomText', 1000);
  const severity = validateEnum(payload.observedSeverity || 'unknown', new Set(['mild', 'moderate', 'severe', 'unknown']), 'observedSeverity');

  // Safe, source-grounded guidance: NEVER fabricate a disease diagnosis or chemical dosage!
  const safeGuidance =
    'Observation logged (not an automated disease diagnosis). Next safe steps: inspect underside of leaves across 5-10 plants, take clear daylight photos, check field moisture/drainage, and consult your local Krishi Vigyan Kendra (KVK Latur / nearest KVK) or Maharashtra Agriculture Officer before applying any chemical spray.';

  const res = await db.query(
    `INSERT INTO crop_health_observations
      (user_id, farm_id, plot_id, crop_name, crop_stage, symptom_text, observed_severity, observed_at,
       photo_path, advisory_guidance, guidance_status, notes, data_origin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'safe_next_steps_only', ?, ?)`,
    [
      userId,
      plot.farm_id,
      plot.id,
      cropName,
      optionalString(payload.cropStage, 120),
      symptomText,
      severity,
      payload.observedAt || new Date().toISOString().slice(0, 19).replace('T', ' '),
      optionalString(payload.photoPath, 255),
      safeGuidance,
      optionalString(payload.notes, 500),
      payload.dataOrigin === 'demo_synthetic' ? 'demo_synthetic' : 'farmer_reported'
    ]
  );

  await recordAuditEvent(db, {
    userId,
    actorUserId: userId,
    entityType: 'crop_health',
    entityId: res.insertId,
    action: 'record_crop_health',
    summary: `Recorded farmer-observed symptom on ${plot.plot_name} (${cropName}, severity=${severity})`,
    dataOrigin: 'farmer_reported'
  });

  return getOperationsAndLedger(db, userId);
}
