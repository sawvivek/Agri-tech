import brandJson from '@shared/brand.json';

export const BRAND = brandJson;

export function getBrandTitle(lang = 'en') {
  const tagline = BRAND.tagline?.[lang] || BRAND.tagline?.en || '';
  return `${BRAND.shortName} — ${BRAND.fullName}${tagline ? ` | ${tagline}` : ''}`;
}
