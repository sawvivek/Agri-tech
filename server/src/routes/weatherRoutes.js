import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  getWeatherAndResourceContext,
  recordFarmerRainfallOrWeatherFixture,
  recordWaterOrPowerEvent
} from '../services/weatherDecisionService.js';

export function createWeatherRouter({ db, env }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get(
    '/context',
    asyncHandler(async (req, res) => {
      const data = await getWeatherAndResourceContext(db, req.session.userId, env);
      res.json(data);
    })
  );

  router.post(
    '/record',
    asyncHandler(async (req, res) => {
      const data = await recordFarmerRainfallOrWeatherFixture(db, req.session.userId, env, req.body || {});
      res.status(201).json(data);
    })
  );

  router.post(
    '/resource-event',
    asyncHandler(async (req, res) => {
      const data = await recordWaterOrPowerEvent(db, req.session.userId, env, req.body || {});
      res.status(201).json(data);
    })
  );

  return router;
}
