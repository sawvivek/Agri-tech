import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enTranslation from './locales/en/translation.json';
import mrTranslation from './locales/mr/translation.json';
import hiTranslation from './locales/hi/translation.json';

const savedLang = typeof window !== 'undefined' ? window.localStorage.getItem('krushi_lang') : null;
const initialLang = ['mr', 'hi', 'en'].includes(savedLang) ? savedLang : 'mr';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: enTranslation },
    mr: { translation: mrTranslation },
    hi: { translation: hiTranslation }
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false
  }
});

export default i18n;
