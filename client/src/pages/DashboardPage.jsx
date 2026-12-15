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
  CloudRain,
  FlaskConical,
  BookOpen,
  PackageCheck,
  AlertTriangle
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function DashboardPage() {
  const { t } = useTranslation();
  const { user, health, meta, resetDemo } = useAuth();
  const { refreshNotifications, pushToast } = useNotifications();
  const [confirmingReset, setConfirmingReset] = useState(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState({ weather: null, farm: null, plans: [] });

  const isBlank = user?.demoVariant === 'blank' && !user?.onboardingCompleted;

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiRequest('/api/weather/context').catch(() => null),
      apiRequest('/api/farm/profile').catch(() => null),
      apiRequest('/api/planner/plans').catch(() => null)
    ]).then(([w, f, p]) => {
      setSummary({ weather: w, farm: f, plans: p?.plans || [] });
    });
  }, [user]);

  const handleReset = async (variant) => {
    setBusy(true);
    try {
      await resetDemo(variant);
      await refreshNotifications();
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

  const modules = [
    { to: '/onboarding', title: t('nav.onboarding'), Icon: UserCheck, desc: 'Step-by-step farm setup' },
    { to: '/profile', title: t('nav.profile'), Icon: MapPin, desc: 'Plots, water & power profile' },
    { to: '/planner', title: t('nav.planner'), Icon: CalendarRange, desc: 'Source-verified crop comparison' },
    { to: '/weather', title: t('nav.weather'), Icon: CloudRain, desc: 'Live weather, water & outages' },
    { to: '/simulator', title: t('nav.simulator'), Icon: FlaskConical, desc: 'What-if Scenario Lab' },
    { to: '/diary', title: t('nav.diary'), Icon: BookOpen, desc: 'Voice diary, health & ledger' },
    { to: '/harvest', title: t('nav.harvest'), Icon: PackageCheck, desc: 'Harvest, sales & season review' }
  ];

  const topImpacts = (summary.weather?.impacts || []).slice(0, 3);
  const missingPrompts = (summary.farm?.missingPrompts || []).slice(0, 3);

  return (
    <div className="space-y-6">
      <section className="p-5 rounded-2xl bg-card border border-borderLine card-border flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {user?.demoVariant === 'filled' && (
              <StatusBadge variant="attention" label={t('dashboard.demoSampleMarker')} />
            )}
            <StatusBadge
              variant={health?.database?.connected ? 'favourable' : 'urgent'}
              label={t('dashboard.dbConnected')}
            />
            <StatusBadge
              variant={summary.weather?.liveStatus?.liveAvailable ? 'favourable' : 'attention'}
              label={summary.weather?.liveStatus?.liveAvailable ? 'Live IMD Weather' : 'Live Weather Unavailable'}
            />
          </div>
          <h1 className="text-2xl font-extrabold text-ink">
            {t('dashboard.greeting', { name: user?.displayName })}
          </h1>
          <p className="text-sm text-inkMuted flex items-center gap-2">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t('dashboard.systemClock')}: {summary.weather?.actualClock?.istFormatted || health?.serverTimeIst || 'Asia/Kolkata'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to={isBlank ? '/onboarding' : '/profile'}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand text-white font-bold text-sm hover:bg-brandStrong"
          >
            <span>{isBlank ? t('dashboard.startOnboarding') : t('nav.profile')}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {isBlank ? (
        <section className="p-6 rounded-2xl bg-card border-2 border-brand space-y-3">
          <h2 className="text-lg font-bold">{t('dashboard.blankPromptTitle')}</h2>
          <p className="text-sm text-inkMuted">{t('dashboard.blankPromptDesc')}</p>
          <Link
            to="/onboarding"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand text-white font-bold text-sm"
          >
            <UserCheck className="w-4 h-4" aria-hidden="true" />
            <span>{t('dashboard.startOnboarding')}</span>
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base flex items-center gap-2">
                <Database className="w-5 h-5 text-brand" aria-hidden="true" />
                <span>Top Plan-Related Items</span>
              </h2>
              <Link to="/planner" className="text-xs font-bold text-brand">Review Plans</Link>
            </div>
            {topImpacts.length > 0 ? (
              <div className="space-y-2">
                {topImpacts.map((imp) => (
                  <div key={imp.id} className="p-3 rounded-xl bg-surface border border-borderLine text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge variant={imp.severity} label={imp.affected_crop_name || imp.severity} />
                      <span className="text-inkMuted">{imp.plot_name}</span>
                    </div>
                    <p className="font-semibold">{imp.what_changed}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2 text-xs text-inkMuted">
                <p>
                  Cultivated area: <strong>{summary.farm?.totals?.totalCultivatedAcres || 0} acres</strong> across{' '}
                  <strong>{summary.farm?.totals?.plotCount || 0} plots</strong>. Saved plans: <strong>{summary.plans.length}</strong>.
                </p>
                <Link to="/weather" className="inline-flex items-center gap-1 text-brand font-bold">
                  <span>Check weather, water &amp; power context</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </section>

          <section className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[var(--accent-amber)]" aria-hidden="true" />
                <span>Missing or Stale Information</span>
              </h2>
              <Link to="/profile" className="text-xs font-bold text-brand">Update Farm</Link>
            </div>
            {missingPrompts.length === 0 ? (
              <p className="text-xs text-inkMuted">All core profile sections are recorded.</p>
            ) : (
              <ul className="list-disc pl-5 text-xs text-inkMuted space-y-1.5">
                {missingPrompts.map((mp) => (
                  <li key={mp.key}>{mp.message}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map(({ to, title, Icon, desc }) => (
          <Link
            key={to}
            to={to}
            className="p-4 rounded-2xl bg-card border border-borderLine card-border hover:border-brand transition flex items-start gap-3 no-underline text-ink"
          >
            <span className="p-2.5 rounded-xl bg-muted text-brand shrink-0">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="font-bold text-base truncate">{title}</h3>
              <p className="text-xs text-inkMuted mt-0.5">{desc}</p>
            </div>
          </Link>
        ))}
      </section>

      {meta?.demoMode && user?.isDemo && (
        <section className="p-4 rounded-2xl bg-surface border border-borderLine space-y-3">
          <h2 className="font-bold text-sm">{t('dashboard.resetDemoTitle')}</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmingReset('filled')}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-borderLine bg-card text-xs font-semibold hover:bg-muted"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('dashboard.resetFilledBtn')}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmingReset('blank')}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-borderLine bg-card text-xs font-semibold hover:bg-muted"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('dashboard.resetBlankBtn')}</span>
            </button>
          </div>
          {confirmingReset && (
            <div className="p-3 rounded-xl bg-card border border-[var(--accent-amber)] space-y-2">
              <p className="text-xs font-semibold">{t('dashboard.resetConfirmMsg')}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleReset(confirmingReset)}
                  className="px-3 py-1.5 rounded-lg bg-[var(--accent-amber)] text-white text-xs font-bold min-h-0"
                >
                  {t('app.confirm')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(null)}
                  className="px-3 py-1.5 rounded-lg border border-borderLine text-xs font-semibold min-h-0"
                >
                  {t('app.cancel')}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
