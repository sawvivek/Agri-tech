import React, { useEffect, useRef, useState } from 'react';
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
  ChevronDown,
  WifiOff
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../config/brand.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { DisplayControls } from './DisplayControls.jsx';
import { NotificationDrawer } from './NotificationDrawer.jsx';
import { DbStatusBanner } from './DbStatusBanner.jsx';
import { ToastBanner } from './ToastBanner.jsx';

const LANG_PILLS = [
  { code: 'mr', short: 'मराठी' },
  { code: 'hi', short: 'हिन्दी' },
  { code: 'en', short: 'EN' }
];

export function AppShell({ children, compactMode = false }) {
  const { t } = useTranslation();
  const { user, meta, logout, isOnline, reconnecting } = useAuth();
  const { language, contrast, changeLanguage } = useTheme();
  const { unreadCount } = useNotifications();
  const location = useLocation();
  const [notifOpen, setNotifOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenuRef = useRef(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setDisplayOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onMouseDown = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  const primaryNavItems = [
    { to: '/', label: t('nav.home'), Icon: Home },
    { to: '/profile', label: t('nav.profile'), Icon: MapPin },
    { to: '/planner', label: t('nav.planner'), Icon: CalendarRange },
    { to: '/weather', label: t('nav.weather'), Icon: CloudRain },
    { to: '/simulator', label: t('nav.simulator'), Icon: FlaskConical },
    { to: '/diary', label: t('nav.diary'), Icon: BookOpen },
    { to: '/harvest', label: t('nav.harvest'), Icon: PackageCheck }
  ];

  const secondaryNavItems = [
    { to: '/onboarding', label: t('nav.onboarding'), Icon: UserCheck },
    ...(meta?.demoMode ? [{ to: '/demo-guide', label: t('nav.demoGuide'), Icon: Compass }] : [])
  ];

  const navItems = [...primaryNavItems, ...secondaryNavItems];
  const activeSecondary = secondaryNavItems.find((item) => item.to === location.pathname);

  const mobileDockItems = [
    { to: '/', label: t('nav.home'), Icon: Home },
    { to: '/profile', label: t('nav.profile'), Icon: MapPin },
    { to: '/planner', label: t('nav.planner'), Icon: CalendarRange },
    { to: '/simulator', label: t('nav.simulator'), Icon: FlaskConical },
    { to: '/diary', label: t('nav.diary'), Icon: BookOpen }
  ];

  return (
    <div
      className={`app-contrast-layer flex flex-col w-full overflow-x-hidden ${
        compactMode ? 'h-dvh max-h-dvh overflow-hidden' : 'min-h-screen'
      }`}
    >
      <header
        className={`shrink-0 sticky top-0 z-40 bg-card/95 backdrop-blur border-b border-borderLine shadow-sm px-3 sm:px-6 ${
          compactMode ? 'py-1.5' : 'py-2'
        }`}
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {user && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="lg:hidden p-2 rounded-xl border border-borderLine hover:bg-muted min-h-[38px]"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
            <Link to="/" title={BRAND.fullName} className="flex items-center gap-2 min-w-0 text-ink no-underline">
              <span className="p-1.5 sm:p-2 rounded-xl bg-brand text-white shadow-sm shrink-0">
                <Sprout className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-extrabold text-base sm:text-lg tracking-tight truncate">
                  {BRAND.shortName}
                </span>
                <span className="hidden xl:block text-[11px] text-inkMuted whitespace-nowrap">
                  {BRAND.fullName}
                </span>
              </span>
            </Link>
            {meta?.demoMode && (
              <span className="hidden lg:inline-block ml-1 shrink-0">
                <StatusBadge variant="attention" label={t('app.demoBadge')} />
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Single unified header language switcher (visible on all widths when logged out; compact modal on <sm when logged in) */}
            <div
              className={`${user ? 'hidden sm:flex' : 'flex'} items-center p-0.5 rounded-xl bg-surface border border-borderLine`}
              role="group"
              aria-label={t('app.language')}
            >
              {LANG_PILLS.map((pill) => (
                <button
                  key={pill.code}
                  type="button"
                  onClick={() => changeLanguage(pill.code)}
                  aria-pressed={language === pill.code}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold min-h-[34px] transition ${
                    language === pill.code ? 'bg-brand text-white' : 'text-ink hover:bg-muted'
                  }`}
                >
                  {pill.short}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setDisplayOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-borderLine bg-surface hover:bg-muted text-xs sm:text-sm font-semibold min-h-[38px]"
              aria-label={t('app.themeAndDisplay')}
            >
              <SlidersHorizontal className="w-4 h-4 text-brand" aria-hidden="true" />
              <span className={user ? 'hidden lg:inline' : 'hidden sm:inline'}>{t('app.themeAndDisplay')}</span>
              {contrast !== 100 && (
                <span className="text-[11px] font-bold text-brand">({contrast}%)</span>
              )}
            </button>

            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-borderLine bg-surface hover:bg-muted text-xs sm:text-sm font-semibold min-h-[38px]"
                  aria-label={t('notifications.title')}
                >
                  <Bell className="w-4 h-4 text-brand" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('notifications.title')}</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-red)] text-white text-[11px] font-bold leading-none">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-borderLine bg-surface hover:bg-muted text-xs sm:text-sm font-semibold min-h-[38px]"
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
            className={`hidden lg:flex items-center justify-between max-w-7xl mx-auto border-t border-borderLine/60 gap-1 ${
              compactMode ? 'mt-1.5 pt-1.5' : 'mt-2 pt-2'
            }`}
          >
            <div className="flex items-center gap-1 flex-wrap">
              {primaryNavItems.map(({ to, label, Icon }) => {
                const active = location.pathname === to;
                return (
                  <Link
                    key={to}
                    to={to}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap min-h-[36px] transition ${
                      active
                        ? 'bg-brand text-white shadow-sm'
                        : 'text-ink hover:bg-muted'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="relative shrink-0" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap min-h-[36px] border transition ${
                  activeSecondary
                    ? 'bg-brand text-white border-brand shadow-sm'
                    : 'bg-surface border-borderLine text-ink hover:bg-muted'
                }`}
              >
                {activeSecondary ? (
                  <activeSecondary.Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Compass className="w-3.5 h-3.5 shrink-0 text-brand" aria-hidden="true" />
                )}
                <span>{activeSecondary ? activeSecondary.label : t('nav.more')}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-52 rounded-xl bg-card border border-borderLine card-border shadow-xl p-1.5 space-y-1 z-50"
                >
                  {secondaryNavItems.map(({ to, label, Icon }) => {
                    const active = location.pathname === to;
                    return (
                      <Link
                        key={to}
                        to={to}
                        role="menuitem"
                        onClick={() => setMoreOpen(false)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold no-underline transition min-h-[38px] ${
                          active ? 'bg-brand text-white' : 'text-ink hover:bg-muted'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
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
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border ${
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
        <div role="status" className="shrink-0 bg-[var(--badge-amber-bg)] border-b border-[var(--accent-amber)] px-4 py-2 text-center text-xs sm:text-sm font-semibold flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" aria-hidden="true" />
          <span>{reconnecting ? t('app.reconnecting') : t('app.offlineBanner')}</span>
        </div>
      )}

      {displayOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('app.themeAndDisplay')}
        >
          <div className="w-full max-w-lg rounded-2xl bg-card border border-borderLine card-border p-5 shadow-2xl">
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
            <DisplayControls hideLanguageOnDesktop onClose={() => setDisplayOpen(false)} />
          </div>
        </div>
      )}

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      <ToastBanner />

      <main className={compactMode ? 'flex-1 min-h-0 w-full overflow-hidden flex flex-col' : 'flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-20 lg:pb-6'}>
        <DbStatusBanner />
        {children}
      </main>

      {!compactMode && user && (
        <nav
          aria-label="Mobile quick dock"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-card/95 backdrop-blur border-t border-borderLine grid grid-cols-5 gap-0.5 px-1 py-1"
        >
          {mobileDockItems.map(({ to, label, Icon }) => {
            const active = location.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl text-[10px] font-bold min-h-[48px] ${
                  active ? 'bg-brand text-white' : 'text-inkMuted hover:bg-muted'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{label}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {!compactMode && (
        <footer className="border-t border-borderLine bg-card px-4 py-3 text-xs text-inkMuted mb-14 lg:mb-0">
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
