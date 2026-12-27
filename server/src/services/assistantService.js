import { formatInrFromPaise, sumPaise } from '../utils/money.js';

/**
 * Contextual farmer assistant:
 * 1. Always executes deterministic, strictly user-scoped MySQL queries first.
 * 2. When GROQ_API_KEY is configured, optionally formats/explains ONLY those grounded facts
 *    in the farmer's chosen language without inventing agronomy, dosages, prices, or eligibility.
 * 3. Falls back cleanly to deterministic response if no key is configured or Groq errors.
 */
export async function answerFarmerQuestion(db, userId, { question, language = null, env = null, fetchImpl = fetch }) {
  const q = (question || '').trim();
  const lower = q.toLowerCase();

  const userRows = await db.query('SELECT preferred_language FROM users WHERE id = ? LIMIT 1', [userId]);
  const targetLang = language || userRows[0]?.preferred_language || 'mr';

  const plots = await db.query('SELECT id, plot_name, normalized_acres, cultivation_arrangement FROM plots WHERE user_id = ? AND is_archived = 0', [userId]);
  const operations = await db.query(
    `SELECT fo.operation_type, fo.status, fo.crop_name, fo.planned_date, fo.occurred_at, fo.quantity_value, fo.quantity_unit, fo.cost_paise, p.plot_name
     FROM farm_operations fo LEFT JOIN plots p ON p.id = fo.plot_id
     WHERE fo.user_id = ? ORDER BY COALESCE(fo.planned_date, fo.occurred_at) DESC`,
    [userId]
  );
  const transactions = await db.query(
    `SELECT lt.plot_id, lt.tx_direction, lt.category, lt.amount_paise, lt.paid_paise, lt.outstanding_paise, lt.data_origin, p.plot_name
     FROM ledger_transactions lt LEFT JOIN plots p ON p.id = lt.plot_id
     WHERE lt.user_id = ? AND lt.is_voided = 0`,
    [userId]
  );
  const plans = await db.query(
    'SELECT id, plan_title, season, status FROM farm_plans WHERE user_id = ? ORDER BY updated_at DESC',
    [userId]
  );
  const impacts = await db.query(
    'SELECT what_changed, why_it_matters, reliability_label FROM plan_weather_impacts WHERE user_id = ? ORDER BY created_at DESC LIMIT 5',
    [userId]
  );

  const facts = [];
  let deterministicAnswer = '';

  if (/spent|spend|cost|expense|खर्च|कितना|किती/i.test(lower)) {
    const matchedPlot = plots.find((p) => lower.includes(p.plot_name.toLowerCase()));
    const targetTxs = matchedPlot
      ? transactions.filter((t) => t.plot_id === matchedPlot.id && (t.tx_direction === 'expense' || t.tx_direction === 'deduction'))
      : transactions.filter((t) => t.tx_direction === 'expense' || t.tx_direction === 'deduction');

    const totalPaise = sumPaise(targetTxs.map((t) => Number(t.amount_paise)));
    const hasDemo = targetTxs.some((t) => t.data_origin === 'demo_synthetic');

    deterministicAnswer = matchedPlot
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
      deterministicAnswer = 'No planned, due, or delayed operations matched in your farm diary.';
    } else {
      deterministicAnswer = `Found ${filtered.length} pending/due operation(s): ${filtered.slice(0, 4).map((o) => `${o.operation_type} on ${o.plot_name || 'farm'} (${o.status})`).join('; ')}.`;
    }
    facts.push({
      type: 'farmer_and_plan_operations',
      detail: `Checked ${operations.length} operation records belonging exclusively to your account.`
    });
  } else if (/change|approved|plan|alert|weather|हवामान|बदल/i.test(lower)) {
    const approved = plans.find((p) => p.status === 'approved');
    if (!impacts.length) {
      deterministicAnswer = approved
        ? `Your latest approved plan is "${approved.plan_title}" (${approved.season}). No new weather or resource alerts have flagged changes since approval.`
        : 'No approved plan or weather impact changes recorded yet.';
    } else {
      deterministicAnswer = `Since approval, ${impacts.length} recent weather/resource update(s) were logged: ${impacts[0].what_changed} (${impacts[0].why_it_matters})`;
    }
    facts.push({
      type: 'plan_and_weather_provenance',
      detail: impacts[0]?.reliability_label || 'Farmer plan records'
    });
  } else {
    const totalSpent = sumPaise(
      transactions.filter((t) => t.tx_direction === 'expense').map((t) => Number(t.amount_paise))
    );
    deterministicAnswer = `Your farm currently has ${plots.length} active plot(s), ${plans.length} saved plan(s), ${operations.length} diary event(s), and ${formatInrFromPaise(totalSpent)} in recorded expenses.`;
    facts.push({
      type: 'account_summary',
      detail: 'Scoped strictly to your signed-in farmer ID.'
    });
  }

  let finalAnswer = deterministicAnswer;
  let assistantMode = 'deterministic_only';

  let assistantNote = null;
  const groqKey = env?.integrations?.groqApiKey;
  const model = env?.integrations?.groqTextModel || 'llama-3.3-70b-versatile';
  if (groqKey && q) {
    try {
      const langName = targetLang === 'mr' ? 'Marathi' : targetLang === 'hi' ? 'Hindi' : 'English';
      const groundedPayload = {
        farmerPlots: plots.map((p) => ({ name: p.plot_name, acres: Number(p.normalized_acres), arrangement: p.cultivation_arrangement })),
        deterministicFinding: deterministicAnswer,
        pendingOperations: operations.filter((o) => o.status === 'due' || o.status === 'planned' || o.status === 'delayed').slice(0, 5),
        recentPlans: plans.slice(0, 3),
        recentAlerts: impacts.slice(0, 3)
      };

      const callGroqChat = (targetModel) =>
        fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`
          },
          body: JSON.stringify({
            model: targetModel,
            temperature: 0.2,
            max_tokens: 260,
            messages: [
              {
                role: 'system',
                content:
                  `You are K.R.U.S.H.I, a farmer-friendly assistant. Answer in clear, simple ${langName} using ONLY the provided grounded JSON records for this authenticated farmer. Never invent numbers, crop suitability, chemical dosages, market prices, or government scheme approvals. If something is missing in the JSON, state it is unknown/not recorded.`
              },
              {
                role: 'user',
                content: `Question: ${q}\n\nGrounded Farm Facts:\n${JSON.stringify(groundedPayload)}`
              }
            ]
          })
        });

      let usedModel = model;
      let res = await callGroqChat(usedModel);
      if (!res.ok && (res.status === 400 || res.status === 404)) {
        let availableModels = [];
        try {
          const modelsRes = await fetchImpl('https://api.groq.com/openai/v1/models', {
            headers: { Authorization: `Bearer ${groqKey}` }
          });
          if (modelsRes.ok) {
            const modelsJson = await modelsRes.json();
            availableModels = (modelsJson?.data || [])
              .filter((m) => m?.id && !/whisper|guard|orpheus|tts|embed|moderation/i.test(m.id))
              .map((m) => m.id);
          }
        } catch (_mErr) {
          // Ignore models discovery errors
        }
        const candidates = [
          ...new Set(['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', ...availableModels])
        ].filter((c) => c !== usedModel);

        for (const candidate of candidates.slice(0, 4)) {
          usedModel = candidate;
          res = await callGroqChat(usedModel);
          if (res.ok) break;
        }
      }

      if (res.ok) {
        const json = await res.json();
        const text = json?.choices?.[0]?.message?.content?.trim();
        if (text) {
          finalAnswer = text;
          assistantMode = 'deterministic_plus_groq_grounded';
          assistantNote = `Groq (${usedModel})`;
        }
      } else {
        const errText = await res.text().catch(() => '');
        assistantNote = `Groq chat fallback (${res.status} on ${usedModel}): ${errText.slice(0, 140)}`;
      }
    } catch (err) {
      assistantNote = `Groq chat fallback (${err.message})`;
    }
  }

  return {
    question: q,
    answer: finalAnswer,
    deterministicAnswer,
    assistantMode,
    assistantNote,
    provenanceFacts: facts,
    limitations: 'Grounded strictly in your saved farm records; no chemical dosage, yield guarantee, or scheme eligibility claim is generated.'
  };
}
