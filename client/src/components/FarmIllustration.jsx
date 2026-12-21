import React from 'react';

export function FarmIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 420 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`w-full h-24 rounded-xl overflow-hidden border border-borderLine/60 ${className}`}
      aria-hidden="true"
    >
      <rect width="420" height="110" fill="var(--bg-card)" opacity="0.5" />
      <circle cx="360" cy="28" r="16" fill="var(--accent-amber)" opacity="0.22" />
      <circle cx="360" cy="28" r="10" fill="var(--accent-amber)" opacity="0.55" />
      <path d="M0 78 Q95 54 205 70 T420 64 L420 110 L0 110 Z" fill="var(--accent-green)" opacity="0.14" />
      <path d="M0 86 Q130 68 250 82 T420 76 L420 110 L0 110 Z" fill="var(--accent-green)" opacity="0.24" />
      <path d="M0 95 Q110 85 230 94 T420 89 L420 110 L0 110 Z" fill="var(--accent-green)" opacity="0.4" />
      {/* Stylized crop sprouts */}
      <g stroke="var(--accent-green)" strokeWidth="2.2" strokeLinecap="round">
        <path d="M58 84 V68 M58 74 C52 70 50 65 56 64 M58 72 C64 68 66 63 60 62" />
        <path d="M112 81 V64 M112 71 C106 67 104 61 110 60 M112 69 C118 65 120 60 114 59" />
        <path d="M170 83 V66 M170 73 C164 69 162 63 168 62 M170 71 C176 67 178 62 172 61" />
        <path d="M268 85 V69 M268 75 C262 71 260 66 266 65 M268 73 C274 69 276 64 270 63" />
      </g>
    </svg>
  );
}
