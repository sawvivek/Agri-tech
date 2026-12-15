import express from 'express';
import { brand } from '../config/brand.js';
import { DEMO_ACCOUNTS } from '../db/demoSeeds.js';

export function createMetaRouter({ env }) {
  const router = express.Router();

  router.get('/', (_req, res) => {
    const demoCredentials = env.demoMode
      ? [
          {
            variant: 'filled',
            displayName: DEMO_ACCOUNTS.filled.displayName,
            email: DEMO_ACCOUNTS.filled.email,
            mobile: DEMO_ACCOUNTS.filled.mobile,
            password: DEMO_ACCOUNTS.filled.password,
            note: 'Fictional 10-acre Latur/Udgir sample profile'
          },
          {
            variant: 'blank',
            displayName: DEMO_ACCOUNTS.blank.displayName,
            email: DEMO_ACCOUNTS.blank.email,
            mobile: DEMO_ACCOUNTS.blank.mobile,
            password: DEMO_ACCOUNTS.blank.password,
            note: 'Empty profile starting onboarding from zero'
          }
        ]
      : [];

    res.json({
      brand,
      demoMode: env.demoMode,
      demoCredentials,
      supportedLanguages: ['mr', 'hi', 'en'],
      supportedThemes: ['day', 'night', 'sunlight', 'low_light']
    });
  });

  return router;
}
