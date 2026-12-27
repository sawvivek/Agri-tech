import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { brand } from '../config/brand.js';

export function createHealthRouter({ db, env }) {
  const router = express.Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const dbHealth = await db.checkHealth();
      const status = dbHealth.connected && dbHealth.schemaReady ? 'ok' : dbHealth.connected ? 'needs_migration' : 'db_unavailable';
      const httpCode = dbHealth.connected ? 200 : 503;

      res.status(httpCode).json({
        status,
        app: brand.shortName,
        version: brand.version,
        demoMode: env.demoMode,
        serverTimeUtc: new Date().toISOString(),
        serverTimeIst: new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'medium',
          timeStyle: 'medium'
        }).format(new Date()),
        database: dbHealth,
        optionalIntegrations: {
          groqConfigured: Boolean(env.integrations.groqApiKey),
          groqVoiceConfigured: Boolean(env.integrations.groqApiKey),
          groqTextConfigured: Boolean(env.integrations.groqApiKey),
          imdWeatherConfigured: Boolean(env.integrations.imdApiKey && env.integrations.imdBaseUrl),
          agmarknetConfigured: Boolean(env.integrations.agmarknetUrl && env.integrations.agmarknetApiKey),
          agmarknetResourceConfigured: Boolean(env.integrations.agmarknetResourceId)
        }
      });
    })
  );

  return router;
}
