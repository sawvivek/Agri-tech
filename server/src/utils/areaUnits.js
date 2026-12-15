import { AppError } from './errors.js';

/**
 * Standard Maharashtra land-area conversions to normalized acres.
 * Note: Regional bigha varies locally; we use the standard 0.625 acre reference
 * and store the farmer's original entered value & unit intact.
 */
export const AREA_TO_ACRES = {
  acre: 1,
  hectare: 2.4710538,
  guntha: 0.025,
  bigha: 0.625
};

export const ALLOWED_AREA_UNITS = new Set(Object.keys(AREA_TO_ACRES));

export function normalizeAreaToAcres(value, unit = 'acre') {
  if (!ALLOWED_AREA_UNITS.has(unit)) {
    throw new AppError(400, 'INVALID_AREA_UNIT', `Unsupported area unit: ${unit}`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0 || num > 100000) {
    throw new AppError(400, 'INVALID_AREA_VALUE', 'Area must be a positive number greater than 0.');
  }
  const factor = AREA_TO_ACRES[unit];
  return Number((num * factor).toFixed(4));
}

export function sumNormalizedAcres(items, field = 'normalized_acres') {
  const totalScaled = items.reduce((acc, item) => {
    const val = Number(item?.[field] ?? 0);
    return acc + Math.round(val * 10000);
  }, 0);
  return Number((totalScaled / 10000).toFixed(4));
}

export function validateAllocationWithinPlot({
  plotAcres,
  existingAllocatedAcres,
  newAllocatedAcres,
  allowOverAllocationConfirm = false
}) {
  const nextTotal = Number(((Math.round(existingAllocatedAcres * 10000) + Math.round(newAllocatedAcres * 10000)) / 10000).toFixed(4));
  const exceeds = nextTotal > Number(plotAcres) + 0.0001;
  if (exceeds && !allowOverAllocationConfirm) {
    return {
      ok: false,
      exceeds: true,
      nextTotal,
      plotAcres: Number(plotAcres)
    };
  }
  return { ok: true, exceeds, nextTotal, plotAcres: Number(plotAcres) };
}
