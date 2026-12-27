import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');

function walkSourceFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === 'uploads') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkSourceFiles(full));
    else if (/\.(js|jsx|ts|tsx|sql|json)$/.test(entry.name)) results.push(full);
  }
  return results;
}

test('No TypeScript files, Zod imports, or TODO stubs exist in source code', () => {
  const clientFiles = walkSourceFiles(path.join(repoRoot, 'client/src'));
  const serverFiles = walkSourceFiles(path.join(repoRoot, 'server/src'));
  const all = [...clientFiles, ...serverFiles];

  for (const f of all) {
    assert.ok(!f.endsWith('.ts') && !f.endsWith('.tsx'), `TypeScript file disallowed: ${f}`);
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/\bfrom\s+['"]zod['"]/.test(content), `Zod disallowed in ${f}`);
    assert.ok(!/\bTODO\b|\bFIXME\b/.test(content), `Unresolved TODO/FIXME found in ${f}`);
  }
});

test('No backend secrets, disallowed secondary AI keys, or VITE_ secret prefixes appear in client code', () => {
  const clientFiles = walkSourceFiles(path.join(repoRoot, 'client/src'));
  for (const f of clientFiles) {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/VITE_.*(?:API_KEY|SECRET|PASSWORD)/i.test(content), `Secret VITE_ variable in ${f}`);
    assert.ok(!/GROQ_API_KEY|IMD_API_KEY|AGMARKNET_API_KEY|OPENAI_API_KEY|MYSQL_PASSWORD/i.test(content), `Backend secret name leaked in ${f}`);
  }
  const serverFiles = walkSourceFiles(path.join(repoRoot, 'server/src'));
  for (const f of serverFiles) {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/OPENAI_API_KEY|api\.openai\.com/i.test(content), `Disallowed secondary AI provider OpenAI found in ${f}`);
  }
});

test('Client does not hardcode or display fabricated 78% success probabilities', () => {
  const clientFiles = walkSourceFiles(path.join(repoRoot, 'client/src'));
  for (const f of clientFiles) {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/78%\s*success/i.test(content), `Fabricated probability text found in ${f}`);
  }
});

test('Server SQL queries use parameterized placeholders and never interpolate req.body directly', () => {
  const serverFiles = walkSourceFiles(path.join(repoRoot, 'server/src'));
  for (const f of serverFiles) {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/db\.query\(\s*`[^`]*\$\{req\./.test(content), `Direct req interpolation in SQL in ${f}`);
  }
});
