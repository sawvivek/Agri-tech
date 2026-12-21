import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FlaskConical,
  RotateCcw,
  CheckCircle2,
  Sliders,
  Cpu,
  X,
  ChevronLeft,
  ChevronRight,
  Info,
  UserCheck
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { apiRequest } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.jsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

function formatRs(paise) {
  if (paise === null || paise === undefined) return 'Unknown / Not entered';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(paise) / 100);
}

function riskVariant(band) {
  if (band === 'Lower') return 'favourable';
  if (band === 'Moderate') return 'attention';
  if (band === 'Elevated') return 'urgent';
  return 'unknown';
}

export function ScenarioLabPage() {
  const { t } = useTranslation();
  const [presets, setPresets] = useState([]);
  const [noFarmYet, setNoFarmYet] = useState(false);
  const [presetCode, setPresetCode] = useState('delayed_monsoon');
  const [overrides, setOverrides] = useState({
    monsoonDelayDays: 25,
    drySpellDays: 0,
    waterAvailabilityFactor: 0.85,
    powerShiftImpactPct: 0,
    heavyRainAtSensitiveWindow: false,
    pestConcernReported: false,
    inputCostChangePct: 0,
    salePriceChangePct: 0
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [mobileStep, setMobileStep] = useState(0); // 0: Scenario, 1: Compare & Risk, 2: Decide

  // Modals
  const [showAdvancedModal, setShowAdvancedModal] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [selectedAlt, setSelectedAlt] = useState('modify_activity');
  const [approvalReason, setApprovalReason] = useState('');
  const [approvalSuccess, setApprovalSuccess] = useState('');

  // Custom crop proposal & ML inside modal
  const [proposedCustomCrop, setProposedCustomCrop] = useState('');
  const [mlResult, setMlResult] = useState(null);

  const executeScenario = async (code = presetCode, customOverrides = overrides, customCrop = proposedCustomCrop) => {
    setRunning(true);
    setErrorMsg('');
    try {
      const data = await apiRequest('/api/simulator/run', {
        method: 'POST',
        body: {
          presetCode: code,
          overrides: customOverrides,
          proposedCustomCropName: customCrop || null,
          randomSeed: 202607
        }
      });
      setResult(data);
      setNoFarmYet(false);
    } catch (err) {
      if (err.code === 'NO_FARM') {
        setNoFarmYet(true);
      } else {
        setErrorMsg(err.message);
      }
    } finally {
      setRunning(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest('/api/simulator/presets')
      .then((res) => {
        setPresets(res.presets || []);
        return executeScenario('delayed_monsoon', overrides, '');
      })
      .catch((err) => {
        setErrorMsg(err.message);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePresetChange = (nextCode) => {
    setPresetCode(nextCode);
    const found = presets.find((p) => p.code === nextCode);
    if (found?.defaults) {
      setOverrides(found.defaults);
      executeScenario(nextCode, found.defaults, proposedCustomCrop);
    }
  };

  const handleResetScenario = () => {
    const base = presets.find((p) => p.code === 'baseline_check')?.defaults || {
      monsoonDelayDays: 0,
      drySpellDays: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      heavyRainAtSensitiveWindow: false,
      pestConcernReported: false,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    };
    setPresetCode('baseline_check');
    setOverrides(base);
    setProposedCustomCrop('');
    setApprovalSuccess('');
    executeScenario('baseline_check', base, '');
  };

  const handleApplyRevision = async () => {
    if (!result?.scenarioRunId) return;
    setRunning(true);
    setErrorMsg('');
    try {
      await apiRequest('/api/simulator/apply-revision', {
        method: 'POST',
        body: {
          scenarioRunId: result.scenarioRunId,
          confirm: true,
          alternativeCode: selectedAlt,
          decisionReason: approvalReason || `Farmer approved revision (${selectedAlt}) from Scenario Lab`
        }
      });
      setShowApproveModal(false);
      setApprovalSuccess('Saved as a new immutable farmer-approved plan version.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleMlInspect = async (cohortType) => {
    try {
      const res = await apiRequest('/api/simulator/ml-inspect', {
        method: 'POST',
        body: { cohortType }
      });
      setMlResult(res);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const baseCostRs = result?.baselineSummary?.totalCostPaise ? Math.round(result.baselineSummary.totalCostPaise / 100) : 0;
  const scenCostRs = result?.scenarioSummary?.totalCostPaise ? Math.round(result.scenarioSummary.totalCostPaise / 100) : 0;
  const baseNetRs = result?.baselineSummary?.expectedNetReturnPaise ? Math.round(result.baselineSummary.expectedNetReturnPaise / 100) : 0;
  const scenNetRs = result?.scenarioSummary?.expectedNetReturnPaise ? Math.round(result.scenarioSummary.expectedNetReturnPaise / 100) : 0;

  const chartData = {
    labels: ['Included Cost (₹)', 'Expected Net (₹)'],
    datasets: [
      {
        label: 'Baseline',
        data: [baseCostRs, baseNetRs],
        backgroundColor: '#1e6b3f'
      },
      {
        label: 'Simulated',
        data: [scenCostRs, scenNetRs],
        backgroundColor: '#a8560a'
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
    },
    scales: {
      y: { ticks: { font: { size: 10 } } },
      x: { ticks: { font: { size: 10 } } }
    }
  };

  return (
    <div className="scenario-one-screen flex flex-col w-full px-3 sm:px-5 py-2 gap-2">
      {/* Compact top simulation bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-card border border-borderLine">
        <div className="flex items-center gap-2 min-w-0">
          <FlaskConical className="w-5 h-5 text-[var(--accent-amber)] shrink-0" aria-hidden="true" />
          <h1 className="font-extrabold text-sm sm:text-base truncate">{t('simulator.title')}</h1>
          <StatusBadge variant="simulated" label={t('simulator.simBadge')} />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowAdvancedModal(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface text-xs font-semibold min-h-[36px]"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Assumptions &amp; ML</span>
          </button>
          <button
            type="button"
            onClick={handleResetScenario}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface text-xs font-semibold min-h-[36px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Mobile one-step tab bar (hidden on md+) */}
      {!noFarmYet && (
        <div className="md:hidden shrink-0 grid grid-cols-3 gap-1 p-1 rounded-xl bg-card border border-borderLine">
          {[t('simulator.step1'), t('simulator.step2'), t('simulator.step3')].map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setMobileStep(idx)}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold min-h-[36px] ${
                mobileStep === idx ? 'bg-brand text-white' : 'text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="shrink-0 p-2 rounded-lg border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-xs">
          {errorMsg}
        </div>
      )}
      {approvalSuccess && (
        <div role="status" className="shrink-0 p-2 rounded-lg border border-[var(--accent-green)] bg-[var(--badge-green-bg)] text-xs font-semibold">
          {approvalSuccess}
        </div>
      )}

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-sm text-inkMuted">{t('app.loading')}</div>
      ) : noFarmYet ? (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-2xl bg-card border-2 border-brand text-center space-y-3">
            <h2 className="font-bold text-lg">{t('simulator.noFarmTitle')}</h2>
            <p className="text-sm text-inkMuted">{t('simulator.noFarmDesc')}</p>
            <Link
              to="/onboarding"
              className="krushi-btn-primary"
            >
              <UserCheck className="w-4 h-4" />
              <span>{t('dashboard.startOnboarding')}</span>
            </Link>
          </div>
        </div>
      ) : !result ? (
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-2xl bg-card border border-borderLine card-border text-center space-y-3">
            <h2 className="font-bold text-base">Unable to load scenario calculation</h2>
            <p className="text-xs text-inkMuted">{errorMsg || 'Please retry or check your farm plan.'}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => executeScenario(presetCode, overrides, proposedCustomCrop)}
                className="krushi-btn-primary text-xs"
              >
                Retry Simulation
              </button>
              <Link to="/profile" className="krushi-btn-secondary text-xs">
                {t('nav.profile')}
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 overflow-hidden">
          {/* Panel 1: Scenario Controls */}
          <section
            className={`${
              mobileStep === 0 ? 'flex' : 'hidden md:flex'
            } md:col-span-4 flex-col p-3 rounded-xl bg-card border border-borderLine overflow-y-auto space-y-2.5`}
          >
            <div>
              <label htmlFor="sc-preset" className="block text-xs font-bold mb-1">Choose What-If Event</label>
              <select
                id="sc-preset"
                value={presetCode}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-borderLine bg-surface text-xs font-semibold min-h-[38px]"
              >
                {presets.map((p) => (
                  <option key={p.code} value={p.code}>{p.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="sl-delay">Monsoon delay</label>
                  <span>{overrides.monsoonDelayDays} days</span>
                </div>
                <input
                  id="sl-delay"
                  type="range"
                  min="0"
                  max="45"
                  value={overrides.monsoonDelayDays}
                  onChange={(e) => setOverrides((o) => ({ ...o, monsoonDelayDays: Number(e.target.value) }))}
                  className="w-full min-h-0 accent-[var(--accent-green)]"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="sl-dry">Dry spell length</label>
                  <span>{overrides.drySpellDays} days</span>
                </div>
                <input
                  id="sl-dry"
                  type="range"
                  min="0"
                  max="35"
                  value={overrides.drySpellDays}
                  onChange={(e) => setOverrides((o) => ({ ...o, drySpellDays: Number(e.target.value) }))}
                  className="w-full min-h-0 accent-[var(--accent-green)]"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="sl-water">Water availability</label>
                  <span>{Math.round(overrides.waterAvailabilityFactor * 100)}%</span>
                </div>
                <input
                  id="sl-water"
                  type="range"
                  min="20"
                  max="100"
                  step="5"
                  value={Math.round(overrides.waterAvailabilityFactor * 100)}
                  onChange={(e) => setOverrides((o) => ({ ...o, waterAvailabilityFactor: Number(e.target.value) / 100 }))}
                  className="w-full min-h-0 accent-[var(--accent-green)]"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold">
                  <label htmlFor="sl-power">Power outage / shift</label>
                  <span>{overrides.powerShiftImpactPct}%</span>
                </div>
                <input
                  id="sl-power"
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={overrides.powerShiftImpactPct}
                  onChange={(e) => setOverrides((o) => ({ ...o, powerShiftImpactPct: Number(e.target.value) }))}
                  className="w-full min-h-0 accent-[var(--accent-green)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="sl-cost" className="block font-semibold">Input Cost %</label>
                  <input
                    id="sl-cost"
                    type="number"
                    min="-30"
                    max="80"
                    value={overrides.inputCostChangePct}
                    onChange={(e) => setOverrides((o) => ({ ...o, inputCostChangePct: Number(e.target.value) }))}
                    className="w-full px-2 py-1 rounded border border-borderLine bg-surface min-h-[36px]"
                  />
                </div>
                <div>
                  <label htmlFor="sl-price" className="block font-semibold">Sale Price %</label>
                  <input
                    id="sl-price"
                    type="number"
                    min="-60"
                    max="50"
                    value={overrides.salePriceChangePct}
                    onChange={(e) => setOverrides((o) => ({ ...o, salePriceChangePct: Number(e.target.value) }))}
                    className="w-full px-2 py-1 rounded border border-borderLine bg-surface min-h-[36px]"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={running}
              onClick={() => executeScenario(presetCode, overrides, proposedCustomCrop)}
              className="w-full py-2.5 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brandStrong"
            >
              {running ? 'Calculating...' : 'Run Simulation'}
            </button>
          </section>

          {/* Panel 2: Baseline vs Simulated & Drivers */}
          <section
            className={`${
              mobileStep === 1 ? 'flex' : 'hidden md:flex'
            } md:col-span-4 flex-col p-3 rounded-xl bg-card border border-borderLine overflow-y-auto space-y-2.5`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">Risk Band</span>
              <StatusBadge variant={riskVariant(result?.riskBand)} label={result?.riskBand || 'Unknown'} />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 rounded-lg bg-surface border border-borderLine border-l-4 border-l-brand">
                <div className="text-[11px] text-inkMuted">Baseline Net (Est.)</div>
                <div className="font-bold text-sm">{formatRs(result?.baselineSummary?.expectedNetReturnPaise)}</div>
                <div className="text-[11px] text-inkMuted">Cost: {formatRs(result?.baselineSummary?.totalCostPaise)}</div>
              </div>
              <div className="p-2 rounded-lg bg-surface border border-[var(--accent-amber)] border-l-4 border-l-[var(--accent-amber)]">
                <div className="text-[11px] text-inkMuted">Simulated Net (Est.)</div>
                <div className="font-bold text-sm">{formatRs(result?.scenarioSummary?.expectedNetReturnPaise)}</div>
                <div className="text-[11px] text-inkMuted">Cost: {formatRs(result?.scenarioSummary?.totalCostPaise)}</div>
              </div>
            </div>

            {result?.baselineSummary?.expectedNetReturnPaise != null &&
              result?.scenarioSummary?.expectedNetReturnPaise != null && (() => {
                const deltaPaise =
                  Number(result.scenarioSummary.expectedNetReturnPaise) -
                  Number(result.baselineSummary.expectedNetReturnPaise);
                return (
                  <div className="px-2.5 py-1.5 rounded-lg bg-surface border border-borderLine flex items-center justify-between text-[11px]">
                    <span className="text-inkMuted font-semibold">Simulated Net Delta:</span>
                    <strong className={deltaPaise >= 0 ? 'text-brand' : 'text-[var(--accent-red)]'}>
                      {deltaPaise > 0 ? `+${formatRs(deltaPaise)}` : formatRs(deltaPaise)}
                    </strong>
                  </div>
                );
              })()}

            {result?.baselineSummary?.totalCostPaise != null ? (
              <div className="h-36 w-full">
                <Bar data={chartData} options={chartOptions} />
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-surface border border-borderLine text-xs text-inkMuted space-y-1.5">
                <p>No crop plan cost/yield assumptions saved yet. Chart unlocks once a plan is added.</p>
                <Link to="/planner" className="inline-block font-bold text-brand hover:underline min-h-0">
                  Open {t('nav.planner')} →
                </Link>
              </div>
            )}
            <p className="text-[11px] text-inkMuted">
              Chart summary: Baseline net {formatRs(result?.baselineSummary?.expectedNetReturnPaise)} vs Simulated net{' '}
              {formatRs(result?.scenarioSummary?.expectedNetReturnPaise)}.
            </p>

            <div className="text-xs space-y-1">
              <strong className="block">Rule-Based Drivers:</strong>
              {!result?.riskDrivers?.length ? (
                <p className="text-inkMuted">No rule-based drivers reported yet.</p>
              ) : (
                <ul className="list-disc pl-4 text-inkMuted space-y-0.5">
                  {result.riskDrivers.map((drv, idx) => (
                    <li key={idx}>{drv}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Panel 3: Three Separate Measures & Decision Action */}
          <section
            className={`${
              mobileStep === 2 ? 'flex' : 'hidden md:flex'
            } md:col-span-4 flex-col p-3 rounded-xl bg-card border border-borderLine overflow-y-auto space-y-2.5`}
          >
            <div className="space-y-1.5 text-xs">
              <div className="p-2 rounded-lg bg-surface border border-borderLine">
                <div className="font-bold">1. Target Achievement Probability</div>
                <div>
                  {result?.targetAchievement?.available
                    ? `${result.targetAchievement.probabilityPct}% (${result.targetAchievement.targetDefinition})`
                    : `Unavailable — ${result?.targetAchievement?.reasonUnavailable || 'Target or cost assumptions not yet entered.'}`}
                </div>
              </div>

              <div className="p-2 rounded-lg bg-surface border border-borderLine">
                <div className="font-bold">2. Financial Loss Probability</div>
                <div>
                  {result?.financialLoss?.available
                    ? `${result.financialLoss.probabilityPct}% (${result.financialLoss.lossDefinition})`
                    : `Unavailable — ${result?.financialLoss?.reasonUnavailable || 'Cost, yield, or price assumptions not yet entered.'}`}
                </div>
              </div>

              <div className="p-2 rounded-lg bg-surface border border-borderLine space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold">3. Model &amp; Data Confidence (Evidence Only)</div>
                  <span className="font-bold text-brand">{result?.modelConfidence?.scorePct ?? 0}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-card border border-borderLine/60 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, Number(result?.modelConfidence?.scorePct || 0)))}%`
                    }}
                  />
                </div>
                <div>
                  {result?.modelConfidence?.band || 'Unknown'} ({result?.modelConfidence?.scorePct ?? 0}/100) —{' '}
                  <span className="text-inkMuted">{result?.modelConfidence?.label || 'Evidence completeness only'}</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <strong className="block">Affected Plots &amp; Deadlines:</strong>
              {!result?.affectedDecisions?.length ? (
                <p className="text-inkMuted">No plot crop allocations to map yet.</p>
              ) : (
                result.affectedDecisions.slice(0, 3).map((dec, idx) => (
                  <div key={idx} className="p-2 rounded-lg bg-surface border border-borderLine">
                    <div className="font-semibold">
                      {dec.plotName}: {dec.cropName} ({dec.allocatedAcres} ac)
                    </div>
                    <div className="text-inkMuted">{dec.impactNote}</div>
                    <div className="text-[11px] text-inkMuted">
                      Deadline: <strong>{dec.decisionDeadline}</strong>
                    </div>
                  </div>
                ))
              )}
            </div>

            {result?.baselinePlan && (
              <button
                type="button"
                onClick={() => setShowApproveModal(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brandStrong"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Apply as Farmer-Approved Plan Revision</span>
              </button>
            )}
          </section>
        </div>
      )}

      {/* Mobile Prev/Next footer */}
      {!noFarmYet && !loading && (
        <div className="md:hidden shrink-0 flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={mobileStep === 0}
            onClick={() => setMobileStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-borderLine bg-card text-xs font-semibold disabled:opacity-40 min-h-[38px]"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <span className="text-xs font-semibold text-inkMuted">Step {mobileStep + 1} / 3</span>
          <button
            type="button"
            disabled={mobileStep === 2}
            onClick={() => setMobileStep((s) => Math.min(2, s + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold disabled:opacity-40 min-h-[38px]"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Modal 1: Advanced Assumptions, Custom Proposal & Isolated ML */}
      {showAdvancedModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-card border border-borderLine p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base">Assumptions, Farmer Proposal &amp; Isolated ML</h2>
              <button type="button" onClick={() => setShowAdvancedModal(false)} className="p-1.5 rounded hover:bg-muted">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label htmlFor="adv-custom-crop" className="block font-bold">Test a Custom Crop Proposal inside Simulation</label>
              <div className="flex gap-2">
                <input
                  id="adv-custom-crop"
                  type="text"
                  value={proposedCustomCrop}
                  onChange={(e) => setProposedCustomCrop(e.target.value)}
                  placeholder="e.g., Apple, Cotton"
                  className="flex-1 px-3 py-2 rounded-lg border border-borderLine bg-surface"
                />
                <button
                  type="button"
                  onClick={() => executeScenario(presetCode, overrides, proposedCustomCrop)}
                  className="px-3 py-2 rounded-lg bg-brand text-white font-bold"
                >
                  Check
                </button>
              </div>
              {result?.farmerProposalEvaluation && (
                <div className="p-2.5 rounded-lg bg-surface border border-borderLine">
                  <strong>{result.farmerProposalEvaluation.feasibilityStatus}:</strong> {result.farmerProposalEvaluation.explanation}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-surface border border-borderLine space-y-2 text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-brand" />
                <span>Seasonal Learning Adapter (ml-random-forest)</span>
              </div>
              <p className="text-inkMuted">
                Synthetic demo training and live farmer training are strictly isolated and use chronological out-of-time splits.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleMlInspect('demo_synthetic')}
                  className="px-3 py-1.5 rounded-lg border border-borderLine bg-card font-semibold"
                >
                  Run Demo Synthetic Cohort
                </button>
                <button
                  type="button"
                  onClick={() => handleMlInspect('live_farmer')}
                  className="px-3 py-1.5 rounded-lg border border-borderLine bg-card font-semibold"
                >
                  Check Live Farmer Gate
                </button>
              </div>
              {mlResult && (
                <div className="p-2.5 rounded-lg bg-card border border-borderLine space-y-1">
                  <StatusBadge variant={mlResult.validationPassed ? 'attention' : 'info'} label={mlResult.label} />
                  {mlResult.metrics && (
                    <p>
                      Train years: {mlResult.chronologicalSplit?.trainYears?.join(', ')} → Test year:{' '}
                      {mlResult.chronologicalSplit?.testYears?.join(', ')} | MAE: {mlResult.metrics.maeQtlPerAcre} qtl/ac
                    </p>
                  )}
                  {mlResult.fallbackReason && <p className="text-inkMuted">{mlResult.fallbackReason}</p>}
                  <p className="text-[11px] text-inkMuted italic">{mlResult.limitations}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Farmer Confirmation for Plan Revision */}
      {showApproveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-card border border-borderLine p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base">Confirm Plan Revision</h2>
              <button type="button" onClick={() => setShowApproveModal(false)} className="p-1.5 rounded hover:bg-muted">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {(result?.alternatives || []).map((alt) => (
                <label key={alt.code} className="block p-2.5 rounded-xl bg-surface border border-borderLine cursor-pointer">
                  <div className="flex items-center gap-2 font-bold">
                    <input
                      type="radio"
                      name="altChoice"
                      checked={selectedAlt === alt.code}
                      onChange={() => setSelectedAlt(alt.code)}
                      className="min-h-0"
                    />
                    <span>{alt.title}</span>
                  </div>
                  <p className="text-inkMuted mt-1">Advantage: {alt.advantage}</p>
                  <p className="text-inkMuted">Trade-off: {alt.disadvantage}</p>
                </label>
              ))}
            </div>

            <input
              type="text"
              value={approvalReason}
              onChange={(e) => setApprovalReason(e.target.value)}
              placeholder="Reason for revision (optional)"
              className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-xs"
            />

            <div className="text-[11px] text-inkMuted flex items-start gap-1.5">
              <Info className="w-4 h-4 shrink-0 text-brand" />
              <span>Approving creates a new immutable plan version; previous approved history is preserved.</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={running}
                onClick={handleApplyRevision}
                className="flex-1 py-2.5 rounded-xl bg-brand text-white text-xs font-bold"
              >
                Confirm &amp; Approve New Version
              </button>
              <button
                type="button"
                onClick={() => setShowApproveModal(false)}
                className="px-4 py-2.5 rounded-xl border border-borderLine text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
