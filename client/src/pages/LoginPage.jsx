import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  Smartphone,
  UserPlus,
  ChevronDown,
  ChevronUp,
  PlayCircle,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  CalendarRange,
  FlaskConical,
  Mic
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BRAND } from '../config/brand.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { FarmIllustration } from '../components/FarmIllustration.jsx';
import { AmbientBackgroundVideo } from '../components/AmbientBackgroundVideo.jsx';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
      const res = await login({
        identifierType: via,
        identifier: via === 'mobile' ? spec.mobile : spec.email,
        password: spec.password
      });
      if (variant === 'blank' && !res?.user?.onboardingCompleted) {
        navigate('/onboarding');
      } else {
        navigate('/');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Demo sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AmbientBackgroundVideo
      label="From Seed to Harvest — Farmer Story Background"
      className="max-w-6xl mx-auto"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left hero column */}
      <section className="lg:col-span-6 space-y-4">
        <div className="p-6 rounded-2xl bg-card/90 backdrop-blur-md border border-borderLine card-border space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {meta?.demoMode && <StatusBadge variant="attention" label={t('app.demoBadge')} />}
            <StatusBadge variant="favourable" label={t('app.farmerEmpowerment')} />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink leading-tight tracking-tight">
              {t('auth.welcomeTitle', { shortName: BRAND.shortName })}
            </h1>
            <p className="text-sm sm:text-base text-inkMuted leading-relaxed">
              {t('auth.welcomeSubtitle', { fullName: BRAND.fullName })}
            </p>
          </div>

          <FarmIllustration />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-card/90 border border-borderLine space-y-1.5">
              <span className="inline-flex p-1.5 rounded-lg bg-[var(--badge-green-bg)] text-brand">
                <CalendarRange className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="font-bold text-ink">Source-Verified Crops</div>
              <div className="text-inkMuted">ICAR-CRIDA &amp; Maharashtra agri rules</div>
            </div>
            <div className="p-3 rounded-xl bg-card/90 border border-borderLine space-y-1.5">
              <span className="inline-flex p-1.5 rounded-lg bg-[var(--badge-amber-bg)] text-[var(--accent-amber)]">
                <FlaskConical className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="font-bold text-ink">What-If Risk Tests</div>
              <div className="text-inkMuted">Safe monsoon, water &amp; price checks</div>
            </div>
            <div className="p-3 rounded-xl bg-card/90 border border-borderLine space-y-1.5">
              <span className="inline-flex p-1.5 rounded-lg bg-[var(--badge-blue-bg)] text-[var(--accent-blue)]">
                <Mic className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="font-bold text-ink">Voice Farm Diary</div>
              <div className="text-inkMuted">Marathi, Hindi &amp; English voice log</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-card/90 border border-borderLine text-xs text-inkMuted flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t('auth.noAadhaarNotice')}</span>
          </div>
        </div>
      </section>

      {/* Right auth & demo credentials column */}
      <section className="lg:col-span-6 space-y-4">
        {meta?.demoMode && (
          <div className="p-5 rounded-2xl bg-card/92 backdrop-blur-md border-2 border-brand card-border space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-base flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[var(--badge-green-bg)] text-brand">
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                </span>
                <span>{t('auth.demoShortcutsTitle')}</span>
              </h2>
            </div>
            <p className="text-xs text-inkMuted">{t('app.demoModeHint')}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting || !dbReady}
                onClick={() => handleQuickDemoLogin('filled', 'email')}
                className="krushi-btn-primary w-full py-3 disabled:opacity-50"
              >
                <PlayCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t('auth.enterFilledSample')}</span>
              </button>
              <button
                type="button"
                disabled={submitting || !dbReady}
                onClick={() => handleQuickDemoLogin('blank', 'mobile')}
                className="krushi-btn-secondary w-full py-3 disabled:opacity-50"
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
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-muted text-sm font-semibold text-ink"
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
                      className="p-3 rounded-xl bg-surface border border-borderLine space-y-1.5"
                    >
                      <p className="font-bold text-ink">
                        {cred.variant === 'filled' ? t('auth.filledAccountTitle') : t('auth.blankAccountTitle')}
                      </p>
                      <div className="font-mono break-all text-ink bg-card/70 p-2 rounded-lg border border-borderLine/60">
                        <div>Email: {cred.email}</div>
                        <div>Mobile ID: {cred.mobile}</div>
                        <div>Password: {cred.password}</div>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTab('email');
                            setIdentifier(cred.email);
                            setPassword(cred.password);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-borderLine bg-card text-xs font-semibold hover:bg-muted min-h-0"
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
                          className="px-2.5 py-1 rounded-lg border border-borderLine bg-card text-xs font-semibold hover:bg-muted min-h-0"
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

        <div className="p-5 sm:p-6 rounded-2xl bg-card/92 backdrop-blur-md border border-borderLine card-border space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface border border-borderLine">
            <button
              type="button"
              onClick={() => {
                setTab('email');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                tab === 'email' ? 'bg-brand text-white shadow-sm' : 'text-ink hover:bg-muted'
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
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                tab === 'mobile' ? 'bg-brand text-white shadow-sm' : 'text-ink hover:bg-muted'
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
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs sm:text-sm font-bold transition ${
                tab === 'register' ? 'bg-brand text-white shadow-sm' : 'text-ink hover:bg-muted'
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

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'register' ? (
              <>
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-bold uppercase tracking-wide text-inkMuted mb-1">
                    {t('auth.displayNameLabel')}
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="krushi-input"
                  />
                </div>
                <div>
                  <label htmlFor="reg-mobile" className="block text-xs font-bold uppercase tracking-wide text-inkMuted mb-1">
                    {t('auth.mobileLabel')}
                  </label>
                  <input
                    id="reg-mobile"
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="krushi-input"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-bold uppercase tracking-wide text-inkMuted mb-1">
                    {t('auth.optionalEmailLabel')}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={optionalEmail}
                    onChange={(e) => setOptionalEmail(e.target.value)}
                    className="krushi-input"
                  />
                </div>
                <div>
                  <label htmlFor="reg-lang" className="block text-xs font-bold uppercase tracking-wide text-inkMuted mb-1">
                    {t('app.language')}
                  </label>
                  <select
                    id="reg-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="krushi-input"
                  >
                    <option value="mr">मराठी (Marathi)</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="en">English</option>
                  </select>
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="login-id" className="block text-xs font-bold uppercase tracking-wide text-inkMuted mb-1">
                  {tab === 'mobile' ? t('auth.mobileLabel') : t('auth.emailLabel')}
                </label>
                <input
                  id="login-id"
                  type={tab === 'email' ? 'email' : 'text'}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={tab === 'email' ? 'latur.filled@demo.test' : '0000000001'}
                  className="krushi-input"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="block text-xs font-bold uppercase tracking-wide text-inkMuted mb-1">
                {t('auth.passwordLabel')}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="krushi-input"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !dbReady}
              className="krushi-btn-primary w-full py-3 disabled:opacity-50"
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
    </AmbientBackgroundVideo>
  );
}
