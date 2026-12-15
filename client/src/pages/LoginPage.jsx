import React, { useState } from 'react';
import {
  Mail,
  Smartphone,
  UserPlus,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  Sparkles,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../config/brand.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { DisplayControls } from '../components/DisplayControls.jsx';

export function LoginPage() {
  const { t } = useTranslation();
  const { meta, login, register, health } = useAuth();
  const [tab, setTab] = useState('email'); // 'email' | 'mobile' | 'register'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [mobile, setMobile] = useState('');
  const [optionalEmail, setOptionalEmail] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('mr');
  const [showCreds, setShowCreds] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const dbReady = Boolean(health?.database?.connected && health?.database?.schemaReady);
  const demoCreds = meta?.demoCredentials || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (tab === 'register') {
        await register({
          displayName,
          mobile,
          email: optionalEmail || null,
          password,
          preferredLanguage
        });
      } else {
        await login({
          identifierType: tab === 'mobile' ? 'mobile' : 'email',
          identifier,
          password
        });
      }
    } catch (err) {
      setErrorMsg(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (variant, via = 'email') => {
    const spec = demoCreds.find((c) => c.variant === variant);
    if (!spec) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await login({
        identifierType: via,
        identifier: via === 'mobile' ? spec.mobile : spec.email,
        password: spec.password
      });
    } catch (err) {
      setErrorMsg(err.message || 'Demo sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start py-2">
      {/* Left welcome & display column */}
      <section className="lg:col-span-6 space-y-4">
        <div className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {meta?.demoMode && <StatusBadge variant="attention" label={t('app.demoBadge')} />}
            <StatusBadge variant="favourable" label={t('app.farmerEmpowerment')} />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink leading-tight">
            {t('auth.welcomeTitle', { shortName: BRAND.shortName })}
          </h1>
          <p className="text-sm sm:text-base text-inkMuted leading-relaxed">
            {t('auth.welcomeSubtitle', { fullName: BRAND.fullName })}
          </p>
          <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs text-inkMuted flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t('auth.noAadhaarNotice')}</span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-card border border-borderLine card-border">
          <DisplayControls compact />
        </div>
      </section>

      {/* Right auth & demo credentials column */}
      <section className="lg:col-span-6 space-y-4">
        {meta?.demoMode && (
          <div className="p-4 rounded-2xl bg-card border border-brand card-border space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-base flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-brand" aria-hidden="true" />
                <span>{t('auth.demoShortcutsTitle')}</span>
              </h2>
            </div>
            <p className="text-xs text-inkMuted">{t('app.demoModeHint')}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting || !dbReady}
                onClick={() => handleQuickDemoLogin('filled', 'email')}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand text-white font-bold text-sm hover:bg-brandStrong disabled:opacity-50"
              >
                <PlayCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('auth.enterFilledSample')}</span>
              </button>
              <button
                type="button"
                disabled={submitting || !dbReady}
                onClick={() => handleQuickDemoLogin('blank', 'mobile')}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-borderLine bg-surface text-ink font-bold text-sm hover:bg-muted disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('auth.startBlankProfile')}</span>
              </button>
            </div>

            <div className="border-t border-borderLine pt-2">
              <button
                type="button"
                onClick={() => setShowCreds((prev) => !prev)}
                aria-expanded={showCreds}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted text-sm font-semibold text-ink"
              >
                <span>{t('auth.credentialsToggle')}</span>
                {showCreds ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showCreds && (
                <div className="mt-2 space-y-2.5 text-xs">
                  <p className="text-inkMuted">{t('auth.copyNotice')}</p>
                  {demoCreds.map((cred) => (
                    <div
                      key={cred.variant}
                      className="p-3 rounded-xl bg-surface border border-borderLine space-y-1"
                    >
                      <p className="font-bold text-ink">
                        {cred.variant === 'filled' ? t('auth.filledAccountTitle') : t('auth.blankAccountTitle')}
                      </p>
                      <div className="font-mono break-all text-ink">
                        <div>Email: {cred.email}</div>
                        <div>Mobile ID: {cred.mobile}</div>
                        <div>Password: {cred.password}</div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setTab('email');
                            setIdentifier(cred.email);
                            setPassword(cred.password);
                          }}
                          className="px-2.5 py-1 rounded border border-borderLine bg-card text-xs font-semibold min-h-0"
                        >
                          Fill Email Form
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTab('mobile');
                            setIdentifier(cred.mobile);
                            setPassword(cred.password);
                          }}
                          className="px-2.5 py-1 rounded border border-borderLine bg-card text-xs font-semibold min-h-0"
                        >
                          Fill Mobile Form
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface border border-borderLine">
            <button
              type="button"
              onClick={() => {
                setTab('email');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold ${
                tab === 'email' ? 'bg-brand text-white' : 'text-ink hover:bg-muted'
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t('auth.emailTab')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('mobile');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold ${
                tab === 'mobile' ? 'bg-brand text-white' : 'text-ink hover:bg-muted'
              }`}
            >
              <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t('auth.mobileTab')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold ${
                tab === 'register' ? 'bg-brand text-white' : 'text-ink hover:bg-muted'
              }`}
            >
              <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t('auth.registerTab')}</span>
            </button>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[var(--accent-red)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {tab === 'register' ? (
              <>
                <div>
                  <label htmlFor="reg-name" className="block text-sm font-semibold mb-1">
                    {t('auth.displayNameLabel')}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="reg-mobile" className="block text-sm font-semibold mb-1">
                    {t('auth.mobileLabel')}
                  </label>
                  <input
                    id="reg-mobile"
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-semibold mb-1">
                    {t('auth.optionalEmailLabel')}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={optionalEmail}
                    onChange={(e) => setOptionalEmail(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="reg-lang" className="block text-sm font-semibold mb-1">
                    {t('app.language')}
                  </label>
                  <select
                    id="reg-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-ink"
                  >
                    <option value="mr">मराठी (Marathi)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="login-id" className="block text-sm font-semibold mb-1">
                  {tab === 'mobile' ? t('auth.mobileLabel') : t('auth.emailLabel')}
                </label>
                <input
                  id="login-id"
                  type={tab === 'email' ? 'email' : 'text'}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={tab === 'email' ? 'latur.filled@demo.test' : '0000000001'}
                  className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-ink"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="block text-sm font-semibold mb-1">
                {t('auth.passwordLabel')}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-ink"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !dbReady}
              className="w-full px-4 py-3 rounded-xl bg-brand text-white font-bold hover:bg-brandStrong disabled:opacity-50"
            >
              {submitting
                ? t('app.loading')
                : tab === 'register'
                  ? t('auth.registerButton')
                  : t('auth.signInButton')}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
