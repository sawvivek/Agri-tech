import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validatePositiveInt } from '../utils/validation.js';
import { MAHARASHTRA_LOCATIONS } from '../data/maharashtraLocations.js';
import { INDIAN_STATES } from '../data/indianLocations.js';
import {
  archivePlot,
  createCropAssignment,
  createOrUpdateFarm,
  createPlot,
  createPlotBlock,
  deleteCropAssignment,
  getFullFarmProfile,
  updateOnboardingProfile,
  updatePlot,
  upsertElectricityProfile,
  upsertWaterSource
} from '../services/farmProfileService.js';

export function createFarmRouter({ db }) {
  const router = express.Router();

  router.get('/locations/maharashtra', (_req, res) => {
    res.json({ state: 'Maharashtra', districts: MAHARASHTRA_LOCATIONS });
  });

  router.get('/locations', (_req, res) => {
    res.json({ defaultState: 'Maharashtra', states: INDIAN_STATES });
  });

  router.use(requireAuth);

  router.get(
    '/profile',
    asyncHandler(async (req, res) => {
      const profile = await getFullFarmProfile(db, req.session.userId);
      res.json(profile);
    })
  );

  router.put(
    '/onboarding',
    asyncHandler(async (req, res) => {
      const profile = await updateOnboardingProfile(db, req.session.userId, req.body || {});
      res.json(profile);
    })
  );

  router.post(
    '/farms',
    asyncHandler(async (req, res) => {
      const profile = await createOrUpdateFarm(db, req.session.userId, req.body || {});
      res.status(201).json(profile);
    })
  );

  router.post(
    '/plots',
    asyncHandler(async (req, res) => {
      const profile = await createPlot(db, req.session.userId, req.body || {});
      res.status(201).json(profile);
    })
  );

  router.put(
    '/plots/:id',
    asyncHandler(async (req, res) => {
      const plotId = validatePositiveInt(req.params.id, 'plotId');
      const profile = await updatePlot(db, req.session.userId, plotId, req.body || {});
      res.json(profile);
    })
  );

  router.delete(
    '/plots/:id',
    asyncHandler(async (req, res) => {
      const plotId = validatePositiveInt(req.params.id, 'plotId');
      const profile = await archivePlot(db, req.session.userId, plotId, req.body || {});
      res.json(profile);
    })
  );

  router.post(
    '/plots/:id/blocks',
    asyncHandler(async (req, res) => {
      const plotId = validatePositiveInt(req.params.id, 'plotId');
      const profile = await createPlotBlock(db, req.session.userId, plotId, req.body || {});
      res.status(201).json(profile);
    })
  );

  router.post(
    '/water-sources',
    asyncHandler(async (req, res) => {
      const profile = await upsertWaterSource(db, req.session.userId, req.body || {});
      res.status(201).json(profile);
    })
  );

  router.post(
    '/electricity-profiles',
    asyncHandler(async (req, res) => {
      const profile = await upsertElectricityProfile(db, req.session.userId, req.body || {});
      res.status(201).json(profile);
    })
  );

  router.post(
    '/crop-assignments',
    asyncHandler(async (req, res) => {
      const profile = await createCropAssignment(db, req.session.userId, req.body || {});
      res.status(201).json(profile);
    })
  );

  router.delete(
    '/crop-assignments/:id',
    asyncHandler(async (req, res) => {
      const id = validatePositiveInt(req.params.id, 'assignmentId');
      const profile = await deleteCropAssignment(db, req.session.userId, id);
      res.json(profile);
    })
  );

  return router;
}
