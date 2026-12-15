import React from 'react';
import { X } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext.jsx';
import { StatusBadge } from './StatusBadge.jsx';

export function ToastBanner() {
  const { toasts, dismissToast } = useNotifications();
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="p-3 rounded-xl border border-borderLine bg-card shadow-lg flex items-start justify-between gap-2"
        >
          <div className="space-y-1">
            <StatusBadge variant={toast.category} label={toast.title || toast.category} />
            {toast.message && <p className="text-sm text-ink">{toast.message}</p>}
          </div>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            className="p-1.5 rounded hover:bg-muted min-h-0"
            aria-label="Dismiss alert"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
