import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function ModulePlaceholderPage({ title, description }) {
  return (
    <div className="p-6 rounded-2xl bg-card border border-borderLine space-y-3">
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-inkMuted">{description}</p>
      <Link to="/" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white text-sm font-semibold">
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Home</span>
      </Link>
    </div>
  );
}
