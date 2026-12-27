import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  Database,
  RotateCcw,
  ArrowRight,
  UserCheck,
  MapPin,
  CalendarRange,
  AlertTriangle,
  IndianRupee,
  Layers,
  Droplets,
  Target,
  CheckCircle2,
  Sparkles,
  Sprout
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AmbientBackgroundVideo } from '../components/AmbientBackgroundVideo.jsx';

function formatInr(paise) {
  if (paise === null || paise === undefined) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(paise) / 100);
}

const ARRANGEMENT_BAR_COLOR = {
  owned: 'bg-[var(--accent-green)]',
  leased: 'bg-[var(--accent-blue)]',
  family_managed: 'bg-brandStrong',
  sharecropped: 'bg-ink',
  other: 'bg-inkMuted'
};

export function DashboardPage() {
  const { t } = useTranslation();
  const { user, health, meta, resetDemo } = useAuth();
  const { refreshNotifications, pushToast } = useNotifications();
  const [confirmingReset, setConfirmingReset] = useState(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState({ weather: null, farm: null, plans: [], ops: null });

  const isBlank = user?.demoVariant === 'blank' && !user?.onboardingCompleted;

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiRequest('/api/weather/context').catch(() => null),
      apiRequest('/api/farm/profile').catch(() => null),
      apiRequest('/api/planner/plans').catch(() => null),
      apiRequest('/api/operations').catch(() => null)
    ]).then(([w, f, p, o]) => {
      setSummary({ weather: w, farm: f, plans: p?.plans || [], ops: o });
    });
  }, [user]);

  const handleReset = async (variant) => {
    setBusy(true);
    try {
      await resetDemo(variant);
      await refreshNotifications();
      const [w, f, p, o] = await Promise.all([
        apiRequest('/api/weather/context').catch(() => null),
        apiRequest('/api/farm/profile').catch(() => null),
        apiRequest('/api/planner/plans').catch(() => null),
        apiRequest('/api/operations').catch(() => null)
      ]);
      setSummary({ weather: w, farm: f, plans: p?.plans || [], ops: o });
      pushToast({
        category: 'info',
        title: t('dashboard.resetDemoTitle'),
        message: `Demo account (${variant}) reset to baseline seed.`
      });
    } finally {
      setBusy(false);
      setConfirmingReset(null);
    }
  };

  const topImpacts = (summary.weather?.impacts || []).slice(0, 3);
  const missingPrompts = (summary.farm?.missingPrompts || []).slice(0, 3);
  const upcomingOps = (summary.ops?.operations || [])
    .filter((op) => op.status === 'due' || op.status === 'delayed' || op.status === 'planned')
    .slice(0, 3);
  const plots = summary.farm?.plots || [];
  const totalAcres = Number(summary.farm?.totals?.totalCultivatedAcres || 0);

  return (
    <AmbientBackgroundVideo>
    <div className="space-y-6">
      <section className="p-5 sm:p-6 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {user?.demoVariant === 'filled' && (
                <StatusBadge variant="info" label={t('dashboard.demoSampleMarker')} />
              )}
              <StatusBadge
                variant={health?.database?.connected ? 'favourable' : 'urgent'}
                label={t('dashboard.dbConnected')}
              />
              <StatusBadge
                variant={summary.weather?.liveStatus?.liveAvailable ? 'favourable' : 'attention'}
                label={
                  summary.weather?.liveStatus?.liveAvailable
                    ? summary.weather.liveStatus.isOfficialImd
                      ? t('weather.liveConnected')
                      : `${summary.weather.liveStatus.providerName || 'Live Weather'} (${summary.weather.liveStatus.currentObservation?.tempC ?? '—'}°C, ${summary.weather.liveStatus.currentObservation?.precipMm ?? 0} mm)`
                    : t('weather.liveUnavailable')
                }
              />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              {t('dashboard.greeting', { name: user?.displayName })}
            </h1>
            <p className="text-sm text-inkMuted flex items-center gap-2">
              <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {t('dashboard.systemClock')}: {summary.weather?.actualClock?.istFormatted || health?.serverTimeIst || 'Asia/Kolkata'}
              </span>
            </p>
          </div>
          {!isBlank && (
            <Link to="/fives" className="krushi-btn-primary shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{t('fives.startCta')}</span>
            </Link>
          )}
        </div>

        {isBlank ? (
          <div className="p-4 rounded-xl bg-surface border-2 border-brand flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-ink">{t('dashboard.blankPromptTitle')}</h2>
              <p className="text-sm text-inkMuted">{t('dashboard.blankPromptDesc')}</p>
            </div>
            <Link to="/onboarding" className="krushi-btn-primary shrink-0">
              <UserCheck className="w-4 h-4" aria-hidden="true" />
              <span>{t('dashboard.startOnboarding')}</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-3.5 rounded-xl bg-surface/95 border border-borderLine flex items-center gap-3">
                <span className="p-2 rounded-xl bg-[var(--badge-green-bg)] text-brand shrink-0">
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-inkMuted">{t('farm.cultivatedTotal')}</div>
                  <div className="text-lg sm:text-xl font-extrabold text-brand">
                    {totalAcres} {t('farm.acresUnit')}
                  </div>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-surface/95 border border-borderLine flex items-center gap-3">
                <span className="p-2 rounded-xl bg-[var(--badge-blue-bg)] text-[var(--accent-blue)] shrink-0">
                  <Layers className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-inkMuted">Active Plots</div>
                  <div className="text-lg sm:text-xl font-extrabold">{summary.farm?.totals?.plotCount ?? 0}</div>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-surface/95 border border-borderLine flex items-center gap-3">
                <span className="p-2 rounded-xl bg-muted text-ink shrink-0">
                  <CalendarRange className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-inkMuted">Saved Plans</div>
                  <div className="text-lg sm:text-xl font-extrabold">{summary.plans.length}</div>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-surface/95 border border-borderLine flex items-center gap-3">
                <span className="p-2 rounded-xl bg-[var(--badge-green-bg)] text-brand shrink-0">
                  <IndianRupee className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-inkMuted">Recorded Expenses</div>
                  <div className="text-lg sm:text-xl font-extrabold">{formatInr(summary.ops?.ledgerSummary?.spentSoFarPaise || 0)}</div>
                </div>
              </div>
            </div>

            {plots.length > 0 && totalAcres > 0 && (
              <div className="p-3.5 rounded-xl bg-surface/95 border border-borderLine space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>Plot &amp; Arrangement Overview</span>
                  <Link to="/profile" className="inline-flex items-center gap-1 text-brand font-bold hover:underline min-h-0">
                    <span>View Plots</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
                <div className="w-full h-3 rounded-full bg-muted overflow-hidden flex gap-0.5">
                  {plots.map((pl) => {
                    const pct = Math.max(8, Math.round((Number(pl.normalized_acres) / totalAcres) * 100));
                    const barColor = ARRANGEMENT_BAR_COLOR[pl.cultivation_arrangement] || 'bg-brand';
                    return (
                      <div
                        key={pl.id}
                        style={{ width: `${pct}%` }}
                        className={`h-full ${barColor}`}
                        title={`${pl.plot_name}: ${Number(pl.normalized_acres)} ac (${pl.cultivation_arrangement})`}
                      />
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-inkMuted">
                  {plots.map((pl) => (
                    <span key={pl.id} className="inline-flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded-full ${ARRANGEMENT_BAR_COLOR[pl.cultivation_arrangement] || 'bg-brand'}`} />
                      <span>
                        <strong>{pl.plot_name}</strong> ({Number(pl.normalized_acres)} ac • {t(`farm.arrangements.${pl.cultivation_arrangement}`)})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {isBlank ? (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-1.5">
            <span className="inline-flex p-2 rounded-xl bg-[var(--badge-green-bg)] text-brand">
              <MapPin className="w-4 h-4" aria-hidden="true" />
            </span>
            <h3 className="font-bold text-sm">1. Plots Without Paperwork</h3>
            <p className="text-xs text-inkMuted">
              Record owned, leased, sharecropped, or family-managed land without Aadhaar or land title.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-1.5">
            <span className="inline-flex p-2 rounded-xl bg-[var(--badge-blue-bg)] text-[var(--accent-blue)]">
              <Droplets className="w-4 h-4" aria-hidden="true" />
            </span>
            <h3 className="font-bold text-sm">2. Water &amp; Power Context</h3>
            <p className="text-xs text-inkMuted">
              Unknown borewell depth, soil card, or power schedule never blocks your dashboard.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-1.5">
            <span className="inline-flex p-2 rounded-xl bg-muted text-ink">
              <Target className="w-4 h-4" aria-hidden="true" />
            </span>
            <h3 className="font-bold text-sm">3. Honest Decision Support</h3>
            <p className="text-xs text-inkMuted">
              Once plots are added, test source-verified crop options, monsoon delays, and farm costs.
            </p>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="p-5 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <Database className="w-5 h-5 text-brand" aria-hidden="true" />
                  <span>Top Plan-Related Items</span>
                </h2>
                <Link to="/planner" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline min-h-0">
                  <span>Review Plans</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </div>
              {topImpacts.length > 0 ? (
                <div className="space-y-2">
                  {topImpacts.map((imp) => (
                    <div
                      key={imp.id}
                      className={`p-3 rounded-xl bg-surface border border-borderLine border-l-4 text-xs space-y-1.5 ${
                        imp.severity === 'urgent'
                          ? 'border-l-[var(--accent-red)]'
                          : imp.severity === 'favourable'
                            ? 'border-l-[var(--accent-green)]'
                            : 'border-l-[var(--accent-amber)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge variant={imp.severity} label={t(`notifications.categories.${imp.severity}`)} />
                          {imp.affected_crop_name && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-borderLine bg-muted text-ink text-xs font-semibold">
                              <Sprout className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
                              <span>{imp.affected_crop_name}</span>
                            </span>
                          )}
                        </div>
                        <span className="text-inkMuted">{imp.plot_name}</span>
                      </div>
                      <p className="font-semibold">{imp.what_changed}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2 text-xs text-inkMuted">
                  <p>
                    Cultivated area: <strong>{totalAcres} acres</strong> across{' '}
                    <strong>{summary.farm?.totals?.plotCount || 0} plots</strong>. Saved plans: <strong>{summary.plans.length}</strong>.
                  </p>
                  <Link to="/weather" className="inline-flex items-center gap-1 text-brand font-bold hover:underline min-h-0">
                    <span>Check weather, water &amp; power context</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </section>

            <section className="p-5 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-[var(--accent-amber)]" aria-hidden="true" />
                  <span>Missing or Stale Information</span>
                </h2>
                <Link to="/profile" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline min-h-0">
                  <span>Update Farm</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </div>
              {missingPrompts.length === 0 ? (
                <p className="text-xs text-inkMuted">All core profile sections are recorded.</p>
              ) : (
                <ul className="space-y-2 text-xs text-inkMuted">
                  {missingPrompts.map((mp) => (
                    <li key={mp.key} className="p-2.5 rounded-xl bg-surface border border-borderLine flex items-start gap-2">
                      <span className="w-2 h-2 rounded-full bg-[var(--accent-amber)] mt-1.5 shrink-0" />
                      <span>{mp.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {upcomingOps.length > 0 && (
            <section className="p-5 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-brand" aria-hidden="true" />
                  <span>Activities Due or Planned</span>
                </h2>
                <Link to="/diary" className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline min-h-0">
                  <span>Open Diary</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {upcomingOps.map((op) => (
                  <div key={op.id} className="p-3 rounded-xl bg-surface border border-borderLine space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="uppercase">{op.operation_type}</strong>
                      <StatusBadge variant={op.status === 'delayed' || op.status === 'due' ? 'attention' : 'info'} label={op.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-inkMuted">
                      <span>{op.plot_name || 'Farm-wide'}</span>
                      {op.crop_name && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-borderLine bg-muted text-ink font-semibold">
                          {op.crop_name}
                        </span>
                      )}
                    </div>
                    {op.notes && <p className="text-inkMuted truncate">{op.notes}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {meta?.demoMode && user?.isDemo && (
        <section className="p-4 rounded-2xl bg-card/96 backdrop-blur-md border border-borderLine card-border space-y-3">
          <h2 className="font-bold text-sm">{t('dashboard.resetDemoTitle')}</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmingReset('filled')}
              className="krushi-btn-secondary krushi-btn-sm"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('dashboard.resetFilledBtn')}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmingReset('blank')}
              className="krushi-btn-secondary krushi-btn-sm"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('dashboard.resetBlankBtn')}</span>
            </button>
          </div>
          {confirmingReset && (
            <div className="p-3 rounded-xl bg-surface border border-[var(--accent-amber)] space-y-2">
              <p className="text-xs font-semibold">{t('dashboard.resetConfirmMsg')}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReset(confirmingReset)}
                  className="krushi-btn-primary krushi-btn-sm !bg-[var(--accent-amber)]"
                >
                  {t('app.confirm')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(null)}
                  className="krushi-btn-secondary krushi-btn-sm"
                >
                  {t('app.cancel')}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
    </AmbientBackgroundVideo>
  );
}
