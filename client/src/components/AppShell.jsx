import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Sprout,
  Bell,
  SlidersHorizontal,
  LogOut,
  Menu,
  X,
  Home,
  UserCheck,
  MapPin,
  CalendarRange,
  CloudRain,
  FlaskConical,
  BookOpen,
  PackageCheck,
  Compass,
  WifiOff
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../config/brand.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { DisplayControls } from './DisplayControls.jsx';
import { NotificationDrawer } from './NotificationDrawer.jsx';
import { DbStatusBanner } from './DbStatusBanner.jsx';
import { ToastBanner } from './ToastBanner.jsx';

export function AppShell({ children, compactMode = false }) {
  const { t } = useTranslation();
  const { user, meta, logout, isOnline, reconnecting } = useAuth();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { to: '/', label: t('nav.home'), Icon: Home },
    { to: '/onboarding', label: t('nav.onboarding'), Icon: UserCheck },
    { to: '/profile', label: t('nav.profile'), Icon: MapPin },
    { to: '/planner', label: t('nav.planner'), Icon: CalendarRange },
    { to: '/weather', label: t('nav.weather'), Icon: CloudRain },
    { to: '/simulator', label: t('nav.simulator'), Icon: FlaskConical },
    { to: '/diary', label: t('nav.diary'), Icon: BookOpen },
    { to: '/harvest', label: t('nav.harvest'), Icon: PackageCheck },
    { to: '/demo-guide', label: t('nav.demoGuide'), Icon: Compass }
  ];

  return (
    <div className="app-contrast-layer flex flex-col min-h-screen w-full overflow-x-hidden">
      <header className="sticky top-0 z-40 bg-card border-b border-borderLine px-3 sm:px-6 py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {user && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden p-2 rounded-lg border border-borderLine hover:bg-muted"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
            <Link to="/" className="flex items-center gap-2 min-w-0 text-ink no-underline">
              <span className="p-2 rounded-xl bg-brand text-white shrink-0">
                <Sprout className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-extrabold text-base sm:text-lg tracking-tight truncate">
                  {BRAND.shortName}
                </span>
                <span className="hidden sm:block text-[11px] text-inkMuted truncate max-w-[260px]">
                  {BRAND.fullName}
                </span>
              </span>
            </Link>
            {meta?.demoMode && (
              <span className="hidden sm:inline-block ml-1">
                <StatusBadge variant="attention" label={t('app.demoBadge')} />
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDisplayOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-borderLine bg-surface hover:bg-muted text-xs sm:text-sm font-semibold"
              aria-label={t('app.themeAndDisplay')}
            >
              <SlidersHorizontal className="w-4 h-4 text-brand" aria-hidden="true" />
              <span className="hidden md:inline">{t('app.themeAndDisplay')}</span>
            </button>

            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-borderLine bg-surface hover:bg-muted text-xs sm:text-sm font-semibold"
                  aria-label={t('notifications.title')}
                >
                  <Bell className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span className="hidden sm:inline">{t('notifications.title')}</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-red)] text-white text-[11px] font-bold leading-none">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-borderLine bg-surface hover:bg-muted text-xs sm:text-sm font-semibold"
                  aria-label={t('app.logout')}
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden md:inline">{t('app.logout')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {user && (
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex max-w-7xl mx-auto mt-2 pt-2 border-t border-borderLine/60 gap-1 overflow-x-auto"
          >
            {navItems.map(({ to, label, Icon }) => {
              const active = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap min-h-[38px] ${
                    active
                      ? 'bg-brand text-white'
                      : 'text-ink hover:bg-muted'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        )}

        {user && mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden mt-2 pt-2 border-t border-borderLine grid grid-cols-2 sm:grid-cols-3 gap-2"
          >
            {navItems.map(({ to, label, Icon }) => {
              const active = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border ${
                    active
                      ? 'bg-brand text-white border-brand'
                      : 'bg-surface border-borderLine text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      {!isOnline && (
        <div role="status" className="bg-[var(--badge-amber-bg)] border-b border-[var(--accent-amber)] px-4 py-2 text-center text-xs sm:text-sm font-semibold flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" aria-hidden="true" />
          <span>{reconnecting ? t('app.reconnecting') : t('app.offlineBanner')}</span>
        </div>
      )}

      {displayOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('app.themeAndDisplay')}
        >
          <div className="w-full max-w-lg rounded-2xl bg-card border border-borderLine p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-lg">{t('app.themeAndDisplay')}</h2>
              <button
                type="button"
                onClick={() => setDisplayOpen(false)}
                className="p-2 rounded-lg hover:bg-muted"
                aria-label={t('app.close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <DisplayControls onClose={() => setDisplayOpen(false)} />
          </div>
        </div>
      )}

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      <ToastBanner />

      <main className={compactMode ? 'flex-1 w-full overflow-hidden' : 'flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4'}>
        <DbStatusBanner />
        {children}
      </main>

      {!compactMode && (
        <footer className="border-t border-borderLine bg-card px-4 py-3 text-xs text-inkMuted">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <span>
              <strong>{BRAND.shortName}</strong> ({BRAND.fullName}) — {t('app.farmerEmpowerment')}
            </span>
            <span>{t('app.greenGrowthNote')}</span>
          </div>
        </footer>
      )}
    </div>
  );
}
