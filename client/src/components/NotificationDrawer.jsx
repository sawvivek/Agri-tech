import React, { useState } from 'react';
import { Bell, Check, X, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNotifications } from '../context/NotificationContext.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function NotificationDrawer({ open, onClose }) {
  const { t } = useTranslation();
  const {
    items,
    unreadCount,
    preferences,
    markRead,
    markAllRead,
    dismissNotification,
    savePreferences
  } = useNotifications();
  const [showPrefs, setShowPrefs] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      role="dialog"
      aria-modal="true"
      aria-label={t('notifications.title')}
    >
      <div className="w-full max-w-md bg-card border-l border-borderLine h-full flex flex-col shadow-xl">
        <div className="flex items-center justify-between p-4 border-b border-borderLine">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-brand" aria-hidden="true" />
            <h2 className="font-bold text-lg">{t('notifications.title')}</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-muted font-semibold">
              {t('notifications.unread', { count: unreadCount })}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowPrefs((prev) => !prev)}
              className="p-2 rounded-lg hover:bg-muted text-ink"
              aria-label={t('notifications.preferences')}
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-muted text-ink"
              aria-label={t('app.close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {showPrefs ? (
          <div className="p-4 space-y-3 overflow-y-auto flex-1">
            <h3 className="font-semibold text-sm">{t('notifications.preferences')}</h3>
            {[
              { key: 'urgentEnabled', label: t('notifications.categories.urgent') },
              { key: 'attentionEnabled', label: t('notifications.categories.attention') },
              { key: 'infoEnabled', label: t('notifications.categories.info') },
              { key: 'favourableEnabled', label: t('notifications.categories.favourable') },
              { key: 'toastEnabled', label: 'Show important pop-up banners' }
            ].map((pref) => (
              <label
                key={pref.key}
                className="flex items-center justify-between p-3 rounded-lg border border-borderLine bg-surface cursor-pointer"
              >
                <span className="text-sm font-medium">{pref.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(preferences[pref.key])}
                  onChange={(e) => savePreferences({ ...preferences, [pref.key]: e.target.checked })}
                  className="w-5 h-5 accent-[var(--accent-green)]"
                />
              </label>
            ))}
            <button
              type="button"
              onClick={() => setShowPrefs(false)}
              className="w-full px-4 py-2 rounded-lg bg-brand text-white font-semibold"
            >
              {t('app.close')}
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {items.length > 0 && unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-borderLine bg-surface text-sm font-semibold hover:bg-muted"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{t('notifications.markAllRead')}</span>
              </button>
            )}

            {items.length === 0 ? (
              <p className="text-sm text-inkMuted text-center py-8">{t('notifications.empty')}</p>
            ) : (
              items.map((item) => (
                <article
                  key={item.id}
                  className={`p-3 rounded-xl border card-border space-y-2 ${
                    item.is_read ? 'bg-surface border-borderLine opacity-85' : 'bg-card border-brand'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <StatusBadge
                      variant={item.category}
                      label={t(`notifications.categories.${item.category}`, item.category)}
                    />
                    <span className="text-[11px] text-inkMuted">
                      {item.data_origin === 'demo_synthetic' ? 'Sample' : item.source_name || ''}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-ink">{item.title_text}</h3>
                  <p className="text-sm text-ink">{item.body_text}</p>
                  {item.why_it_matters && (
                    <p className="text-xs text-inkMuted">
                      <strong>Why it matters:</strong> {item.why_it_matters}
                    </p>
                  )}
                  {item.what_to_do && (
                    <p className="text-xs text-inkMuted">
                      <strong>What you can do:</strong> {item.what_to_do}
                    </p>
                  )}
                  {item.decision_deadline_text && (
                    <p className="text-xs text-inkMuted">
                      <strong>Timing:</strong> {item.decision_deadline_text}
                    </p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold min-h-0"
                      >
                        {t('notifications.markRead')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => dismissNotification(item.id)}
                      className="px-3 py-1.5 rounded-lg border border-borderLine text-xs font-semibold hover:bg-muted min-h-0"
                    >
                      {t('notifications.dismiss')}
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
