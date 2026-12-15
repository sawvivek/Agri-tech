import React, { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from './AuthContext.jsx';
import { getBrandTitle } from '../config/brand.js';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const { user, updatePreferences } = useAuth();
  const { i18n } = useTranslation();

  const [theme, setThemeState] = useState(() => {
    const saved = window.localStorage.getItem('krushi_theme');
    return ['day', 'night', 'sunlight', 'low_light'].includes(saved) ? saved : 'day';
  });

  const [contrast, setContrastState] = useState(() => {
    const saved = Number(window.localStorage.getItem('krushi_contrast') || 100);
    return Number.isFinite(saved) && saved >= 80 && saved <= 130 ? saved : 100;
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--app-contrast', `${contrast}%`);
    window.localStorage.setItem('krushi_theme', theme);
    window.localStorage.setItem('krushi_contrast', String(contrast));
  }, [theme, contrast]);

  useEffect(() => {
    document.documentElement.lang = i18n.language || 'mr';
    document.title = getBrandTitle(i18n.language || 'mr');
    window.localStorage.setItem('krushi_lang', i18n.language || 'mr');
  }, [i18n.language]);

  useEffect(() => {
    if (user) {
      if (user.uiThemePreference && user.uiThemePreference !== theme) {
        setThemeState(user.uiThemePreference);
      }
      if (user.uiContrastLevel && user.uiContrastLevel !== contrast) {
        setContrastState(user.uiContrastLevel);
      }
      if (user.preferredLanguage && user.preferredLanguage !== i18n.language) {
        i18n.changeLanguage(user.preferredLanguage);
      }
    }
    // Sync from authenticated user profile upon login only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const changeTheme = async (nextTheme) => {
    setThemeState(nextTheme);
    if (user) {
      await updatePreferences({ uiThemePreference: nextTheme }).catch(() => {});
    }
  };

  const changeContrast = async (nextContrast) => {
    const clamped = Math.min(130, Math.max(80, Number(nextContrast) || 100));
    setContrastState(clamped);
    if (user) {
      await updatePreferences({ uiContrastLevel: clamped }).catch(() => {});
    }
  };

  const changeLanguage = async (lang) => {
    await i18n.changeLanguage(lang);
    if (user) {
      await updatePreferences({ preferredLanguage: lang }).catch(() => {});
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        contrast,
        language: i18n.language,
        changeTheme,
        changeContrast,
        changeLanguage
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
