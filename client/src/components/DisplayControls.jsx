import React from 'react';
import { Sun, Moon, Eye, Contrast, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../context/ThemeContext.jsx';

const THEME_OPTIONS = [
  { id: 'day', Icon: Sun },
  { id: 'night', Icon: Moon },
  { id: 'sunlight', Icon: Eye },
  { id: 'low_light', Icon: Contrast }
];

const LANG_OPTIONS = [
  { code: 'mr', label: 'मराठी' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'en', label: 'English' }
];

export function DisplayControls({ compact = false, hideLanguageOnDesktop = false, onClose = null }) {
  const { t } = useTranslation();
  const { theme, contrast, language, changeTheme, changeContrast, changeLanguage } = useTheme();

  return (
    <div className="space-y-4">
      <div className={hideLanguageOnDesktop ? 'sm:hidden' : undefined}>
        <div className="flex items-center gap-2 text-sm font-semibold mb-2">
          <Languages className="w-4 h-4 text-brand" aria-hidden="true" />
          <span>{t('app.language')}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => changeLanguage(opt.code)}
              aria-pressed={language === opt.code}
              className={`px-3 py-2 rounded-lg border text-sm font-semibold transition ${
                language === opt.code
                  ? 'bg-brand text-white border-brand'
                  : 'bg-card border-borderLine text-ink hover:bg-muted'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 text-sm font-semibold mb-2">
          <Sun className="w-4 h-4 text-brand" aria-hidden="true" />
          <span>{t('app.themeAndDisplay')}</span>
        </div>
        <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'} gap-2`}>
          {THEME_OPTIONS.map(({ id, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => changeTheme(id)}
              aria-pressed={theme === id}
              className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs sm:text-sm font-semibold ${
                theme === id
                  ? 'bg-brand text-white border-brand'
                  : 'bg-card border-borderLine text-ink hover:bg-muted'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t(`themes.${id}`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-sm font-semibold mb-1">
          <label htmlFor="contrast-slider">{t('app.contrastLabel')}: {contrast}%</label>
          <button
            type="button"
            onClick={() => changeContrast(100)}
            className="text-xs underline text-brand px-2 py-1 min-h-0"
          >
            100%
          </button>
        </div>
        <input
          id="contrast-slider"
          type="range"
          min="80"
          max="130"
          step="5"
          value={contrast}
          onChange={(e) => changeContrast(Number(e.target.value))}
          className="w-full accent-[var(--accent-green)] cursor-pointer"
        />
        <p className="text-xs text-inkMuted mt-1">{t('app.contrastNote')}</p>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="w-full px-4 py-2 rounded-lg bg-brand text-white font-semibold"
        >
          {t('app.close')}
        </button>
      )}
    </div>
  );
}
