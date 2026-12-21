import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  BookOpenCheck,
  Scale,
  Plus,
  SearchCheck,
  Info
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { CropVisualChip } from '../components/CropVisualChip.jsx';

function formatInr(paise) {
  if (paise === null || paise === undefined) return 'Not enough data';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(paise) / 100);
}

function statusBadgeVariant(status) {
  if (status === 'verified_feasible' || status === 'verified') return 'favourable';
  if (status === 'conditional') return 'attention';
  if (status === 'illustrative_demo') return 'warning';
  return 'danger';
}

export function CropPlannerPage() {
  const { t, i18n } = useTranslation();
  const [catalogue, setCatalogue] = useState({ crops: [], rules: [], sources: [] });
  const [plansData, setPlansData] = useState({ plans: [], approvals: [] });
  const [farmProfile, setFarmProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Proposal evaluator
  const [evalPlotId, setEvalPlotId] = useState('');
  const [evalSeason, setEvalSeason] = useState('Kharif');
  const [evalCropId, setEvalCropId] = useState('');
  const [evalCustomCrop, setEvalCustomCrop] = useState('');
  const [evalResult, setEvalResult] = useState(null);

  // Create draft plan builder
  const [showBuilder, setShowBuilder] = useState(false);
  const [planTitle, setPlanTitle] = useState('My Kharif Draft Plan');
  const [planSeason, setPlanSeason] = useState('Kharif');
  const [planObjective, setPlanObjective] = useState('balance_risk_return');
  const [allocRows, setAllocRows] = useState([]);

  const [showSources, setShowSources] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [catRes, plansRes, farmRes] = await Promise.all([
        apiRequest('/api/planner/catalogue'),
        apiRequest('/api/planner/plans'),
        apiRequest('/api/farm/profile')
      ]);
      setCatalogue(catRes);
      setPlansData(plansRes);
      setFarmProfile(farmRes);
      if (farmRes?.plots?.length) {
        setEvalPlotId(String(farmRes.plots[0].id));
        setAllocRows(
          farmRes.plots.map((p) => ({
            plotId: p.id,
            plotName: p.plot_name,
            maxAcres: Number(p.normalized_acres),
            cropId: catRes.crops[0]?.id ? String(catRes.crops[0].id) : '',
            allocatedAcres: String(Number(p.normalized_acres)),
            inputCostRs: '',
            labourCostRs: ''
          }))
        );
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const cropDisplayName = (crop) => {
    if (!crop) return '';
    if (i18n.language === 'mr') return crop.name_mr || crop.name_en;
    if (i18n.language === 'hi') return crop.name_hi || crop.name_en;
    return crop.name_en;
  };

  const handleEvaluateProposal = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await apiRequest('/api/planner/evaluate-proposal', {
        method: 'POST',
        body: {
          plotId: Number(evalPlotId),
          season: evalSeason,
          cropId: evalCropId ? Number(evalCropId) : null,
          customCropName: evalCustomCrop || null
        }
      });
      setEvalResult(res);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const allocations = allocRows
        .filter((r) => Number(r.allocatedAcres) > 0)
        .map((r) => ({
          plotId: r.plotId,
          cropId: r.cropId ? Number(r.cropId) : null,
          allocatedAcres: Number(r.allocatedAcres),
          inputCostPaise: r.inputCostRs !== '' ? Math.round(Number(r.inputCostRs) * 100) : null,
          labourCostPaise: r.labourCostRs !== '' ? Math.round(Number(r.labourCostRs) * 100) : null,
          costOrigin: r.inputCostRs !== '' || r.labourCostRs !== '' ? 'farmer_entered' : 'not_enough_data'
        }));

      const res = await apiRequest('/api/planner/plans', {
        method: 'POST',
        body: {
          planTitle,
          season: planSeason,
          cropYear: '2026-27',
          objective: planObjective,
          allocations
        }
      });
      setPlansData({ plans: res.plans || [], approvals: res.approvals || [] });
      setShowBuilder(false);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleApprove = async (planId, versionId) => {
    setErrorMsg('');
    try {
      const res = await apiRequest(`/api/planner/plans/${planId}/versions/${versionId}/approve`, {
        method: 'POST',
        body: { decisionReason: 'Farmer reviewed allocations, sources, and uncertainties before approving.' }
      });
      setPlansData(res);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-inkMuted">{t('app.loading')}</div>;
  }

  const plots = farmProfile?.plots || [];

  return (
    <div className="space-y-6">
      <section className="p-5 rounded-2xl bg-card border border-borderLine card-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{t('nav.planner')}</h1>
          <p className="text-sm text-inkMuted">{t('planner.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowSources((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-borderLine bg-surface text-sm font-semibold"
          >
            <BookOpenCheck className="w-4 h-4 text-brand" />
            <span>{t('planner.sourcesBtn')} ({catalogue.rules.length})</span>
          </button>
          {plots.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBuilder((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold"
            >
              <Plus className="w-4 h-4" />
              <span>{t('planner.newDraftBtn')}</span>
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm">
          {errorMsg}
        </div>
      )}

      {plots.length === 0 && (
        <div className="p-6 rounded-2xl bg-card border border-borderLine text-center space-y-3">
          <p className="text-sm text-inkMuted">Add at least one plot in your farm profile before planning crops.</p>
          <Link to="/onboarding" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold">
            <span>{t('dashboard.startOnboarding')}</span>
          </Link>
        </div>
      )}

      {showSources && (
        <section className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <h2 className="font-bold text-base">Source Registry &amp; Regional Rules</h2>
          <p className="text-xs text-inkMuted">
            Only rules marked <strong>verified</strong> can generate a verified regional feasibility recommendation. Sample/illustrative rules are kept visibly separate.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {catalogue.rules.map((rule) => (
              <div key={rule.id} className="p-3.5 rounded-xl bg-surface border border-borderLine card-interactive space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CropVisualChip name={cropDisplayName(rule)} size="sm" />
                    <span className="font-semibold text-inkMuted">({rule.season})</span>
                  </div>
                  <StatusBadge variant={statusBadgeVariant(rule.rule_status)} label={rule.rule_status} />
                </div>
                <p className="text-inkMuted">
                  <strong>District/Zone:</strong> {rule.district || rule.state} — {rule.agro_zone}
                </p>
                {rule.variety && <p className="text-inkMuted"><strong>Varieties:</strong> {rule.variety}</p>}
                {rule.sowing_window && <p className="text-inkMuted"><strong>Sowing:</strong> {rule.sowing_window}</p>}
                {rule.harvest_window && <p className="text-inkMuted"><strong>Harvest:</strong> {rule.harvest_window}</p>}
                <p className="text-inkMuted">
                  <strong>Source:</strong> {rule.source_organization || 'Not verified'} ({rule.publication_date || 'N/A'})
                </p>
                {rule.limitations && <p className="text-inkMuted italic">Limitation: {rule.limitations}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Independent Farmer Proposal Evaluator */}
      {plots.length > 0 && (
        <section className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-4">
          <h2 className="font-bold text-base flex items-center gap-2">
            <SearchCheck className="w-5 h-5 text-brand" aria-hidden="true" />
            <span>{t('planner.evalTitle')}</span>
          </h2>
          <form onSubmit={handleEvaluateProposal} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label htmlFor="eval-plot" className="block text-xs font-semibold mb-1">Plot</label>
              <select
                id="eval-plot"
                value={evalPlotId}
                onChange={(e) => setEvalPlotId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
              >
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>{p.plot_name} ({Number(p.normalized_acres)} ac)</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="eval-season" className="block text-xs font-semibold mb-1">Season</label>
              <select
                id="eval-season"
                value={evalSeason}
                onChange={(e) => setEvalSeason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
              >
                <option value="Kharif">Kharif</option>
                <option value="Rabi">Rabi</option>
                <option value="Summer">Summer</option>
              </select>
            </div>
            <div>
              <label htmlFor="eval-crop" className="block text-xs font-semibold mb-1">Registry crop (or leave blank for custom)</label>
              <select
                id="eval-crop"
                value={evalCropId}
                onChange={(e) => setEvalCropId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
              >
                <option value="">-- Custom crop name --</option>
                {catalogue.crops.map((c) => (
                  <option key={c.id} value={c.id}>{cropDisplayName(c)}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="eval-custom" className="block text-xs font-semibold mb-1">Custom crop name</label>
              <input
                id="eval-custom"
                type="text"
                value={evalCustomCrop}
                onChange={(e) => setEvalCustomCrop(e.target.value)}
                placeholder="e.g., Strawberry, Cotton"
                disabled={Boolean(evalCropId)}
                className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm disabled:opacity-50"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-bold">
                Evaluate Proposal Honestly
              </button>
            </div>
          </form>

          {evalResult && (
            <div className="p-4 rounded-xl bg-surface border border-borderLine space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge variant={statusBadgeVariant(evalResult.feasibilityStatus)} label={evalResult.feasibilityStatus.replace('_', ' ')} />
                <span className="text-xs text-inkMuted">{evalResult.sourceNote}</span>
              </div>
              <p>{evalResult.explanation}</p>
              {evalResult.missingInputs?.length > 0 && (
                <p className="text-xs text-inkMuted">
                  <strong>Missing inputs:</strong> {evalResult.missingInputs.join('; ')}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* New Draft Plan Builder */}
      {showBuilder && plots.length > 0 && (
        <form onSubmit={handleCreatePlan} className="p-5 rounded-2xl bg-card border-2 border-brand space-y-4">
          <h2 className="font-bold text-lg">Build &amp; Save Draft Season Plan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="Plan title"
              className="px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            />
            <select
              value={planSeason}
              onChange={(e) => setPlanSeason(e.target.value)}
              className="px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            >
              <option value="Kharif">Kharif</option>
              <option value="Rabi">Rabi</option>
              <option value="Summer">Summer</option>
            </select>
            <select
              value={planObjective}
              onChange={(e) => setPlanObjective(e.target.value)}
              className="px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            >
              <option value="balance_risk_return">Balance earnings &amp; risk</option>
              <option value="reduce_loss">Reduce risk of loss</option>
              <option value="improve_earnings">Improve expected earnings</option>
              <option value="conserve_water">Conserve water</option>
            </select>
          </div>

          <div className="space-y-3">
            {allocRows.map((row, idx) => (
              <div key={row.plotId} className="p-3 rounded-xl bg-surface border border-borderLine grid grid-cols-1 sm:grid-cols-5 gap-2 items-center text-sm">
                <div>
                  <strong>{row.plotName}</strong>
                  <span className="block text-xs text-inkMuted">Max {row.maxAcres} ac</span>
                </div>
                <select
                  value={row.cropId}
                  onChange={(e) => {
                    const next = [...allocRows];
                    next[idx].cropId = e.target.value;
                    setAllocRows(next);
                  }}
                  className="px-2.5 py-2 rounded-lg border border-borderLine bg-card text-xs"
                >
                  {catalogue.crops.map((c) => (
                    <option key={c.id} value={c.id}>{cropDisplayName(c)}</option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max={row.maxAcres}
                  value={row.allocatedAcres}
                  onChange={(e) => {
                    const next = [...allocRows];
                    next[idx].allocatedAcres = e.target.value;
                    setAllocRows(next);
                  }}
                  placeholder="Acres"
                  className="px-2.5 py-2 rounded-lg border border-borderLine bg-card text-xs"
                />
                <input
                  type="number"
                  min="0"
                  value={row.inputCostRs}
                  onChange={(e) => {
                    const next = [...allocRows];
                    next[idx].inputCostRs = e.target.value;
                    setAllocRows(next);
                  }}
                  placeholder="Input cost ₹ (optional)"
                  className="px-2.5 py-2 rounded-lg border border-borderLine bg-card text-xs"
                />
                <input
                  type="number"
                  min="0"
                  value={row.labourCostRs}
                  onChange={(e) => {
                    const next = [...allocRows];
                    next[idx].labourCostRs = e.target.value;
                    setAllocRows(next);
                  }}
                  placeholder="Labour cost ₹ (optional)"
                  className="px-2.5 py-2 rounded-lg border border-borderLine bg-card text-xs"
                />
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-bold">
              Save Draft Version
            </button>
            <button type="button" onClick={() => setShowBuilder(false)} className="px-4 py-2.5 rounded-xl border border-borderLine text-sm font-semibold">
              {t('app.cancel')}
            </button>
          </div>
        </form>
      )}

      {/* Side-by-side plan cards (stacks cleanly 1-card-at-a-time on mobile) */}
      <section className="space-y-3">
        <h2 className="font-bold text-lg flex items-center gap-2">
          <Scale className="w-5 h-5 text-brand" aria-hidden="true" />
          <span>Saved &amp; Approved Plans ({plansData.plans.length})</span>
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {plansData.plans.map((plan) => {
            const ver = plan.currentVersion;
            return (
              <article key={plan.id} className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <StatusBadge
                        variant={plan.status === 'approved' ? 'favourable' : 'info'}
                        label={`${plan.status.toUpperCase()} • v${ver?.version_number || 1}`}
                      />
                      {plan.data_origin === 'demo_synthetic' && (
                        <StatusBadge variant="attention" label="Sample Assumptions" />
                      )}
                    </div>
                    <h3 className="font-bold text-base">{plan.plan_title}</h3>
                    <p className="text-xs text-inkMuted">
                      {plan.season} ({plan.crop_year}) • {Number(ver?.total_allocated_acres || 0)} acres allocated
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-inkMuted">Estimated total cost</div>
                    <div className="font-bold text-base">{formatInr(ver?.estimated_cost_min_paise)}</div>
                  </div>
                </div>

                <div className="space-y-2">
                  {ver?.allocations?.map((alloc) => (
                    <div key={alloc.id} className="p-3 rounded-xl bg-surface border border-borderLine space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm">{alloc.plot_name}:</strong>
                          <CropVisualChip name={alloc.crop_name_en || alloc.custom_crop_name} size="sm" />
                          <span className="font-semibold text-inkMuted">({Number(alloc.allocated_acres)} ac)</span>
                        </div>
                        <StatusBadge
                          variant={statusBadgeVariant(alloc.feasibility_status)}
                          label={alloc.feasibility_status.replace('_', ' ')}
                        />
                      </div>
                      <p className="text-inkMuted">{alloc.explanation_text}</p>
                      <div className="flex flex-wrap justify-between text-[11px] text-inkMuted pt-1">
                        <span>Cost: {formatInr(alloc.total_cost_paise)} ({alloc.cost_origin})</span>
                        {alloc.sowing_window && <span>Sowing: {alloc.sowing_window}</span>}
                      </div>
                    </div>
                  ))}
                </div>

                {ver && ver.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => handleApprove(plan.id, ver.id)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl krushi-btn-primary text-sm font-bold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve This Plan Version</span>
                  </button>
                )}

                {ver?.status === 'approved' && (
                  <p className="text-xs text-brand font-semibold flex items-center gap-1.5">
                    <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Farmer-approved immutable version #{ver.version_number}</span>
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
