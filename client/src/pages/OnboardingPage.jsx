import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Sprout,
  Droplets,
  Zap,
  Target,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  HelpCircle,
  Plus,
  LocateFixed
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function OnboardingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const { language, changeLanguage } = useTheme();

  const [step, setStep] = useState(1);
  const [locations, setLocations] = useState([]);
  const [farmData, setFarmData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');

  // Form states
  const [district, setDistrict] = useState('');
  const [taluka, setTaluka] = useState('');
  const [village, setVillage] = useState('');
  const [locationMethod, setLocationMethod] = useState('manual');
  const [approxAcres, setApproxAcres] = useState('');
  const [objective, setObjective] = useState('balance_risk_return');
  const [targetIncomeRs, setTargetIncomeRs] = useState('');

  // Quick add plot inside onboarding
  const [plotName, setPlotName] = useState('Plot 1');
  const [plotArea, setPlotArea] = useState('');
  const [plotUnit, setPlotUnit] = useState('acre');
  const [arrangement, setArrangement] = useState('owned');
  const [plotSoil, setPlotSoil] = useState('');

  // Quick add water & power
  const [waterType, setWaterType] = useState('borewell');
  const [waterLabel, setWaterLabel] = useState('Farm Borewell');
  const [waterAvailability, setWaterAvailability] = useState('unknown');
  const [powerPattern, setPowerPattern] = useState('unknown');
  const [powerHours, setPowerHours] = useState('');
  const [powerNotes, setPowerNotes] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest('/api/farm/locations/maharashtra'),
      apiRequest('/api/farm/profile')
    ])
      .then(([locRes, profRes]) => {
        setLocations(locRes.districts || []);
        setFarmData(profRes);
        const p = profRes.profile;
        if (p) {
          setStep(Math.min(7, Math.max(1, p.onboardingStep || 1)));
          setDistrict(p.district || '');
          setTaluka(p.taluka || '');
          setVillage(p.village || '');
          setLocationMethod(p.locationMethod || 'manual');
          setApproxAcres(p.approxCultivatedAcres ? String(p.approxCultivatedAcres) : '');
          setObjective(p.primaryObjective || 'balance_risk_return');
          setTargetIncomeRs(p.targetNetIncomePaise ? String(Math.round(p.targetNetIncomePaise / 100)) : '');
        }
      })
      .catch((err) => setErrorMsg(err.message))
      .finally(() => setLoading(false));
  }, []);

  const selectedDistrictObj = locations.find((d) => d.district === district);
  const talukas = selectedDistrictObj?.talukas || [];

  const saveStep = async (nextStep, complete = false) => {
    setSaving(true);
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/farm/onboarding', {
        method: 'PUT',
        body: {
          primaryLanguage: language,
          onboardingStep: nextStep,
          onboardingCompleted: complete,
          state: 'Maharashtra',
          district: district || null,
          taluka: taluka || null,
          village: village || null,
          locationMethod: district ? locationMethod : 'none',
          approxCultivatedAcres: approxAcres ? Number(approxAcres) : null,
          primaryObjective: objective || null,
          targetNetIncomePaise: targetIncomeRs ? Math.round(Number(targetIncomeRs) * 100) : null
        }
      });
      setFarmData(updated);
      setUser((prev) => (prev ? { ...prev, onboardingStep: nextStep, onboardingCompleted: complete } : prev));
      if (complete) {
        navigate('/profile');
      } else {
        setStep(nextStep);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not save step.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus(t('onboarding.gpsDeclinedNote'));
      setLocationMethod('manual');
      return;
    }
    setGpsStatus('Checking optional browser location...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setLocationMethod('gps');
        setGpsStatus(`Location captured (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}). Select district/taluka below.`);
      },
      () => {
        setLocationMethod('manual');
        setGpsStatus(t('onboarding.gpsDeclinedNote'));
      },
      { timeout: 6000 }
    );
  };

  const handleAddPlot = async (e) => {
    e.preventDefault();
    if (!plotArea) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/farm/plots', {
        method: 'POST',
        body: {
          plotName,
          areaValue: Number(plotArea),
          areaUnit: plotUnit,
          cultivationArrangement: arrangement,
          villageLocation: village || null,
          soilType: plotSoil || null
        }
      });
      setFarmData(updated);
      setPlotName(`Plot ${(updated.plots?.length || 0) + 1}`);
      setPlotArea('');
      setPlotSoil('');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddWater = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/farm/water-sources', {
        method: 'POST',
        body: {
          sourceType: waterType,
          label: waterLabel,
          availabilityStatus: waterAvailability,
          quantityStatus: 'unknown'
        }
      });
      setFarmData(updated);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePower = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/farm/electricity-profiles', {
        method: 'POST',
        body: {
          supplyPattern: powerPattern,
          usualHoursPerDay: powerHours ? Number(powerHours) : null,
          scheduleNotes: powerNotes || null,
          verificationStatus: powerPattern === 'unknown' ? 'unconfirmed' : 'farmer_reported'
        }
      });
      setFarmData(updated);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-inkMuted">{t('app.loading')}</div>;
  }

  const totalSteps = 7;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="p-5 rounded-2xl hero-surface border border-borderLine card-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg sm:text-xl font-extrabold">{t('onboarding.title')}</h1>
          <StatusBadge variant="info" label={t('onboarding.stepOf', { step, total: totalSteps })} />
        </div>
        <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
          {[1, 2, 3, 4, 5, 6, 7].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStep(s)}
              className={`h-2.5 rounded-full min-h-0 transition ${
                s < step ? 'bg-brand' : s === step ? 'bg-brandStrong ring-2 ring-brand/30' : 'bg-muted'
              }`}
              title={`Step ${s}`}
            />
          ))}
        </div>
        <p className="text-xs text-inkMuted">
          Save &amp; resume anytime. Unknown details never block your farm dashboard.
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm">
          {errorMsg}
        </div>
      )}

      <div className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-4">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">{t('onboarding.step1Title')}</h2>
            <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted flex items-start gap-2">
              <HelpCircle className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <span><strong>{t('onboarding.whyUseful')}:</strong> {t('onboarding.step1Why')}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { code: 'mr', label: 'मराठी (Marathi)' },
                { code: 'hi', label: 'हिन्दी (Hindi)' },
                { code: 'en', label: 'English' }
              ].map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => changeLanguage(opt.code)}
                  className={`p-4 rounded-xl border font-bold text-sm ${
                    language === opt.code ? 'bg-brand text-white border-brand' : 'bg-surface border-borderLine'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <MapPin className="w-5 h-5 text-brand" aria-hidden="true" />
              <span>{t('onboarding.step2Title')}</span>
            </h2>
            <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted">
              <strong>{t('onboarding.whyUseful')}:</strong> {t('onboarding.step2Why')}
            </div>

            <button
              type="button"
              onClick={handleRequestGps}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-borderLine bg-surface text-sm font-semibold hover:bg-muted"
            >
              <LocateFixed className="w-4 h-4 text-brand" aria-hidden="true" />
              <span>{t('onboarding.useGps')}</span>
            </button>
            {gpsStatus && <p className="text-xs text-inkMuted">{gpsStatus}</p>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-district" className="block text-sm font-semibold mb-1">District (Maharashtra)</label>
                <select
                  id="ob-district"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setTaluka('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
                >
                  <option value="">-- Select District --</option>
                  {locations.map((d) => (
                    <option key={d.district} value={d.district}>{d.district}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ob-taluka" className="block text-sm font-semibold mb-1">Taluka</label>
                <select
                  id="ob-taluka"
                  value={taluka}
                  onChange={(e) => setTaluka(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
                >
                  <option value="">-- Select Taluka --</option>
                  {talukas.map((tk) => (
                    <option key={tk} value={tk}>{tk}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="ob-village" className="block text-sm font-semibold mb-1">Village (optional)</label>
              <input
                id="ob-village"
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                placeholder="Enter village name"
                className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold">{t('onboarding.step3Title')}</h2>
            <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted">
              <strong>{t('onboarding.whyUseful')}:</strong> {t('onboarding.step3Why')}
            </div>
            <div>
              <label htmlFor="ob-acres" className="block text-sm font-semibold mb-1">
                Approximate cultivated area (acres)
              </label>
              <input
                id="ob-acres"
                type="number"
                step="0.1"
                min="0"
                value={approxAcres}
                onChange={(e) => setApproxAcres(e.target.value)}
                placeholder="e.g., 5.5"
                className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Sprout className="w-5 h-5 text-brand" aria-hidden="true" />
              <span>{t('onboarding.step4Title')}</span>
            </h2>
            <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted">
              <strong>{t('onboarding.whyUseful')}:</strong> {t('onboarding.step4Why')}
            </div>

            {farmData?.plots?.length > 0 && (
              <div className="space-y-2">
                {farmData.plots.map((pl) => (
                  <div key={pl.id} className="p-3 rounded-xl bg-surface border border-borderLine flex items-center justify-between gap-2 text-sm">
                    <div>
                      <strong>{pl.plot_name}</strong> — {Number(pl.area_value)} {pl.area_unit} ({Number(pl.normalized_acres)} ac)
                    </div>
                    <StatusBadge variant="info" label={t(`farm.arrangements.${pl.cultivation_arrangement}`)} />
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddPlot} className="p-4 rounded-xl bg-surface border border-borderLine space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ob-pname" className="block text-xs font-semibold mb-1">Plot name</label>
                  <input
                    id="ob-pname"
                    type="text"
                    required
                    value={plotName}
                    onChange={(e) => setPlotName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  />
                </div>
                <div>
                  <label htmlFor="ob-parr" className="block text-xs font-semibold mb-1">Cultivation arrangement</label>
                  <select
                    id="ob-parr"
                    value={arrangement}
                    onChange={(e) => setArrangement(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  >
                    <option value="owned">{t('farm.arrangements.owned')}</option>
                    <option value="leased">{t('farm.arrangements.leased')}</option>
                    <option value="sharecropped">{t('farm.arrangements.sharecropped')}</option>
                    <option value="family_managed">{t('farm.arrangements.family_managed')}</option>
                    <option value="other">{t('farm.arrangements.other')}</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="ob-parea" className="block text-xs font-semibold mb-1">Area</label>
                  <input
                    id="ob-parea"
                    type="number"
                    step="0.01"
                    min="0.05"
                    required
                    value={plotArea}
                    onChange={(e) => setPlotArea(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  />
                </div>
                <div>
                  <label htmlFor="ob-punit" className="block text-xs font-semibold mb-1">Unit</label>
                  <select
                    id="ob-punit"
                    value={plotUnit}
                    onChange={(e) => setPlotUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  >
                    <option value="acre">Acre</option>
                    <option value="hectare">Hectare</option>
                    <option value="guntha">Guntha</option>
                    <option value="bigha">Bigha</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="ob-psoil" className="block text-xs font-semibold mb-1">Soil (optional)</label>
                  <input
                    id="ob-psoil"
                    type="text"
                    value={plotSoil}
                    onChange={(e) => setPlotSoil(e.target.value)}
                    placeholder="e.g., Medium black"
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold"
              >
                <Plus className="w-4 h-4" />
                <span>{t('farm.addPlot')}</span>
              </button>
            </form>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Droplets className="w-5 h-5 text-brand" aria-hidden="true" />
              <span>{t('onboarding.step5Title')}</span>
            </h2>
            <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted">
              <strong>{t('onboarding.whyUseful')}:</strong> {t('onboarding.step5Why')}
            </div>

            {farmData?.waterSources?.map((ws) => (
              <div key={ws.id} className="p-3 rounded-xl bg-surface border border-borderLine flex items-center justify-between text-sm">
                <span><strong>{ws.label}</strong> ({ws.source_type})</span>
                <StatusBadge variant="unknown" label={ws.availability_status} />
              </div>
            ))}

            <form onSubmit={handleAddWater} className="p-4 rounded-xl bg-surface border border-borderLine space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="ob-wtype" className="block text-xs font-semibold mb-1">Source type</label>
                  <select
                    id="ob-wtype"
                    value={waterType}
                    onChange={(e) => setWaterType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  >
                    <option value="rain">Rainfed only</option>
                    <option value="open_well">Open well</option>
                    <option value="borewell">Borewell</option>
                    <option value="farm_pond">Farm pond</option>
                    <option value="canal">Canal</option>
                    <option value="community">Community source</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ob-wlabel" className="block text-xs font-semibold mb-1">Label</label>
                  <input
                    id="ob-wlabel"
                    type="text"
                    required
                    value={waterLabel}
                    onChange={(e) => setWaterLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  />
                </div>
                <div>
                  <label htmlFor="ob-wavail" className="block text-xs font-semibold mb-1">Current availability</label>
                  <select
                    id="ob-wavail"
                    value={waterAvailability}
                    onChange={(e) => setWaterAvailability(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-borderLine bg-card"
                  >
                    <option value="unknown">I don&apos;t know (Unknown)</option>
                    <option value="adequate">Adequate</option>
                    <option value="limited">Limited</option>
                    <option value="dry">Dry</option>
                  </select>
                </div>
              </div>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold">
                <Plus className="w-4 h-4" />
                <span>{t('farm.addWater')}</span>
              </button>
            </form>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Zap className="w-5 h-5 text-brand" aria-hidden="true" />
              <span>{t('onboarding.step6Title')}</span>
            </h2>
            <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted">
              <strong>{t('onboarding.whyUseful')}:</strong> {t('onboarding.step6Why')}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ob-ppattern" className="block text-sm font-semibold mb-1">Agricultural pump supply</label>
                <select
                  id="ob-ppattern"
                  value={powerPattern}
                  onChange={(e) => setPowerPattern(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
                >
                  <option value="unknown">Unknown / Not confirmed</option>
                  <option value="intermittent">Intermittent</option>
                  <option value="day_shift">Day shift</option>
                  <option value="night_shift">Night shift</option>
                  <option value="rotational">Rotational</option>
                  <option value="varies">Varies</option>
                </select>
              </div>
              <div>
                <label htmlFor="ob-phours" className="block text-sm font-semibold mb-1">Approx hours/day (optional)</label>
                <input
                  id="ob-phours"
                  type="number"
                  step="0.5"
                  min="0"
                  max="24"
                  value={powerHours}
                  onChange={(e) => setPowerHours(e.target.value)}
                  placeholder="Leave blank if unknown"
                  className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
                />
              </div>
            </div>
            <div>
              <label htmlFor="ob-pnotes" className="block text-sm font-semibold mb-1">Schedule notes (optional)</label>
              <input
                id="ob-pnotes"
                type="text"
                value={powerNotes}
                onChange={(e) => setPowerNotes(e.target.value)}
                placeholder="e.g., 3-phase supply varies every week"
                className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
              />
            </div>
            <button
              type="button"
              onClick={handleSavePower}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-borderLine bg-surface font-semibold text-sm hover:bg-muted"
            >
              {t('farm.savePower')}
            </button>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Target className="w-5 h-5 text-brand" aria-hidden="true" />
              <span>{t('onboarding.step7Title')}</span>
            </h2>
            <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted">
              <strong>{t('onboarding.whyUseful')}:</strong> {t('onboarding.step7Why')}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                'balance_risk_return',
                'reduce_loss',
                'improve_earnings',
                'conserve_water',
                'maintain_plan'
              ].map((objKey) => (
                <button
                  key={objKey}
                  type="button"
                  onClick={() => setObjective(objKey)}
                  className={`p-3 rounded-xl border text-left text-sm font-semibold ${
                    objective === objKey ? 'bg-brand text-white border-brand' : 'bg-surface border-borderLine'
                  }`}
                >
                  {t(`farm.objectives.${objKey}`)}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="ob-target" className="block text-sm font-semibold mb-1">
                Optional target net income (₹ — leave blank if you prefer not to set)
              </label>
              <input
                id="ob-target"
                type="number"
                min="0"
                value={targetIncomeRs}
                onChange={(e) => setTargetIncomeRs(e.target.value)}
                placeholder="Optional (₹)"
                className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-borderLine">
          <div className="flex gap-2">
            {step > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-borderLine bg-surface text-sm font-semibold"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{t('onboarding.back')}</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => saveStep(Math.min(totalSteps, step + 1), step === totalSteps)}
              className="px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-inkMuted underline"
            >
              {t('onboarding.skipForNow')}
            </button>
          </div>

          {step < totalSteps ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveStep(step + 1, false)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brandStrong"
            >
              <span>{t('onboarding.saveAndNext')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => saveStep(totalSteps, true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brandStrong"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t('onboarding.finish')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
