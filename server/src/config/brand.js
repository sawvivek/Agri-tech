import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const brandPath = path.resolve(__dirname, '../../../shared/brand.json');

export function loadBrandConfig() {
  const raw = fs.readFileSync(brandPath, 'utf8');
  return JSON.parse(raw);
}

export const brand = loadBrandConfig();
