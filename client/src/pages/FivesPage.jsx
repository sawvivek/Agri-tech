import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  Pause,
  StepForward,
  FastForward,
  RotateCcw,
  Sliders,
  CheckCircle2,
  FlaskConical,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  SplitSquareVertical,
  AlertTriangle
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { FivesFieldSvg } from '../components/FivesFieldSvg.jsx';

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

export function FivesPage() {
  const { t } = useTranslation();
  const [bootstrap, setBootstrap] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // Setup Wizard state (Steps 1..9)
  const [viewMode, setViewMode] = useState('wizard'); // 'wizard' | 'active'
  const [wizStep, setWizStep] = useState(1);
  const [simMode, setSimMode] = useState('seeded_demo'); // 'seeded_demo' | 'my_farm' | 'live_input' | 'temporary_test'
  const [district, setDistrict] = useState('Latur');
  const [taluka, setTaluka] = useState('Udgir');
  const [pinCode, setPinCode] = useState('');
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [startDate, setStartDate] = useState('2026-06-15');
  const [totalDays, setTotalDays] = useState(120);
  const [presetCode, setPresetCode] = useState('delayed_monsoon');
  const [assumeWaterBal, setAssumeWaterBal] = useState(true);
  const [targetRs, setTargetRs] = useState('120000');
  const [tempPlots, setTempPlots] = useState([
    { plotName: 'Test Plot 1', normalizedAcres: 3.0, cropName: 'Soybean', inputCostRupees: 32000, expectedYieldQtlPerAcre: 6.5, expectedPricePerQtlRupees: 4600 },
    { plotName: 'Test Plot 2', normalizedAcres: 2.0, cropName: 'Tur (Pigeon Pea)', inputCostRupees: 18000, expectedYieldQtlPerAcre: 4.5, expectedPricePerQtlRupees: 7100 }
  ]);

  // Active Simulation UI controls
  const [playing, setPlaying] = useState(false);
  const [mobileTab, setMobileTab] = useState('field'); // 'field' | 'conditions' | 'timeline' | 'results'
  const [desktopRightTab, setDesktopRightTab] = useState('results'); // 'results' | 'change' | 'events'
  const [selectedPlotId, setSelectedPlotId] = useState(null);

  // Mid-run change controls
  const [changeEventType, setChangeEventType] = useState('split_plot');
  const [changePlotId, setChangePlotId] = useState('');
  const [splitAcres, setSplitAcres] = useState('1.5');
  const [changeCropName, setChangeCropName] = useState('Soybean + Tur (4:2 Intercrop)');
  const [changeRainMm, setChangeRainMm] = useState('35');
  const [changeWaterFactor, setChangeWaterFactor] = useState('0.65');
  const [changePowerPct, setChangePowerPct] = useState('35');
  const [changeCostPct, setChangeCostPct] = useState('18');
  const [changePricePct, setChangePricePct] = useState('-15');

  // Confirm apply-to-plan modal
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [applyReason, setApplyReason] = useState('');

  useEffect(() => {
    apiRequest('/api/fives/bootstrap')
      .then((res) => {
        setBootstrap(res);
        if (res.farm) {
          setDistrict(res.farm.district || 'Latur');
          setTaluka(res.farm.taluka || '');
          setPinCode(res.farm.pin_code || '');
          setLocationConfirmed(Boolean(res.farm.location_confirmed));
          if (res.plots?.length) {
            setSimMode('my_farm');
          }
        }
      })
      .catch((err) => setErrorMsg(err.message))
      .finally(() => setLoading(false));
  }, []);

  const launchSession = async (overrideMode = simMode, overridePreset = presetCode) => {
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const created = await apiRequest('/api/fives/sessions', {
        method: 'POST',
        body: {
          mode: overrideMode,
          presetCode: overridePreset,
          startDate,
          totalDays: Number(totalDays),
          assumeSyntheticWaterBalance: overrideMode === 'seeded_demo' ? true : assumeWaterBal,
          targetNetIncomeRupees: targetRs ? Number(targetRs) : null,
          locationConfirmed,
          customPlots: overrideMode === 'temporary_test' ? tempPlots : undefined
        }
      });
      setDetail(created);
      setViewMode('active');
      setPlaying(false);
      const firstBlk = created.currentSnapshot?.blocks?.[0];
      if (firstBlk) {
        setSelectedPlotId(firstBlk.plotId);
        setChangePlotId(String(firstBlk.plotId));
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const runControl = async (action, extra = {}) => {
    if (!detail?.session?.id) return;
    setErrorMsg('');
    try {
      const updated = await apiRequest(`/api/fives/sessions/${detail.session.id}/control`, {
        method: 'POST',
        body: { action, ...extra }
      });
      setDetail(updated);
      if (action === 'restart_baseline') {
        setPlaying(false);
        setNoticeMsg('Reset to baseline v1. Saved farm history & live records remain untouched.');
      }
      if (updated.session.status === 'completed') {
        setPlaying(false);
      }
    } catch (err) {
      setErrorMsg(err.message);
      setPlaying(false);
    }
  };

  // Playback timer loop synced with backend /control speed_multiplier
  useEffect(() => {
    if (!playing || !detail?.session?.id) return undefined;
    const sp = Number(detail.session.speed_multiplier || 1);
    const intervalMs = sp >= 7 ? 380 : sp >= 3 ? 650 : 1000;
    const timer = setInterval(() => {
      runControl(sp >= 3 ? 'step_week' : 'step_day');
    }, intervalMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, detail?.session?.id, detail?.session?.speed_multiplier]);

  const handleApplyMidRunChange = async (e) => {
    e.preventDefault();
    if (!detail?.session?.id) return;
    setBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    setPlaying(false);

    let changedValues = {};
    if (changeEventType === 'split_plot') {
      changedValues = { plotId: Number(changePlotId), newBlockAcres: Number(splitAcres), newCropName: changeCropName };
    } else if (changeEventType === 'change_crop') {
      changedValues = { plotId: Number(changePlotId), newCropName: changeCropName };
    } else if (changeEventType === 'merge_blocks') {
      changedValues = { plotId: Number(changePlotId) };
    } else if (changeEventType === 'weather_rainfall') {
      changedValues = { rainfallMm: Number(changeRainMm) };
    } else if (changeEventType === 'water_change') {
      changedValues = { waterAvailabilityFactor: Number(changeWaterFactor), assumeSyntheticWaterBalance: true };
    } else if (changeEventType === 'power_change') {
      changedValues = { powerShiftImpactPct: Number(changePowerPct) };
    } else if (changeEventType === 'cost_price_change') {
      changedValues = { inputCostChangePct: Number(changeCostPct), salePriceChangePct: Number(changePricePct) };
    } else if (changeEventType === 'pest_concern') {
      changedValues = { plotId: Number(changePlotId) || null };
    }

    try {
      const updated = await apiRequest(`/api/fives/sessions/${detail.session.id}/branch-event`, {
        method: 'POST',
        body: {
          virtualDayIndex: detail.session.current_day_index,
          eventType: changeEventType,
          changedValues
        }
      });
      setDetail(updated);
      setNoticeMsg(
        updated.ruleCheckNote
          ? `Branched forward from ${updated.session.virtual_current_date}. ${updated.ruleCheckNote}`
          : `Applied forward from ${updated.session.virtual_current_date} as ${updated.activeVersion.label}. Prior days preserved.`
      );
      setDesktopRightTab('results');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyToRealPlan = async () => {
    if (!detail?.session?.id) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await apiRequest(`/api/fives/sessions/${detail.session.id}/apply-plan`, {
        method: 'POST',
        body: { confirm: true, decisionReason: applyReason || 'Farmer confirmed revision from F.I.V.E.S.' }
      });
      setShowApplyModal(false);
      setNoticeMsg('Saved as a new immutable farmer-approved plan version in My Farm Plans.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const snap = detail?.currentSnapshot;
  const activeRes = detail?.activeResult;
  const baseRes = detail?.baselineResult;
  const uniquePlots = Array.from(
    new Map((snap?.blocks || []).map((b) => [b.plotId, { plotId: b.plotId, plotName: b.plotName }])).values()
  );

  return (
    <div className="scenario-one-screen flex flex-col w-full px-2 sm:px-4 py-1.5 gap-1.5">
      {/* Compact Top F.I.V.E.S. Ribbon */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-card border border-borderLine">
        <div className="flex items-center gap-2 min-w-0">
          <FlaskConical className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--accent-amber)] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-extrabold text-xs sm:text-sm truncate">{t('fives.shortTitle')}</h1>
              <StatusBadge variant="simulated" label="SIMULATED" />
              {detail?.session && (
                <StatusBadge variant="info" label={`v${detail.activeVersion?.versionNumber || 1} • ${detail.session.mode}`} />
              )}
            </div>
            <p className="hidden lg:block text-[10px] text-inkMuted truncate">
              Farmer&apos;s Interactive Virtual Ecosystem Simulation — A five-star test of agricultural resourcefulness
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => launchSession('seeded_demo', 'delayed_monsoon')}
            disabled={busy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand text-white text-[11px] font-bold min-h-[32px]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Judge Walkthrough</span>
            <span className="sm:hidden">Demo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setViewMode(viewMode === 'wizard' && detail ? 'active' : 'wizard');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-borderLine bg-surface text-[11px] font-semibold min-h-[32px]"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{viewMode === 'wizard' && detail ? 'Back to Field' : 'Setup Wizard'}</span>
          </button>
          {viewMode === 'active' && detail && (
            <button
              type="button"
              onClick={() => runControl('restart_baseline')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-borderLine bg-surface text-[11px] font-semibold min-h-[32px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="shrink-0 px-3 py-1.5 rounded-lg border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[var(--accent-red)] shrink-0" />
          <span className="truncate">{errorMsg}</span>
        </div>
      )}
      {noticeMsg && (
        <div role="status" className="shrink-0 px-3 py-1.5 rounded-lg border border-[var(--accent-green)] bg-[var(--badge-green-bg)] text-xs font-semibold truncate">
          {noticeMsg}
        </div>
      )}

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-sm text-inkMuted">{t('app.loading')}</div>
      ) : viewMode === 'wizard' ? (
        /* Progressive 9-Step Setup Wizard inside strictly bounded 1-screen viewport */
        <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-card border border-borderLine p-3 sm:p-4 overflow-hidden">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-borderLine">
            <div>
              <h2 className="font-bold text-sm sm:text-base">F.I.V.E.S. Simulation Setup (Step {wizStep} / 9)</h2>
              <p className="text-[11px] text-inkMuted">
                Prefilled from your saved farm memory. Edit any assumption before pressing RUN SIMULATION.
              </p>
            </div>
            <div className="grid grid-cols-9 gap-1 w-48 sm:w-64">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setWizStep(s)}
                  className={`h-2 rounded-full min-h-0 ${s <= wizStep ? 'bg-brand' : 'bg-muted'}`}
                  title={`Step ${s}`}
                />
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto py-3 space-y-3 text-xs sm:text-sm">
            {wizStep === 1 && (
              <div className="space-y-3">
                <strong className="block">1. Choose Base Mode (Truthful Separation)</strong>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    { id: 'seeded_demo', title: 'Seeded Demonstration (Ganesh Patil)', desc: 'Runs reproducibly offline on fictional 10-acre Latur sample.' },
                    { id: 'my_farm', title: 'My Saved Farm Simulation', desc: 'Prefills your MySQL farm, plots & plan. Unknown values stay unknown.' },
                    { id: 'live_input', title: 'Live-Input Scenario', desc: 'Starts from latest retrieved weather/forecasts + simulated future horizon.' },
                    { id: 'temporary_test', title: 'Temporary Simulation-Only Farm', desc: 'Explore without creating or contaminating real saved farm plots.' }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSimMode(m.id)}
                      className={`p-3 rounded-xl border text-left space-y-1 ${
                        simMode === m.id ? 'bg-brand text-white border-brand' : 'bg-surface border-borderLine'
                      }`}
                    >
                      <div className="font-bold text-xs sm:text-sm">{m.title}</div>
                      <div className={`text-[11px] ${simMode === m.id ? 'text-white/90' : 'text-inkMuted'}`}>{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {wizStep === 2 && (
              <div className="space-y-3">
                <strong className="block">2. Farm Location &amp; Point Confirmation</strong>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold mb-1">District</label>
                    <input value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Taluka</label>
                    <input value={taluka} onChange={(e) => setTaluka(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">PIN Code (optional)</label>
                    <input value={pinCode} onChange={(e) => setPinCode(e.target.value)} placeholder="e.g., 413517" className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs" />
                  </div>
                </div>
                <label className="flex items-start gap-2 p-3 rounded-xl bg-surface border border-borderLine text-xs cursor-pointer">
                  <input type="checkbox" checked={locationConfirmed} onChange={(e) => setLocationConfirmed(e.target.checked)} className="mt-0.5 min-h-0" />
                  <span>I confirm this location represents the cultivated farm (not merely the phone&apos;s current GPS point).</span>
                </label>
              </div>
            )}

            {wizStep === 3 && (
              <div className="space-y-3">
                <strong className="block">3. Virtual Season Period &amp; Daily Step</strong>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Simulation Start Date (Virtual)</label>
                    <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Duration (Days)</label>
                    <input type="number" min="30" max="180" value={totalDays} onChange={(e) => setTotalDays(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs" />
                  </div>
                </div>
                <p className="text-xs text-inkMuted">Virtual dates never alter real system time (`Asia/Kolkata`) or write into historical records.</p>
              </div>
            )}

            {wizStep === 4 && (
              <div className="space-y-2.5">
                <strong className="block">4. Plots &amp; Land Layout ({simMode === 'temporary_test' ? 'Temporary Test Plots' : 'Loaded from Farm Memory'})</strong>
                {simMode === 'temporary_test' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {tempPlots.map((tp, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-surface border border-borderLine space-y-1.5 text-xs">
                        <input value={tp.plotName} onChange={(e) => setTempPlots((prev) => prev.map((x, i) => (i === idx ? { ...x, plotName: e.target.value } : x)))} className="w-full px-2 py-1 rounded border border-borderLine bg-card min-h-0" />
                        <div className="flex gap-2">
                          <input type="number" step="0.5" value={tp.normalizedAcres} onChange={(e) => setTempPlots((prev) => prev.map((x, i) => (i === idx ? { ...x, normalizedAcres: Number(e.target.value) } : x)))} className="w-24 px-2 py-1 rounded border border-borderLine bg-card min-h-0" />
                          <span className="self-center">acres</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-inkMuted">
                    {simMode === 'seeded_demo'
                      ? 'Plot A (4.0 ac Owned), Plot B (3.5 ac Leased), Plot C (2.5 ac Family-managed) — total 10.0 acres.'
                      : `Loaded ${bootstrap?.plots?.length || 0} plot(s) from your farm profile. You can also split plots mid-run!`}
                  </p>
                )}
              </div>
            )}

            {wizStep === 5 && (
              <div className="space-y-2.5">
                <strong className="block">5. Crops &amp; Starting Crop Plan</strong>
                {simMode === 'temporary_test' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {tempPlots.map((tp, idx) => (
                      <div key={idx} className="p-2.5 rounded-xl bg-surface border border-borderLine">
                        <div className="font-bold mb-1">{tp.plotName}</div>
                        <input value={tp.cropName} onChange={(e) => setTempPlots((prev) => prev.map((x, i) => (i === idx ? { ...x, cropName: e.target.value } : x)))} className="w-full px-2 py-1 rounded border border-borderLine bg-card min-h-0" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-inkMuted">
                    Uses your approved/latest Kharif plan (Soybean / Tur) or you can switch crops interactively inside the simulation.
                  </p>
                )}
              </div>
            )}

            {wizStep === 6 && (
              <div className="space-y-2.5">
                <strong className="block">6. Starting Water, Power &amp; Target Income</strong>
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-surface border border-borderLine text-xs cursor-pointer">
                  <input type="checkbox" checked={assumeWaterBal} onChange={(e) => setAssumeWaterBal(e.target.checked)} className="mt-0.5 min-h-0" />
                  <span>Enable simplified synthetic soil-moisture curve when well/pond volume is Unknown (otherwise leaves state honestly &ldquo;water balance incomplete&rdquo;).</span>
                </label>
                <div>
                  <label className="block text-xs font-semibold mb-1">Optional Target Net Income (₹)</label>
                  <input type="number" value={targetRs} onChange={(e) => setTargetRs(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs" />
                </div>
              </div>
            )}

            {wizStep === 7 && (
              <div className="space-y-2.5">
                <strong className="block">7. Weather &amp; Scenario Path Preset</strong>
                <select value={presetCode} onChange={(e) => setPresetCode(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs font-semibold">
                  {(bootstrap?.presets || []).map((p) => (
                    <option key={p.code} value={p.code}>{p.label} — {p.summary}</option>
                  ))}
                </select>
                <p className="text-xs text-inkMuted">
                  Weather feed status ({bootstrap?.liveWeatherStatus?.providerName || 'IMD'}):{' '}
                  <strong>
                    {bootstrap?.liveWeatherStatus?.liveAvailable
                      ? `${bootstrap.liveWeatherStatus.sourceLabel}${bootstrap.liveWeatherStatus.currentObservation ? ` (${bootstrap.liveWeatherStatus.currentObservation.tempC}°C)` : ''}`
                      : 'Unavailable (using labelled simulated preset)'}
                  </strong>
                </p>
              </div>
            )}

            {wizStep === 8 && (
              <div className="space-y-2">
                <strong className="block">8. Decision Objective &amp; Plan Boundaries</strong>
                <p className="text-xs text-inkMuted">
                  Scenario results never modify live farm diary, weather records, or approved baseline plans unless you explicitly press &ldquo;Apply to my farm plan&rdquo;.
                </p>
              </div>
            )}

            {wizStep === 9 && (
              <div className="p-3.5 rounded-xl bg-surface border-2 border-brand space-y-2 text-xs">
                <strong className="text-sm block">9. Review &amp; Launch F.I.V.E.S.</strong>
                <div><strong>Mode:</strong> {simMode}</div>
                <div><strong>Location:</strong> {district} / {taluka} {pinCode ? `(${pinCode})` : ''} • Confirmed farm point: {locationConfirmed ? 'Yes' : 'Optional'}</div>
                <div><strong>Virtual Horizon:</strong> {startDate} ({totalDays} daily steps)</div>
                <div><strong>Scenario Preset:</strong> {(bootstrap?.presets || []).find((p) => p.code === presetCode)?.label || presetCode}</div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => launchSession(simMode, presetCode)}
                  className="w-full py-2.5 rounded-xl bg-brand text-white font-bold text-sm hover:bg-brandStrong"
                >
                  {busy ? 'Initializing Daily Snapshots...' : 'RUN SIMULATION'}
                </button>
              </div>
            )}
          </div>

          <div className="shrink-0 flex items-center justify-between pt-2 border-t border-borderLine">
            <button
              type="button"
              disabled={wizStep === 1}
              onClick={() => setWizStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-borderLine bg-surface text-xs font-semibold disabled:opacity-40 min-h-[34px]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            {wizStep < 9 ? (
              <button
                type="button"
                onClick={() => setWizStep((s) => Math.min(9, s + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-bold min-h-[34px]"
              >
                <span>Next Step</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => launchSession(simMode, presetCode)}
                className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-brand text-white text-xs font-bold min-h-[34px]"
              >
                <Play className="w-3.5 h-3.5" />
                <span>RUN SIMULATION</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Active 1-Screen F.I.V.E.S. Workspace (ZERO page-level horizontal/vertical scroll) */
        <>
          <div className="md:hidden shrink-0 grid grid-cols-4 gap-1 p-1 rounded-xl bg-card border border-borderLine">
            {[
              { id: 'field', label: 'Field' },
              { id: 'conditions', label: 'Conditions' },
              { id: 'timeline', label: 'Timeline' },
              { id: 'results', label: 'Results' }
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setMobileTab(tb.id)}
                className={`py-1 px-1.5 rounded-lg text-[11px] font-bold min-h-[34px] ${
                  mobileTab === tb.id ? 'bg-brand text-white' : 'text-ink'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2.5 overflow-hidden">
            {/* Left Virtual Field + Timeline Column */}
            <section
              className={`${
                mobileTab === 'field' || mobileTab === 'timeline' ? 'flex' : 'hidden md:flex'
              } md:col-span-7 flex-col justify-between p-2.5 rounded-xl bg-card border border-borderLine overflow-y-auto gap-2 min-h-0`}
            >
              {/* Status Indicators Strip */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge variant="info" label={snap?.provenance || 'SIMULATED'} />
                  <StatusBadge variant={riskVariant(activeRes?.riskBand)} label={`Risk: ${activeRes?.riskBand || 'Unknown'}`} />
                  <span className="px-2 py-0.5 rounded-full bg-surface border border-borderLine font-semibold">
                    Rain: {snap?.cumulativeRainMm ?? 0} mm total
                  </span>
                </div>
                <span className="font-bold text-brand">Est. Cost: {formatRs(snap?.totalCostPaise)}</span>
              </div>

              <div className={`${mobileTab === 'timeline' ? 'hidden md:block' : 'block'}`}>
                <FivesFieldSvg
                  snapshot={snap}
                  selectedPlotId={selectedPlotId}
                  onSelectPlot={(pid) => {
                    setSelectedPlotId(pid);
                    setChangePlotId(String(pid));
                  }}
                />
              </div>

              {/* Timeline Scrubber & Accelerated Playback Bar */}
              <div className="shrink-0 p-2 rounded-xl bg-surface border border-borderLine space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span>Virtual Timeline: {detail?.session?.virtual_current_date}</span>
                  <span>
                    Day {detail?.session?.current_day_index} / {detail?.session?.total_days}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Simulation timeline day"
                  min="0"
                  max={detail?.session?.total_days || 120}
                  value={detail?.session?.current_day_index || 0}
                  onChange={(e) => runControl('jump_day', { dayIndex: Number(e.target.value) })}
                  className="w-full min-h-0 accent-[var(--accent-green)] cursor-pointer"
                />
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (playing) {
                          setPlaying(false);
                          runControl('pause');
                        } else {
                          setPlaying(true);
                          runControl('resume');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand text-white text-xs font-bold min-h-[32px]"
                    >
                      {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{playing ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runControl('step_day')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-borderLine bg-card text-xs font-semibold min-h-[32px]"
                    >
                      <StepForward className="w-3.5 h-3.5" />
                      <span>+1d</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => runControl('step_week')}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-borderLine bg-card text-xs font-semibold min-h-[32px]"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      <span>+1wk</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 text-[11px]">
                    <span className="text-inkMuted font-semibold">Speed:</span>
                    {[1, 3, 7].map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => runControl('set_speed', { speedMultiplier: sp })}
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold min-h-[28px] ${
                          Number(detail?.session?.speed_multiplier) === sp
                            ? 'bg-brand text-white border-brand'
                            : 'bg-card border-borderLine'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>
                {snap?.pendingOperations?.length > 0 && (
                  <p className="text-[11px] text-inkMuted truncate">
                    <strong>Active step focus:</strong> {snap.pendingOperations.join(' • ')}
                  </p>
                )}
              </div>

              {mobileTab === 'timeline' && (
                <div className="md:hidden space-y-1.5 text-xs">
                  <strong className="block">Simulation Events ({detail?.events?.length || 0})</strong>
                  {(detail?.events || []).map((ev) => (
                    <div key={ev.id} className="p-2 rounded-lg bg-surface border border-borderLine">
                      <div className="flex justify-between gap-2 font-bold">
                        <span>Day {ev.virtualDayIndex} ({ev.virtualDate})</span>
                        <StatusBadge variant={ev.dataOrigin === 'unvalidated_experiment' ? 'urgent' : 'info'} label={ev.dataOrigin} />
                      </div>
                      <div className="text-inkMuted">{ev.title}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Right Interactive Conditions, Comparison & Events Panel */}
            <section
              className={`${
                mobileTab === 'conditions' || mobileTab === 'results' ? 'flex' : 'hidden md:flex'
              } md:col-span-5 flex-col p-2.5 rounded-xl bg-card border border-borderLine overflow-y-auto gap-2 min-h-0`}
            >
              <div className="hidden md:grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-surface border border-borderLine shrink-0 text-[11px] font-bold">
                {[
                  { id: 'results', label: 'Results & Compare' },
                  { id: 'change', label: 'Change Conditions' },
                  { id: 'events', label: `Events (${detail?.events?.length || 0})` }
                ].map((rt) => (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => setDesktopRightTab(rt.id)}
                    className={`py-1 px-2 rounded-md min-h-[30px] ${
                      desktopRightTab === rt.id ? 'bg-brand text-white' : 'text-ink'
                    }`}
                  >
                    {rt.label}
                  </button>
                ))}
              </div>

              {(desktopRightTab === 'results' && mobileTab !== 'conditions') || mobileTab === 'results' ? (
                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 rounded-lg bg-surface border border-borderLine">
                      <div className="text-[10px] text-inkMuted">Baseline v1 Net</div>
                      <div className="font-bold text-sm">{formatRs(baseRes?.costRevenueSummary?.expectedNetReturnPaise)}</div>
                      <div className="text-[10px] text-inkMuted">Risk: {baseRes?.riskBand || 'Unknown'}</div>
                    </div>
                    <div className="p-2 rounded-lg bg-surface border border-[var(--accent-amber)]">
                      <div className="text-[10px] text-inkMuted">Current {detail?.activeVersion?.label} Net</div>
                      <div className="font-bold text-sm">{formatRs(activeRes?.costRevenueSummary?.expectedNetReturnPaise)}</div>
                      <div className="text-[10px] text-inkMuted">Risk: {activeRes?.riskBand || 'Unknown'}</div>
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-surface border border-borderLine space-y-1">
                    <div className="font-bold">1. Target Achievement Probability</div>
                    <div className="text-inkMuted">
                      {activeRes?.threeMeasures?.targetAchievement?.available
                        ? `${activeRes.threeMeasures.targetAchievement.probabilityPct}% (${activeRes.threeMeasures.targetAchievement.targetDefinition})`
                        : `Unavailable — ${activeRes?.threeMeasures?.targetAchievement?.reasonUnavailable}`}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-borderLine space-y-1">
                    <div className="font-bold">2. Financial Loss Probability</div>
                    <div className="text-inkMuted">
                      {activeRes?.threeMeasures?.financialLoss?.available
                        ? `${activeRes.threeMeasures.financialLoss.probabilityPct}% (${activeRes.threeMeasures.financialLoss.lossDefinition})`
                        : `Unavailable — ${activeRes?.threeMeasures?.financialLoss?.reasonUnavailable}`}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-borderLine space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>3. Model Confidence (Evidence Only)</span>
                      <span className="text-brand">{activeRes?.threeMeasures?.modelConfidence?.scorePct ?? 0}/100</span>
                    </div>
                    <div className="text-[11px] text-inkMuted">
                      {activeRes?.threeMeasures?.modelConfidence?.band} — {activeRes?.threeMeasures?.modelConfidence?.label}
                    </div>
                  </div>

                  <div className="p-2 rounded-lg bg-surface border border-borderLine text-[11px] text-inkMuted">
                    <strong>Water Balance:</strong> {activeRes?.waterBalanceSummary?.note}
                  </div>

                  {detail?.session?.farm_id && (
                    <button
                      type="button"
                      onClick={() => setShowApplyModal(true)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brandStrong"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Apply to My Farm Plan (Requires Confirmation)</span>
                    </button>
                  )}
                </div>
              ) : null}

              {(desktopRightTab === 'change' && mobileTab !== 'results') || mobileTab === 'conditions' ? (
                <form onSubmit={handleApplyMidRunChange} className="space-y-2.5 text-xs">
                  <div className="p-2 rounded-lg bg-[var(--badge-amber-bg)] border border-[var(--accent-amber)] text-[11px] font-semibold">
                    Change applies forward from <strong>{detail?.session?.virtual_current_date}</strong> (Day {detail?.session?.current_day_index}). Earlier snapshots remain intact.
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Mid-Run Action Type</label>
                    <select
                      value={changeEventType}
                      onChange={(e) => setChangeEventType(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-borderLine bg-surface font-semibold"
                    >
                      <option value="split_plot">Split Plot into Crop Block / Fallow</option>
                      <option value="change_crop">Change Crop Allocation (Rule Checked)</option>
                      <option value="merge_blocks">Merge Plot Blocks Back Together</option>
                      <option value="weather_rainfall">Add Mid-Season Rainfall Event</option>
                      <option value="water_change">Change Water Availability Factor</option>
                      <option value="power_change">Change Agricultural Power Impact %</option>
                      <option value="cost_price_change">Adjust Input Cost % / Sale Price %</option>
                      <option value="pest_concern">Report Crop-Health / Pest Concern</option>
                    </select>
                  </div>

                  {['split_plot', 'change_crop', 'merge_blocks', 'pest_concern'].includes(changeEventType) && (
                    <div>
                      <label className="block font-semibold mb-1">Target Plot</label>
                      <select value={changePlotId} onChange={(e) => setChangePlotId(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface">
                        {uniquePlots.map((up) => (
                          <option key={up.plotId} value={up.plotId}>{up.plotName}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {changeEventType === 'split_plot' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold mb-1">Split Block (acres)</label>
                        <input type="number" step="0.1" min="0.1" value={splitAcres} onChange={(e) => setSplitAcres(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-borderLine bg-surface" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Crop / Fallow</label>
                        <input type="text" value={changeCropName} onChange={(e) => setChangeCropName(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-borderLine bg-surface" />
                      </div>
                    </div>
                  )}

                  {changeEventType === 'change_crop' && (
                    <div>
                      <label className="block font-semibold mb-1">New Crop (checked against crop_rules)</label>
                      <input type="text" value={changeCropName} onChange={(e) => setChangeCropName(e.target.value)} placeholder="e.g., Soybean + Tur (4:2 Intercrop) or Cotton" className="w-full px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface" />
                    </div>
                  )}

                  {changeEventType === 'weather_rainfall' && (
                    <div>
                      <label className="block font-semibold mb-1">Add Rainfall (mm)</label>
                      <input type="number" min="1" max="300" value={changeRainMm} onChange={(e) => setChangeRainMm(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface" />
                    </div>
                  )}

                  {changeEventType === 'water_change' && (
                    <div>
                      <label className="block font-semibold mb-1">Water Availability Factor (0.2–1.0)</label>
                      <input type="number" step="0.05" min="0.2" max="1.0" value={changeWaterFactor} onChange={(e) => setChangeWaterFactor(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface" />
                    </div>
                  )}

                  {changeEventType === 'power_change' && (
                    <div>
                      <label className="block font-semibold mb-1">Power Outage / Shift Impact (%)</label>
                      <input type="number" min="0" max="100" value={changePowerPct} onChange={(e) => setChangePowerPct(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface" />
                    </div>
                  )}

                  {changeEventType === 'cost_price_change' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold mb-1">Input Cost %</label>
                        <input type="number" value={changeCostPct} onChange={(e) => setChangeCostPct(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-borderLine bg-surface" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Sale Price %</label>
                        <input type="number" value={changePricePct} onChange={(e) => setChangePricePct(e.target.value)} className="w-full px-2 py-1.5 rounded-lg border border-borderLine bg-surface" />
                      </div>
                    </div>
                  )}

                  <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-brand text-white font-bold">
                    <SplitSquareVertical className="w-4 h-4" />
                    <span>{busy ? 'Branching...' : `Apply Forward from ${detail?.session?.virtual_current_date}`}</span>
                  </button>
                </form>
              ) : null}

              {desktopRightTab === 'events' && mobileTab !== 'conditions' && mobileTab !== 'results' && (
                <div className="space-y-1.5 text-xs">
                  {(detail?.events || []).map((ev) => (
                    <div key={ev.id} className="p-2 rounded-lg bg-surface border border-borderLine">
                      <div className="flex justify-between gap-2 font-bold">
                        <span>Day {ev.virtualDayIndex} ({ev.virtualDate})</span>
                        <StatusBadge variant={ev.dataOrigin === 'unvalidated_experiment' ? 'urgent' : 'info'} label={ev.dataOrigin} />
                      </div>
                      <div className="text-inkMuted">{ev.title}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* Confirmation modal for applying F.I.V.E.S. outcome to real farm_plans */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-card border border-borderLine p-5 space-y-3 text-sm">
            <h2 className="font-bold text-base">Confirm Real Farm Plan Revision</h2>
            <p className="text-xs text-inkMuted">
              This creates a new immutable farmer-approved plan version from <strong>{detail?.activeVersion?.label}</strong> without deleting your original baseline or live farm logs.
            </p>
            <textarea
              rows={2}
              value={applyReason}
              onChange={(e) => setApplyReason(e.target.value)}
              placeholder="Reason for adopting this simulated plan..."
              className="w-full px-3 py-2 rounded-lg border border-borderLine bg-surface text-xs"
            />
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setShowApplyModal(false)} className="px-3 py-2 rounded-lg border border-borderLine text-xs font-semibold">
                {t('app.cancel')}
              </button>
              <button type="button" disabled={busy} onClick={handleApplyToRealPlan} className="px-4 py-2 rounded-lg bg-brand text-white text-xs font-bold">
                Confirm &amp; Approve Plan Version
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
