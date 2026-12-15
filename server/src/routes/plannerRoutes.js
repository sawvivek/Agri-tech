import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validatePositiveInt } from '../utils/validation.js';
import {
  approvePlanVersion,
  createPlanWithVersion,
  evaluateFarmerProposal,
  getCropCatalogueAndSources,
  listPlansForUser
} from '../services/cropPlannerService.js';

export function createPlannerRouter({ db }) {
  const router = express.Router();

  router.get(
    '/catalogue',
    asyncHandler(async (_req, res) => {
      const data = await getCropCatalogueAndSources(db);
      res.json(data);
    })
  );

  router.use(requireAuth);

  router.get(
    '/plans',
    asyncHandler(async (req, res) => {
      const data = await listPlansForUser(db, req.session.userId);
      res.json(data);
    })
  );

  router.post(
    '/plans',
    asyncHandler(async (req, res) => {
      const created = await createPlanWithVersion(db, req.session.userId, req.body || {});
      const list = await listPlansForUser(db, req.session.userId);
      res.status(201).json({ created, ...list });
    })
  );

  router.post(
    '/plans/:planId/versions/:versionId/approve',
    asyncHandler(async (req, res) => {
      const planId = validatePositiveInt(req.params.planId, 'planId');
      const versionId = validatePositiveInt(req.params.versionId, 'versionId');
      const result = await approvePlanVersion(db, req.session.userId, planId, versionId, req.body || {});
      res.json(result);
    })
  );

  router.post(
    '/evaluate-proposal',
    asyncHandler(async (req, res) => {
      const result = await evaluateFarmerProposal(db, req.session.userId, req.body || {});
      res.json(result);
    })
  );

  return router;
}
