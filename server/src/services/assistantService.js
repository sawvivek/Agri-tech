import { formatInrFromPaise, sumPaise } from '../utils/money.js';

/**
 * Deterministic, strictly user-scoped contextual farmer assistant.
 * Reads ONLY the authenticated user's own MySQL farm records and verified source registry.
 * Distinguishes calculated values, farmer-reported facts, verified sources, and demo synthetic records.
 */
export async function answerFarmerQuestion(db, userId, { question }) {
  const q = (question || '').trim();
  const lower = q.toLowerCase();

  const plots = await db.query('SELECT * FROM plots WHERE user_id = ? AND is_archived = 0', [userId]);
  const operations = await db.query(
    `SELECT fo.*, p.plot_name
     FROM farm_operations fo LEFT JOIN plots p ON p.id = fo.plot_id
     WHERE fo.user_id = ? ORDER BY COALESCE(fo.planned_date, fo.occurred_at) DESC`,
    [userId]
  );
  const transactions = await db.query(
    `SELECT lt.*, p.plot_name
     FROM ledger_transactions lt LEFT JOIN plots p ON p.id = lt.plot_id
     WHERE lt.user_id = ? AND lt.is_voided = 0`,
    [userId]
  );
  const plans = await db.query(
    'SELECT * FROM farm_plans WHERE user_id = ? ORDER BY updated_at DESC',
    [userId]
  );
  const impacts = await db.query(
    'SELECT * FROM plan_weather_impacts WHERE user_id = ? ORDER BY created_at DESC LIMIT 5',
    [userId]
  );

  const facts = [];
  let answer = '';

  if (/spent|spend|cost|expense|खर्च|कितना|किती/i.test(lower)) {
    const matchedPlot = plots.find((p) => lower.includes(p.plot_name.toLowerCase()));
    const targetTxs = matchedPlot
      ? transactions.filter((t) => t.plot_id === matchedPlot.id && (t.tx_direction === 'expense' || t.tx_direction === 'deduction'))
      : transactions.filter((t) => t.tx_direction === 'expense' || t.tx_direction === 'deduction');

    const totalPaise = sumPaise(targetTxs.map((t) => Number(t.amount_paise)));
    const hasDemo = targetTxs.some((t) => t.data_origin === 'demo_synthetic');

    answer = matchedPlot
      ? `Recorded expenditure on ${matchedPlot.plot_name}: ${formatInrFromPaise(totalPaise)} across ${targetTxs.length} non-voided transaction(s).`
      : `Total recorded farm expenditure: ${formatInrFromPaise(totalPaise)} across ${targetTxs.length} transaction(s).`;

    facts.push({
      type: hasDemo ? 'demo_synthetic_and_calculated' : 'calculated_from_farmer_ledger',
      detail: `Summed ${targetTxs.length} ledger rows using exact paise arithmetic.`
    });
  } else if (/pending|work|due|soybean|सोयाबीन|काम|बाकी/i.test(lower)) {
    const pendingOps = operations.filter((op) => op.status === 'planned' || op.status === 'due' || op.status === 'delayed');
    const filtered = /soybean|सोयाबीन/i.test(lower)
      ? pendingOps.filter((op) => /soybean/i.test(op.crop_name || ''))
      : pendingOps;

    if (!filtered.length) {
      answer = 'No planned, due, or delayed operations matched in your farm diary.';
    } else {
      answer = `Found ${filtered.length} pending/due operation(s): ${filtered.slice(0, 4).map((o) => `${o.operation_type} on ${o.plot_name || 'farm'} (${o.status})`).join('; ')}.`;
    }
    facts.push({
      type: 'farmer_and_plan_operations',
      detail: `Checked ${operations.length} operation records belonging exclusively to your account.`
    });
  } else if (/change|approved|plan|alert|weather|हवामान|बदल/i.test(lower)) {
    const approved = plans.find((p) => p.status === 'approved');
    if (!impacts.length) {
      answer = approved
        ? `Your latest approved plan is "${approved.plan_title}" (${approved.season}). No new weather or resource alerts have flagged changes since approval.`
        : 'No approved plan or weather impact changes recorded yet.';
    } else {
      answer = `Since approval, ${impacts.length} recent weather/resource update(s) were logged: ${impacts[0].what_changed} (${impacts[0].why_it_matters})`;
    }
    facts.push({
      type: 'plan_and_weather_provenance',
      detail: impacts[0]?.reliability_label || 'Farmer plan records'
    });
  } else {
    const totalSpent = sumPaise(
      transactions.filter((t) => t.tx_direction === 'expense').map((t) => Number(t.amount_paise))
    );
    answer = `Your farm currently has ${plots.length} active plot(s), ${plans.length} saved plan(s), ${operations.length} diary event(s), and ${formatInrFromPaise(totalSpent)} in recorded expenses.`;
    facts.push({
      type: 'account_summary',
      detail: 'Scoped strictly to your signed-in farmer ID.'
    });
  }

  return {
    question: q,
    answer,
    provenanceFacts: facts,
    limitations: 'Deterministic query over your saved records; no chemical dosage or market guarantees are generated.'
  };
}
