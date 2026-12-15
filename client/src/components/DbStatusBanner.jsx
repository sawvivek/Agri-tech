import React from 'react';
import { Database, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext.jsx';

export function DbStatusBanner() {
  const { t } = useTranslation();
  const { health, refreshHealthAndSession, reconnecting } = useAuth();

  if (!health) return null;
  if (health.database?.connected && health.database?.schemaReady) return null;

  const isSchemaMissing = health.database?.connected && !health.database?.schemaReady;

  return (
    <div
      role="alert"
      className="mx-auto max-w-5xl my-3 p-4 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-ink"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <Database className="w-6 h-6 text-[var(--accent-red)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-sm">
            <p className="font-bold text-[var(--accent-red)]">
              {isSchemaMissing ? t('app.dbNeedsMigrationTitle') : t('app.dbUnavailableTitle')}
            </p>
            <p className="text-ink">
              {health.database?.setupHint || 'Cannot reach local MySQL server.'}
            </p>
            <div className="text-xs font-mono bg-card/80 border border-borderLine rounded p-2 overflow-x-auto">
              1) Run server/db/sql/000_create_app_user_and_db.sql in MySQL
              <br />
              2) Copy .env.example to server/.env and enter your local app database credentials
              <br />
              3) Run: npm run migrate &amp;&amp; npm run seed
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={refreshHealthAndSession}
          disabled={reconnecting}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-card border border-borderLine text-sm font-semibold hover:bg-muted shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${reconnecting ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{t('app.retry')}</span>
        </button>
      </div>
    </div>
  );
}
