import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CloudRain,
  Clock,
  Droplets,
  Zap,
  AlertTriangle,
  CalendarDays,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { useNotifications } from '../context/NotificationContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function WeatherWaterPage() {
  const { t } = useTranslation();
  const { refreshNotifications, pushToast } = useNotifications();
  const [ctx, setCtx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Farmer rainfall form
  const [rainMm, setRainMm] = useState('');
  const [rainNotes, setRainNotes] = useState('');

  // Resource event form
  const [eventKind, setEventKind] = useState('power_outage');
  const [waterSourceId, setWaterSourceId] = useState('');
  const [waterAvail, setWaterAvail] = useState('limited');
  const [powerStatus, setPowerStatus] = useState('outage');
  const [eventNotes, setEventNotes] = useState('');

  // Demo fixture selector
  const [fixtureCode, setFixtureCode] = useState('LATUR_DEMO_DELAYED_ONSET');

  const loadContext = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/weather/context');
      setCtx(data);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContext();
  }, []);

  const handleRecordRainfall = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const data = await apiRequest('/api/weather/record', {
        method: 'POST',
        body: { mode: 'farmer_rainfall', rainfallMm: Number(rainMm), notes: rainNotes }
      });
      setCtx(data);
      setRainMm('');
      setRainNotes('');
      await refreshNotifications();
      pushToast({ category: 'info', title: 'Rainfall recorded', message: 'Checked impact on your saved plans.' });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerDemoFixture = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      const data = await apiRequest('/api/weather/record', {
        method: 'POST',
        body: { mode: 'demo_fixture', fixtureCode }
      });
      setCtx(data);
      await refreshNotifications();
      pushToast({
        category: 'attention',
        title: 'Demo weather fixture loaded',
        message: 'Labelled "Demo weather data — not live". Live farm history remains untouched.'
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResourceEvent = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg('');
    try {
      const data = await apiRequest('/api/weather/resource-event', {
        method: 'POST',
        body: {
          eventKind,
          waterSourceId: eventKind === 'water_observation' && waterSourceId ? Number(waterSourceId) : null,
          availabilityRating: eventKind === 'water_observation' ? waterAvail : null,
          powerStatus: eventKind === 'power_outage' || eventKind === 'power_schedule_change' ? powerStatus : null,
          notes: eventNotes
        }
      });
      setCtx(data);
      setEventNotes('');
      await refreshNotifications();
      pushToast({ category: 'attention', title: 'Resource change recorded', message: 'Mapped against saved plots.' });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-inkMuted">{t('app.loading')}</div>;
  }

  return (
    <div className="space-y-6">
      {/* Live Clock & Honest IMD Provenance */}
      <section className="p-5 rounded-2xl hero-surface border border-borderLine card-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold flex items-center gap-2">
              <CloudRain className="w-6 h-6 text-brand" aria-hidden="true" />
              <span>{t('nav.weather')}</span>
            </h1>
            <p className="text-xs sm:text-sm text-inkMuted flex items-center gap-1.5 mt-1">
              <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Actual Time (Asia/Kolkata): {ctx?.actualClock?.istFormatted} • District: {ctx?.district}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={loadContext}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl krushi-btn-secondary text-xs font-semibold"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh Status</span>
          </button>
        </div>

        {ctx?.liveStatus?.liveAvailable ? (
          <div className="p-3 rounded-xl bg-[var(--badge-green-bg)] border border-[var(--accent-green)] text-sm">
            <StatusBadge variant="favourable" label={t('weather.liveConnected')} />
            <p className="mt-1 text-xs">{ctx.liveStatus.sourceLabel} — Retrieved {ctx.liveStatus.retrievedAtUtc}</p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[var(--badge-amber-bg)] border border-[var(--accent-amber)] space-y-1.5 text-sm">
            <StatusBadge variant="attention" label={t('weather.liveUnavailable')} />
            <p className="text-xs text-ink">{ctx?.liveStatus?.reason}</p>
            <p className="text-xs text-inkMuted">
              Any weather fixture below is explicitly marked <strong>Demo weather data — not live</strong> and never overwrites farmer rainfall observations.
            </p>
          </div>
        )}
      </section>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm">
          {errorMsg}
        </div>
      )}

      {/* Weather-to-Decision Plan Impacts */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-brand" aria-hidden="true" />
            <span>{t('weather.impactHeading')} ({ctx?.impacts?.length || 0})</span>
          </h2>
          <Link to="/simulator" className="inline-flex items-center gap-1 text-xs font-bold text-brand">
            <span>Open Scenario Lab</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {!ctx?.impacts?.length ? (
          <div className="p-4 rounded-2xl bg-card border border-borderLine text-sm text-inkMuted">
            No plan-affecting weather or water/power alerts recorded yet. Log farmer rainfall, a water/power event, or test a labelled demo weather fixture below.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ctx.impacts.map((imp) => {
              const sevBorder =
                imp.severity === 'urgent'
                  ? 'border-l-[var(--accent-red)]'
                  : imp.severity === 'attention'
                    ? 'border-l-[var(--accent-amber)]'
                    : imp.severity === 'favourable'
                      ? 'border-l-[var(--accent-green)]'
                      : 'border-l-[var(--accent-blue)]';
              return (
              <article key={imp.id} className={`p-4 rounded-2xl bg-card border border-borderLine border-l-4 ${sevBorder} card-border card-interactive space-y-2.5 text-xs`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge variant={imp.severity} label={imp.severity.toUpperCase()} />
                  <span className="font-semibold text-inkMuted">{imp.plot_name || 'Farm'} • {imp.affected_crop_name}</span>
                </div>
                <p className="text-sm font-bold text-ink">What changed: {imp.what_changed}</p>
                <p className="text-inkMuted"><strong>Why it matters:</strong> {imp.why_it_matters}</p>
                <div className="p-2.5 rounded-xl bg-surface border border-borderLine">
                  <strong>What can I do now:</strong>
                  <ul className="list-disc pl-4 text-inkMuted mt-1 space-y-0.5">
                    {(typeof imp.recommended_actions_json === 'string'
                      ? JSON.parse(imp.recommended_actions_json)
                      : (imp.recommended_actions_json || [])).map((act, i) => (
                        <li key={i}>{act}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-wrap justify-between gap-2 pt-1.5 border-t border-borderLine/60 text-[11px] text-inkMuted">
                  <span><strong>By when:</strong> {imp.decision_deadline_text}</span>
                  <span><strong>Source:</strong> {imp.reliability_label}</span>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Inputs: Farmer Rainfall, Demo Weather Fixture, Water/Power Event */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <form onSubmit={handleRecordRainfall} className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <h3 className="font-bold text-base">Record Farmer-Observed Rainfall</h3>
          <p className="text-xs text-inkMuted">Stored separately from IMD forecasts or demo fixtures.</p>
          <input
            type="number"
            step="0.5"
            min="0"
            required
            placeholder="Rainfall (mm)"
            value={rainMm}
            onChange={(e) => setRainMm(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm krushi-input"
          />
          <input
            type="text"
            placeholder="Field notes (optional)"
            value={rainNotes}
            onChange={(e) => setRainNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm krushi-input"
          />
          <button type="submit" disabled={busy} className="w-full px-4 py-2.5 rounded-xl krushi-btn-primary text-sm font-bold">
            Save Rainfall Observation
          </button>
        </form>

        <form onSubmit={handleResourceEvent} className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Zap className="w-4 h-4 text-brand" />
            <span>Update Water or Power Status</span>
          </h3>
          <select
            value={eventKind}
            onChange={(e) => setEventKind(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
          >
            <option value="power_outage">Electricity Outage</option>
            <option value="power_schedule_change">Power Schedule Shift</option>
            <option value="water_observation">Water Source Observation</option>
          </select>
          {eventKind === 'water_observation' ? (
            <>
              {ctx?.waterSources?.length > 0 && (
                <select
                  value={waterSourceId}
                  onChange={(e) => setWaterSourceId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
                >
                  <option value="">-- Select water source (optional) --</option>
                  {ctx.waterSources.map((ws) => (
                    <option key={ws.id} value={ws.id}>{ws.label} ({ws.availability_status})</option>
                  ))}
                </select>
              )}
              <select
                value={waterAvail}
                onChange={(e) => setWaterAvail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
              >
                <option value="unknown">Unknown</option>
                <option value="adequate">Adequate</option>
                <option value="limited">Limited</option>
                <option value="dry">Dry</option>
              </select>
            </>
          ) : (
            <select
              value={powerStatus}
              onChange={(e) => setPowerStatus(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            >
              <option value="outage">Unplanned Outage</option>
              <option value="shifted">Shifted Window (e.g., Night only)</option>
              <option value="intermittent">Intermittent</option>
              <option value="available">Available</option>
            </select>
          )}
          <input
            type="text"
            placeholder="Notes (e.g., 3-phase shifted to 11 PM)"
            value={eventNotes}
            onChange={(e) => setEventNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
          />
          <button type="submit" disabled={busy} className="w-full px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-bold">
            Record &amp; Check Plan Impact
          </button>
        </form>

        <div className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-base">Test Demo Weather Fixture</h3>
            <StatusBadge variant="simulated" label="NOT LIVE" />
          </div>
          <p className="text-xs text-inkMuted">
            Explicitly tagged <strong>Demo weather data — not live</strong> for offline demonstration.
          </p>
          <select
            value={fixtureCode}
            onChange={(e) => setFixtureCode(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
          >
            {ctx?.availableDemoFixtures?.map((fx) => (
              <option key={fx.fixtureCode} value={fx.fixtureCode}>
                {fx.fixtureCode.replace('LATUR_DEMO_', '')} ({fx.rainfallMm} mm)
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={handleTriggerDemoFixture}
            className="w-full px-4 py-2.5 rounded-xl border border-borderLine bg-surface text-sm font-bold hover:bg-muted"
          >
            Inject Labelled Demo Fixture
          </button>
        </div>
      </section>

      {/* Current Water Sources & Agricultural Power Context */}
      <section className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
        <h2 className="font-bold text-base">{t('weather.waterPowerSummary')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1.5">
            <strong className="block">Water Sources</strong>
            {!ctx?.waterSources?.length ? (
              <p className="text-inkMuted">No water sources recorded yet.</p>
            ) : (
              ctx.waterSources.map((ws) => (
                <div key={ws.id} className="p-2.5 rounded-xl bg-surface border border-borderLine flex items-center justify-between gap-2">
                  <span><strong>{ws.label}</strong> ({ws.source_type})</span>
                  <StatusBadge variant={ws.availability_status === 'unknown' ? 'unknown' : ws.availability_status === 'dry' ? 'urgent' : 'info'} label={ws.availability_status} />
                </div>
              ))
            )}
          </div>
          <div className="space-y-1.5">
            <strong className="block">Agricultural Electricity</strong>
            {!ctx?.electricityProfiles?.length ? (
              <p className="text-inkMuted">No agricultural electricity profile recorded yet.</p>
            ) : (
              ctx.electricityProfiles.map((ep) => (
                <div key={ep.id} className="p-2.5 rounded-xl bg-surface border border-borderLine space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="capitalize">{ep.supply_pattern.replace('_', ' ')}</strong>
                    <StatusBadge variant={ep.verification_status === 'unconfirmed' ? 'attention' : 'info'} label={ep.verification_status} />
                  </div>
                  {ep.schedule_notes && <p className="text-inkMuted">{ep.schedule_notes}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Seasonal Calendar & Weather Provenance History */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-brand" />
            <span>Season Calendar (Linked to Plans)</span>
          </h2>
          {!ctx?.seasonalCalendar?.length ? (
            <p className="text-xs text-inkMuted">No active plan allocations yet.</p>
          ) : (
            <div className="space-y-2">
              {ctx.seasonalCalendar.map((item) => (
                <div key={item.id} className="p-3 rounded-xl bg-surface border border-borderLine text-xs space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>{item.plot_name} — {item.crop_name_en || item.custom_crop_name}</span>
                    <span>{item.season}</span>
                  </div>
                  <p className="text-inkMuted">Sowing: {item.sowing_window || 'Unvalidated'}</p>
                  <p className="text-inkMuted">Harvest: {item.harvest_window || 'Unvalidated'}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Droplets className="w-5 h-5 text-brand" />
            <span>Weather Record Log (Provenance Preserved)</span>
          </h2>
          {!ctx?.weatherHistory?.length ? (
            <p className="text-xs text-inkMuted">No weather records saved yet.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {ctx.weatherHistory.map((wr) => (
                <div key={wr.id} className="p-3 rounded-xl bg-surface border border-borderLine text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge
                      variant={wr.is_live ? 'favourable' : wr.record_kind === 'farmer_rainfall' ? 'info' : 'simulated'}
                      label={wr.is_live ? 'LIVE IMD' : wr.record_kind}
                    />
                    <span className="text-inkMuted">{wr.rainfall_mm !== null ? `${wr.rainfall_mm} mm` : ''}</span>
                  </div>
                  <p className="font-semibold">{wr.summary_text}</p>
                  <p className="text-[11px] text-inkMuted">{wr.source_label} • Retrieved: {new Date(wr.retrieved_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
