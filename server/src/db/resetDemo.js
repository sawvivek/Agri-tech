import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getEnvConfig } from '../config/env.js';
import { createDbPool } from './pool.js';
import { DEMO_ACCOUNTS, ensureDemoUserAccount, seedPhase2FilledFarm, seedPhase6FilledOperationsAndLedger, seedPhase7FilledHarvestAndReview } from './demoSeeds.js';
import { seedCropKnowledgeRegistry, seedPhase3FilledPlans } from './cropKnowledgeSeeds.js';
import { generateSeasonReviewAndNextDraft } from '../services/harvestMarketReviewService.js';
import { recordAuditEvent } from '../services/auditService.js';

const __filename = fileURLToPath(import.meta.url);

export async function resetDemoData(db, { target = 'all', confirmed = false, demoMode = true, isProduction = false } = {}) {
  if (isProduction || !demoMode) {
    throw new Error('Demo reset is disabled outside Demo Mode / in production.');
  }
  if (!confirmed) {
    throw new Error('Explicit confirmation required. Pass --confirm (or confirmed: true) to reset demo data.');
  }

  const variants = target === 'filled' ? ['filled'] : target === 'blank' ? ['blank'] : ['filled', 'blank'];
  const resetIds = [];

  for (const variant of variants) {
    const spec = DEMO_ACCOUNTS[variant];
    const existing = await db.query(
      'SELECT id FROM users WHERE is_demo = 1 AND demo_variant = ? LIMIT 1',
      [variant]
    );

    if (existing.length) {
      const existingId = existing[0].id;
      await db.query('DELETE FROM simulation_sessions WHERE user_id = ?', [existingId]);
      await db.query('DELETE FROM farms WHERE user_id = ?', [existingId]);
      await db.query('DELETE FROM weather_records WHERE user_id = ?', [existingId]);
      await db.query('DELETE FROM ml_training_runs WHERE user_id = ?', [existingId]);
      await db.query('DELETE FROM notifications WHERE user_id = ?', [existingId]);
      await db.query('DELETE FROM farmer_profiles WHERE user_id = ?', [existingId]);
      await db.query(
        'UPDATE users SET display_name = ?, preferred_language = ? WHERE id = ?',
        [spec.displayName, spec.preferredLanguage, existingId]
      );
    }

    const seeded = await ensureDemoUserAccount(db, spec);
    if (variant === 'filled') {
      await seedCropKnowledgeRegistry(db);
      await seedPhase2FilledFarm(db, seeded.userId);
      await seedPhase3FilledPlans(db, seeded.userId);
      await seedPhase6FilledOperationsAndLedger(db, seeded.userId);
      const hSeed = await seedPhase7FilledHarvestAndReview(db, seeded.userId);
      if (hSeed?.seeded) {
        await generateSeasonReviewAndNextDraft(db, seeded.userId, getEnvConfig(), { season: 'Kharif', cropYear: '2026-27', confirmNextSeason: false });
      }
    }
    await recordAuditEvent(db, {
      userId: seeded.userId,
      actorUserId: seeded.userId,
      entityType: 'demo_reset',
      entityId: seeded.userId,
      action: 'reset_demo_to_seed',
      summary: `Reset ${variant} demo account to clean seed state`,
      dataOrigin: spec.dataOrigin
    });
    resetIds.push({ variant, userId: seeded.userId });
  }

  return resetIds;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = process.argv.slice(2);
  const confirmed = args.includes('--confirm');
  const targetArg = args.find((a) => a.startsWith('--target='));
  const target = targetArg ? targetArg.split('=')[1] : 'all';

  const env = getEnvConfig();
  const db = createDbPool(env.mysql);

  resetDemoData(db, {
    target,
    confirmed,
    demoMode: env.demoMode,
    isProduction: env.isProduction
  })
    .then((result) => {
      console.log('Demo reset completed:', JSON.stringify(result));
      return db.close();
    })
    .catch(async (err) => {
      console.error('Demo reset aborted:', err.message);
      await db.close();
      process.exit(1);
    });
}
