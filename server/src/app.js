import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import session from 'express-session';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MySQLSessionStore } from './db/mysqlSessionStore.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createMetaRouter } from './routes/metaRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createNotificationRouter } from './routes/notificationRoutes.js';
import { createFarmRouter } from './routes/farmRoutes.js';
import { createPlannerRouter } from './routes/plannerRoutes.js';
import { createWeatherRouter } from './routes/weatherRoutes.js';
import { createSimulatorRouter } from './routes/simulatorRoutes.js';
import { createFivesRouter } from './routes/fivesRoutes.js';
import { createOperationsRouter } from './routes/operationsRoutes.js';
import { createHarvestRouter } from './routes/harvestRoutes.js';
import { errorMiddleware } from './utils/errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp({ db, env, sessionStoreOverride = null }) {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  const sessionStore = sessionStoreOverride || new MySQLSessionStore(db, env.session.ttlHours);

  app.use(
    session({
      name: env.session.cookieName,
      secret: env.session.secret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.isProduction,
        maxAge: env.session.ttlHours * 60 * 60 * 1000
      }
    })
  );

  app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));
  app.use('/api/health', createHealthRouter({ db, env }));
  app.use('/api/meta', createMetaRouter({ env }));
  app.use('/api/auth', createAuthRouter({ db, env }));
  app.use('/api/notifications', createNotificationRouter({ db }));
  app.use('/api/farm', createFarmRouter({ db }));
  app.use('/api/planner', createPlannerRouter({ db }));
  app.use('/api/weather', createWeatherRouter({ db, env }));
  app.use('/api/simulator', createSimulatorRouter({ db, env }));
  app.use('/api/fives', createFivesRouter({ db, env }));
  app.use('/api/operations', createOperationsRouter({ db, env }));
  app.use('/api/harvest', createHarvestRouter({ db, env }));

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: `Endpoint not found: ${req.method} ${req.originalUrl}`
      }
    });
  });

  app.use(errorMiddleware);
  return app;
}
