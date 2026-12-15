import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  applyScenarioAsApprovedRevision,
  runAndPersistScenario,
  SCENARIO_PRESETS
} from '../services/riskEngine.js';
import { DEMO_SYNTHETIC_COHORT, trainAndEvaluateSeasonalModel } from '../services/mlAdapter.js';

export function createSimulatorRouter({ db, env }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/presets', (_req, res) => {
    res.json({ presets: Object.values(SCENARIO_PRESETS) });
  });

  router.post(
    '/run',
    asyncHandler(async (req, res) => {
      const result = await runAndPersistScenario(db, req.session.userId, req.body || {});
      res.status(201).json(result);
    })
  );

  router.post(
    '/apply-revision',
    asyncHandler(async (req, res) => {
      const result = await applyScenarioAsApprovedRevision(db, req.session.userId, req.body || {});
      res.json(result);
    })
  );

  router.post(
    '/ml-inspect',
    asyncHandler(async (req, res) => {
      const cohortType = req.body?.cohortType === 'live_farmer' ? 'live_farmer' : 'demo_synthetic';
      const observations = cohortType === 'demo_synthetic' ? DEMO_SYNTHETIC_COHORT : [];

      const mlResult = trainAndEvaluateSeasonalModel({
        observations,
        cohortType,
        minLiveSeasons: env.ml.minLiveSeasons,
        minLiveSamples: env.ml.minLiveSamples
      });

      await db.query(
        `INSERT INTO ml_training_runs
          (user_id, cohort_type, algorithm, sample_count, train_count, test_count,
           chronological_split_info_json, metrics_json, validation_passed, fallback_reason, limitations)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.session.userId,
          cohortType,
          mlResult.algorithm || 'RandomForestRegression',
          mlResult.sampleCount || 0,
          mlResult.trainCount || 0,
          mlResult.testCount || 0,
          JSON.stringify(mlResult.chronologicalSplit || { distinctSeasons: mlResult.distinctSeasons || 0 }),
          mlResult.metrics ? JSON.stringify(mlResult.metrics) : null,
          mlResult.validationPassed ? 1 : 0,
          mlResult.fallbackReason || null,
          mlResult.limitations
        ]
      );

      res.json(mlResult);
    })
  );

  return router;
}
