import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  compareSellNowVsStore,
  createCropLossCase,
  createHarvestLot,
  generateSeasonReviewAndNextDraft,
  getHarvestMarketReviewData,
  recordPartialSale,
  recordStorageMovement
} from '../services/harvestMarketReviewService.js';

export function createHarvestRouter({ db, env }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const commodity = typeof req.query?.commodity === 'string' ? req.query.commodity.trim() : null;
      const data = await getHarvestMarketReviewData(db, req.session.userId, { ...env, selectedCommodity: commodity || null });
      res.json(data);
    })
  );

  router.post(
    '/preferred-market',
    asyncHandler(async (req, res) => {
      const marketName = String(req.body?.preferredMarket || '').trim().slice(0, 160) || null;
      await db.query('UPDATE farmer_profiles SET preferred_market = ? WHERE user_id = ?', [marketName, req.session.userId]);
      const data = await getHarvestMarketReviewData(db, req.session.userId, env);
      res.json(data);
    })
  );

  router.post(
    '/lots',
    asyncHandler(async (req, res) => {
      const data = await createHarvestLot(db, req.session.userId, env, req.body || {});
      res.status(201).json(data);
    })
  );

  router.post(
    '/storage-movement',
    asyncHandler(async (req, res) => {
      const data = await recordStorageMovement(db, req.session.userId, env, req.body || {});
      res.status(201).json(data);
    })
  );

  router.post(
    '/sales',
    asyncHandler(async (req, res) => {
      const data = await recordPartialSale(db, req.session.userId, env, req.body || {});
      res.status(201).json(data);
    })
  );

  router.post(
    '/compare-sell-store',
    asyncHandler(async (req, res) => {
      const result = compareSellNowVsStore(req.body || {});
      res.json(result);
    })
  );

  router.post(
    '/crop-loss',
    asyncHandler(async (req, res) => {
      const data = await createCropLossCase(db, req.session.userId, env, req.body || {});
      res.status(201).json(data);
    })
  );

  router.post(
    '/season-review',
    asyncHandler(async (req, res) => {
      const data = await generateSeasonReviewAndNextDraft(db, req.session.userId, env, req.body || {});
      res.json(data);
    })
  );

  return router;
}
