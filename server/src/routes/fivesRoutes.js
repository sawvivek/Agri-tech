import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validatePositiveInt } from '../utils/validation.js';
import {
  applyFivesBranchToFarmPlan,
  applyMidRunBranchEvent,
  controlFivesSession,
  createFivesSession,
  FIVES_PRESETS,
  getFivesBootstrap,
  getFivesSessionDetail
} from '../services/simulationEngine.js';

export function createFivesRouter({ db, env }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get(
    '/bootstrap',
    asyncHandler(async (req, res) => {
      const data = await getFivesBootstrap(db, req.session.userId, env);
      res.json(data);
    })
  );

  router.get('/presets', (_req, res) => {
    res.json({ presets: FIVES_PRESETS });
  });

  router.post(
    '/sessions',
    asyncHandler(async (req, res) => {
      const detail = await createFivesSession(db, req.session.userId, env, req.body || {});
      res.status(201).json(detail);
    })
  );

  router.get(
    '/sessions/:id',
    asyncHandler(async (req, res) => {
      const sessionId = validatePositiveInt(req.params.id, 'sessionId');
      const detail = await getFivesSessionDetail(db, req.session.userId, sessionId);
      res.json(detail);
    })
  );

  router.post(
    '/sessions/:id/control',
    asyncHandler(async (req, res) => {
      const sessionId = validatePositiveInt(req.params.id, 'sessionId');
      const detail = await controlFivesSession(db, req.session.userId, sessionId, req.body || {});
      res.json(detail);
    })
  );

  router.post(
    '/sessions/:id/branch-event',
    asyncHandler(async (req, res) => {
      const sessionId = validatePositiveInt(req.params.id, 'sessionId');
      const detail = await applyMidRunBranchEvent(db, req.session.userId, sessionId, req.body || {});
      res.json(detail);
    })
  );

  router.post(
    '/sessions/:id/apply-plan',
    asyncHandler(async (req, res) => {
      const sessionId = validatePositiveInt(req.params.id, 'sessionId');
      const approved = await applyFivesBranchToFarmPlan(db, req.session.userId, sessionId, req.body || {});
      res.json(approved);
    })
  );

  return router;
}
