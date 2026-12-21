import express from 'express';
import { asyncHandler, AppError } from '../utils/errors.js';
import {
  getUserSessionDetails,
  loginWithIdentifier,
  registerFarmerAccount,
  updateUserUiPreferences
} from '../services/authService.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { resetDemoData } from '../db/resetDemo.js';

export function createAuthRouter({ db, env }) {
  const router = express.Router();

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const { identifierType = 'email', identifier, password } = req.body || {};
      const result = await loginWithIdentifier(db, {
        identifierType,
        identifier,
        password,
        demoMode: env.demoMode
      });

      await new Promise((resolve, reject) => {
        req.session.regenerate((err) => {
          if (err) return reject(err);
          req.session.userId = result.user.id;
          req.session.demoVariant = result.user.demoVariant;
          req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
        });
      });

      res.json({
        user: result.user,
        authMode: result.authMode
      });
    })
  );

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      const user = await registerFarmerAccount(db, req.body || {});
      await new Promise((resolve, reject) => {
        req.session.regenerate((err) => {
          if (err) return reject(err);
          req.session.userId = user.id;
          req.session.demoVariant = null;
          req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
        });
      });
      res.status(201).json({ user });
    })
  );

  router.get(
    '/me',
    asyncHandler(async (req, res) => {
      if (!req.session?.userId) {
        return res.json({ authenticated: false, user: null });
      }
      const user = await getUserSessionDetails(db, req.session.userId);
      if (!user) {
        req.session.destroy(() => {});
        return res.json({ authenticated: false, user: null });
      }
      return res.json({ authenticated: true, user });
    })
  );

  router.patch(
    '/preferences',
    requireAuth,
    asyncHandler(async (req, res) => {
      const updated = await updateUserUiPreferences(db, req.session.userId, req.body || {});
      res.json({ user: updated });
    })
  );

  router.post(
    '/logout',
    asyncHandler(async (req, res) => {
      await new Promise((resolve) => {
        if (!req.session) return resolve();
        req.session.destroy(() => resolve());
      });
      res.clearCookie(env.session.cookieName);
      res.json({ loggedOut: true });
    })
  );

  router.post(
    '/demo/reset',
    requireAuth,
    asyncHandler(async (req, res) => {
      if (env.isProduction || !env.demoMode) {
        throw new AppError(403, 'FORBIDDEN', 'Demo reset is unavailable in production mode.');
      }
      const { target = 'filled', confirm } = req.body || {};
      if (confirm !== true) {
        throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Explicit confirmation is required to reset demo data.');
      }
      const result = await resetDemoData(db, {
        target,
        confirmed: true,
        demoMode: env.demoMode,
        isProduction: env.isProduction
      });
      const currentVariant = req.session.demoVariant;
      const matched = result.find((r) => r.variant === currentVariant);
      if (matched) {
        await new Promise((resolve, reject) => {
          req.session.userId = matched.userId;
          req.session.save((err) => (err ? reject(err) : resolve()));
        });
      }
      const currentUser = await getUserSessionDetails(db, req.session.userId);
      res.json({ reset: result, user: currentUser });
    })
  );

  return router;
}
