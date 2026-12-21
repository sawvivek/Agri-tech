import React from 'react';
import { Sprout, Trees, Layers, Wheat, Sun, Droplets, AlertTriangle, Leaf } from 'lucide-react';

const CROP_STYLES = {
  soybean: { Icon: Sprout, bg: 'bg-[var(--badge-green-bg)] text-[var(--accent-green)] border-[var(--accent-green)]/30' },
  tur: { Icon: Trees, bg: 'bg-[var(--badge-amber-bg)] text-[var(--accent-amber)] border-[var(--accent-amber)]/30' },
  soybean_tur: { Icon: Layers, bg: 'bg-[var(--badge-green-bg)] text-[var(--accent-green)] border-[var(--accent-green)]/30' },
  gram: { Icon: Leaf, bg: 'bg-[var(--badge-amber-bg)] text-[var(--accent-amber)] border-[var(--accent-amber)]/30' },
  moog: { Icon: Sprout, bg: 'bg-[var(--badge-green-bg)] text-[var(--accent-green)] border-[var(--accent-green)]/30' },
  sorghum: { Icon: Wheat, bg: 'bg-[var(--badge-amber-bg)] text-[var(--accent-amber)] border-[var(--accent-amber)]/30' },
  groundnut: { Icon: Sun, bg: 'bg-[var(--badge-amber-bg)] text-[var(--accent-amber)] border-[var(--accent-amber)]/30' },
  sugarcane: { Icon: Droplets, bg: 'bg-[var(--badge-blue-bg)] text-[var(--accent-blue)] border-[var(--accent-blue)]/30' },
  saffron: { Icon: AlertTriangle, bg: 'bg-[var(--badge-red-bg)] text-[var(--accent-red)] border-[var(--accent-red)]/30' }
};

function resolveStyle(name = '') {
  const lower = String(name).toLowerCase();
  if (lower.includes('4:2') || (lower.includes('soybean') && lower.includes('tur'))) return CROP_STYLES.soybean_tur;
  if (lower.includes('soybean') || lower.includes('सोयाबीन')) return CROP_STYLES.soybean;
  if (lower.includes('tur') || lower.includes('pigeon') || lower.includes('तूर') || lower.includes('अरहर')) return CROP_STYLES.tur;
  if (lower.includes('gram') || lower.includes('chana') || lower.includes('हरभरा') || lower.includes('चना')) return CROP_STYLES.gram;
  if (lower.includes('moog') || lower.includes('मूग') || lower.includes('मूंग')) return CROP_STYLES.moog;
  if (lower.includes('jowar') || lower.includes('sorghum') || lower.includes('ज्वारी')) return CROP_STYLES.sorghum;
  if (lower.includes('groundnut') || lower.includes('भुईमूग')) return CROP_STYLES.groundnut;
  if (lower.includes('sugarcane') || lower.includes('ऊस')) return CROP_STYLES.sugarcane;
  if (lower.includes('saffron') || lower.includes('केशर')) return CROP_STYLES.saffron;
  return CROP_STYLES.soybean;
}

export function CropVisualChip({ name, size = 'md' }) {
  const { Icon, bg } = resolveStyle(name);
  const pad = size === 'sm' ? 'p-1.5 rounded-lg' : 'p-2 rounded-xl';
  const iconSz = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  return (
    <span className={`inline-flex items-center justify-center border shrink-0 ${pad} ${bg}`} aria-hidden="true">
      <Icon className={iconSz} />
    </span>
  );
}
