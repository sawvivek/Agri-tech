import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvConfig } from '../config/env.js';
import { createDbPool } from './pool.js';
import { runMigrations } from './migrate.js';
import { DEMO_ACCOUNTS, ensureDemoUserAccount, seedPhase2FilledFarm, seedPhase6FilledOperationsAndLedger } from './demoSeeds.js';
import { seedCropKnowledgeRegistry, seedPhase3FilledPlans } from './cropKnowledgeSeeds.js';

const __filename = fileURLToPath(import.meta.url);

export async function runSeed(db) {
  await runMigrations(db);
  await seedCropKnowledgeRegistry(db);
  const filled = await ensureDemoUserAccount(db, DEMO_ACCOUNTS.filled);
  const blank = await ensureDemoUserAccount(db, DEMO_ACCOUNTS.blank);
  const farmSeed = await seedPhase2FilledFarm(db, filled.userId);
  const planSeed = await seedPhase3FilledPlans(db, filled.userId);
  const opsSeed = await seedPhase6FilledOperationsAndLedger(db, filled.userId);
  return { filled, blank, farmSeed, planSeed, opsSeed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const env = getEnvConfig();
  const db = createDbPool(env.mysql);
  runSeed(db)
    .then((res) => {
      console.log('Seed completed:', JSON.stringify(res));
      return db.close();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err.message);
      await db.close();
      process.exit(1);
    });
}
