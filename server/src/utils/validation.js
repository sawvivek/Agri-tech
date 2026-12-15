import { AppError } from './errors.js';

export const ALLOWED_LANGUAGES = new Set(['mr', 'hi', 'en']);
export const ALLOWED_THEMES = new Set(['day', 'night', 'sunlight', 'low_light']);

export function requireNonEmptyString(value, fieldName, maxLen = 255) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} must be at most ${maxLen} characters.`);
  }
  return trimmed;
}

export function optionalString(value, maxLen = 500) {
  if (value === undefined || value === null || value === '') return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLen) {
    throw new AppError(400, 'VALIDATION_ERROR', `Text value must be at most ${maxLen} characters.`);
  }
  return trimmed;
}

export function validatePositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} must be a positive integer.`);
  }
  return num;
}

export function validateOptionalNumber(value, fieldName, { min = -Infinity, max = Infinity } = {}) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} must be a valid number between ${min} and ${max}.`);
  }
  return num;
}

export function validateEnum(value, allowedSet, fieldName) {
  if (!allowedSet.has(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${fieldName}.`);
  }
  return value;
}

export function validateEmailIdentifier(raw) {
  const value = requireNonEmptyString(raw, 'email', 190).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please enter a valid email address.');
  }
  return value;
}

export function validateMobileIdentifier(raw) {
  const digits = requireNonEmptyString(raw, 'mobile', 32).replace(/[\s\-()]/g, '');
  if (!/^\+?\d{6,15}$/.test(digits)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please enter a valid mobile number or 10-digit demo identifier.');
  }
  return digits;
}
