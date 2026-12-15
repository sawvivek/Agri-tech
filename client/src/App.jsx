import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import { AppShell } from './components/AppShell.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage.jsx';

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
    <Routes>
      <Route
        path="/"
        element={
          <AppShell>
            <DashboardPage />
          </AppShell>
        }
      />
      <Route
        path="/onboarding"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.onboarding')} description="Phase 2 module loading next." />
          </AppShell>
        }
      />
      <Route
        path="/profile"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.profile')} description="Phase 2 module loading next." />
          </AppShell>
        }
      />
      <Route
        path="/planner"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.planner')} description="Phase 3 module loading next." />
          </AppShell>
        }
      />
      <Route
        path="/weather"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.weather')} description="Phase 4 module loading next." />
          </AppShell>
        }
      />
      <Route
        path="/simulator"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.simulator')} description="Phase 5 module loading next." />
          </AppShell>
        }
      />
      <Route
        path="/diary"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.diary')} description="Phase 6 module loading next." />
          </AppShell>
        }
      />
      <Route
        path="/harvest"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.harvest')} description="Phase 7 module loading next." />
          </AppShell>
        }
      />
      <Route
        path="/demo-guide"
        element={
          <AppShell>
            <ModulePlaceholderPage title={t('nav.demoGuide')} description="Phase 8 guided demonstration panel." />
          </AppShell>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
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
