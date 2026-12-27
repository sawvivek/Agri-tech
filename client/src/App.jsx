import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { AppShell } from './components/AppShell.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';

const OnboardingPage = lazy(() => import('./pages/OnboardingPage.jsx').then((m) => ({ default: m.OnboardingPage })));
const FarmProfilePage = lazy(() => import('./pages/FarmProfilePage.jsx').then((m) => ({ default: m.FarmProfilePage })));
const CropPlannerPage = lazy(() => import('./pages/CropPlannerPage.jsx').then((m) => ({ default: m.CropPlannerPage })));
const WeatherWaterPage = lazy(() => import('./pages/WeatherWaterPage.jsx').then((m) => ({ default: m.WeatherWaterPage })));
const ScenarioLabPage = lazy(() => import('./pages/ScenarioLabPage.jsx').then((m) => ({ default: m.ScenarioLabPage })));
const FivesPage = lazy(() => import('./pages/FivesPage.jsx').then((m) => ({ default: m.FivesPage })));
const DiaryLedgerPage = lazy(() => import('./pages/DiaryLedgerPage.jsx').then((m) => ({ default: m.DiaryLedgerPage })));
const HarvestReviewPage = lazy(() => import('./pages/HarvestReviewPage.jsx').then((m) => ({ default: m.HarvestReviewPage })));
const DemoGuidePage = lazy(() => import('./pages/DemoGuidePage.jsx').then((m) => ({ default: m.DemoGuidePage })));

function LazyFallback() {
  const { t } = useTranslation();
  return <div className="py-12 text-center text-sm font-semibold text-inkMuted">{t('app.loading')}</div>;
}

function AppRoutes() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <AppShell>
        <div className="py-12 text-center text-sm font-semibold text-inkMuted">
          {t('app.loading')}
        </div>
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell>
        <Routes>
          <Route path="*" element={<LoginPage />} />
        </Routes>
      </AppShell>
    );
  }

  return (
    <Suspense fallback={<AppShell><LazyFallback /></AppShell>}>
      <Routes>
        <Route path="/" element={<AppShell><DashboardPage /></AppShell>} />
        <Route path="/onboarding" element={<AppShell><OnboardingPage /></AppShell>} />
        <Route path="/profile" element={<AppShell><FarmProfilePage /></AppShell>} />
        <Route path="/planner" element={<AppShell><CropPlannerPage /></AppShell>} />
        <Route path="/weather" element={<AppShell><WeatherWaterPage /></AppShell>} />
        <Route path="/simulator" element={<AppShell compactMode><ScenarioLabPage /></AppShell>} />
        <Route path="/fives" element={<AppShell compactMode><FivesPage /></AppShell>} />
        <Route path="/diary" element={<AppShell><DiaryLedgerPage /></AppShell>} />
        <Route path="/harvest" element={<AppShell><HarvestReviewPage /></AppShell>} />
        <Route path="/demo-guide" element={<AppShell><DemoGuidePage /></AppShell>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <NotificationProvider>
            <AppRoutes />
          </NotificationProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
