import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { getEnvConfig } from '../config/env.js';
import { createDbPool } from './pool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.join(__dirname, 'migrations');

export function splitSqlStatements(sqlText) {
  const statements = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;

  for (let i = 0; i < sqlText.length; i += 1) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote && ch === '-' && next === '-') {
      inLineComment = true;
      i += 1;
      continue;
    }

    if (ch === "'" && !inDoubleQuote && sqlText[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
    } else if (ch === '"' && !inSingleQuote && sqlText[i - 1] !== '\\') {
      inDoubleQuote = !inDoubleQuote;
    }

    if (ch === ';' && !inSingleQuote && !inDoubleQuote) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

export async function runMigrations(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(64) NOT NULL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const existing = await db.query('SELECT version FROM schema_migrations');
  const appliedVersions = new Set(existing.map((row) => row.version));
  const appliedNow = [];

  for (const file of files) {
    const version = file.split('_')[0];
    if (appliedVersions.has(version)) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const statements = splitSqlStatements(sql);

    for (const stmt of statements) {
      await db.query(stmt);
    }

    await db.query('INSERT INTO schema_migrations (version, name) VALUES (?, ?)', [version, file]);
    appliedNow.push(file);
  }

  return appliedNow;
}

export async function ensureDatabaseExists(mysqlConfig) {
  const dbName = mysqlConfig.database;
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Invalid MySQL database name: ${dbName}`);
  }
  const isLocalHost = mysqlConfig.host === '127.0.0.1' || mysqlConfig.host === 'localhost';
  let conn;
  try {
    conn = await mysql.createConnection({
      host: mysqlConfig.host,
      port: mysqlConfig.port,
      user: mysqlConfig.user,
      password: mysqlConfig.password,
      allowPublicKeyRetrieval: isLocalHost,
      charset: 'utf8mb4'
    });
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } catch (err) {
    if (err.code !== 'ER_DBACCESS_DENIED_ERROR' && err.code !== 'ER_SPECIFIC_ACCESS_DENIED_ERROR') {
      throw err;
    }
  } finally {
    if (conn) await conn.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const env = getEnvConfig();
  ensureDatabaseExists(env.mysql)
    .then(async () => {
      const db = createDbPool(env.mysql);
      try {
        const applied = await runMigrations(db);
        console.log(
          applied.length
            ? `Applied migrations: ${applied.join(', ')}`
            : 'All migrations are already applied.'
        );
      } finally {
        await db.close();
      }
    })
    .catch((err) => {
      console.error('Migration failed:', err.message);
      process.exit(1);
    });
}
