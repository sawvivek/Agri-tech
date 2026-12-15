import { AppError } from './errors.js';

export function rupeesToPaise(rupees) {
  if (rupees === null || rupees === undefined || rupees === '') return null;
  const num = Number(rupees);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(400, 'INVALID_MONEY', 'Rupee amount must be a valid non-negative number.');
  }
  return Math.round(num * 100);
}

export function sumPaise(values) {
  let total = 0;
  for (const val of values) {
    if (val === null || val === undefined) continue;
    const intVal = Number(val);
    if (!Number.isInteger(intVal)) {
      throw new AppError(500, 'MONEY_PRECISION_ERROR', 'Internal money calculation received non-integer paise.');
    }
    total += intVal;
  }
  return total;
}

export function multiplyPaiseByDecimal(paise, multiplier) {
  if (paise === null || paise === undefined) return null;
  const intPaise = Number(paise);
  const mult = Number(multiplier);
  if (!Number.isInteger(intPaise) || !Number.isFinite(mult)) {
    throw new AppError(400, 'INVALID_MONEY_MULTIPLY', 'Invalid money multiplication inputs.');
  }
  return Math.round(intPaise * mult);
}

export function formatInrFromPaise(paise) {
  if (paise === null || paise === undefined) return 'Not enough data';
  const rupees = Number(paise) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(rupees) ? 0 : 2
  }).format(rupees);
}
