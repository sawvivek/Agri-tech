import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  Sparkles,
  HelpCircle
} from 'lucide-react';

const VARIANTS = {
  favourable: {
    bg: 'bg-[var(--badge-green-bg)] text-[var(--accent-green)] border-[var(--accent-green)]',
    Icon: CheckCircle2
  },
  success: {
    bg: 'bg-[var(--badge-green-bg)] text-[var(--accent-green)] border-[var(--accent-green)]',
    Icon: CheckCircle2
  },
  attention: {
    bg: 'bg-[var(--badge-amber-bg)] text-[var(--accent-amber)] border-[var(--accent-amber)]',
    Icon: AlertTriangle
  },
  warning: {
    bg: 'bg-[var(--badge-amber-bg)] text-[var(--accent-amber)] border-[var(--accent-amber)]',
    Icon: AlertTriangle
  },
  urgent: {
    bg: 'bg-[var(--badge-red-bg)] text-[var(--accent-red)] border-[var(--accent-red)]',
    Icon: ShieldAlert
  },
  danger: {
    bg: 'bg-[var(--badge-red-bg)] text-[var(--accent-red)] border-[var(--accent-red)]',
    Icon: ShieldAlert
  },
  info: {
    bg: 'bg-[var(--badge-blue-bg)] text-[var(--accent-blue)] border-[var(--accent-blue)]',
    Icon: Info
  },
  simulated: {
    bg: 'bg-[var(--badge-amber-bg)] text-[var(--accent-amber)] border-[var(--accent-amber)]',
    Icon: Sparkles
  },
  unknown: {
    bg: 'bg-muted text-inkMuted border-borderLine',
    Icon: HelpCircle
  }
};

export function StatusBadge({ variant = 'info', label, className = '' }) {
  const cfg = VARIANTS[variant] || VARIANTS.info;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold leading-tight ${cfg.bg} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
