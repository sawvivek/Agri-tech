import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

test('Marathi, Hindi and English locale files share exact translation keys', () => {
  const en = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/locales/en/translation.json'), 'utf8'));
  const mr = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/locales/mr/translation.json'), 'utf8'));
  const hi = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/locales/hi/translation.json'), 'utf8'));

  const enKeys = flattenKeys(en);
  assert.deepEqual(flattenKeys(mr), enKeys);
  assert.deepEqual(flattenKeys(hi), enKeys);
});

test('Shared brand.json exists and has required keys', () => {
  const brand = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../shared/brand.json'), 'utf8'));
  assert.equal(brand.shortName, 'K.R.U.S.H.I');
  assert.ok(brand.fullName.length > 10);
});
