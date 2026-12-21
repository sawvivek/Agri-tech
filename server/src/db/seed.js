import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvConfig } from '../config/env.js';
import { createDbPool } from './pool.js';
import { ensureDatabaseExists, runMigrations } from './migrate.js';
import { DEMO_ACCOUNTS, ensureDemoUserAccount, seedPhase2FilledFarm, seedPhase6FilledOperationsAndLedger, seedPhase7FilledHarvestAndReview } from './demoSeeds.js';
import { seedCropKnowledgeRegistry, seedPhase3FilledPlans } from './cropKnowledgeSeeds.js';
import { generateSeasonReviewAndNextDraft } from '../services/harvestMarketReviewService.js';

const __filename = fileURLToPath(import.meta.url);

export async function runSeed(db) {
  await runMigrations(db);
  await seedCropKnowledgeRegistry(db);
  const filled = await ensureDemoUserAccount(db, DEMO_ACCOUNTS.filled);
  const blank = await ensureDemoUserAccount(db, DEMO_ACCOUNTS.blank);
  const farmSeed = await seedPhase2FilledFarm(db, filled.userId);
  const planSeed = await seedPhase3FilledPlans(db, filled.userId);
  const opsSeed = await seedPhase6FilledOperationsAndLedger(db, filled.userId);
  const harvestSeed = await seedPhase7FilledHarvestAndReview(db, filled.userId);
  if (harvestSeed?.seeded) {
    await generateSeasonReviewAndNextDraft(db, filled.userId, getEnvConfig(), { season: 'Kharif', cropYear: '2026-27', confirmNextSeason: false });
  }
  return { filled, blank, farmSeed, planSeed, opsSeed, harvestSeed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const env = getEnvConfig();
  ensureDatabaseExists(env.mysql)
    .then(async () => {
      const db = createDbPool(env.mysql);
      try {
        const res = await runSeed(db);
        console.log('Seed completed:', JSON.stringify(res));
      } finally {
        await db.close();
      }
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exit(1);
    });
}
