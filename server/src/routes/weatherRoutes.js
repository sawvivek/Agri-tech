import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  getWeatherAndResourceContext,
  recordFarmerRainfallOrWeatherFixture,
  recordWaterOrPowerEvent
} from '../services/weatherDecisionService.js';
import { updateOnboardingProfile } from '../services/farmProfileService.js';

export function createWeatherRouter({ db, env }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get(
    '/context',
    asyncHandler(async (req, res) => {
      const override = {
        state: req.query?.state,
        district: req.query?.district,
        taluka: req.query?.taluka,
        village: req.query?.village,
        pinCode: req.query?.pinCode,
        latitude: req.query?.lat,
        longitude: req.query?.lon,
        plotId: req.query?.plotId
      };
      const data = await getWeatherAndResourceContext(db, req.session.userId, env, override);
      res.json(data);
    })
  );

  router.put(
    '/location',
    asyncHandler(async (req, res) => {
      const body = req.body || {};
      await updateOnboardingProfile(db, req.session.userId, {
        state: body.state || 'Maharashtra',
        district: body.district || null,
        taluka: body.taluka ?? null,
        village: body.village ?? null,
        pinCode: body.pinCode ?? null,
        latitude: body.latitude !== undefined && body.latitude !== '' ? Number(body.latitude) : null,
        longitude: body.longitude !== undefined && body.longitude !== '' ? Number(body.longitude) : null,
        locationMethod: body.latitude !== undefined && body.latitude !== '' ? 'gps' : 'manual',
        locationConfirmed: Boolean(body.locationConfirmed),
        replaceLocation: true
      });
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
