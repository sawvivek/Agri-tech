import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function getEnvConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const demoMode = process.env.DEMO_MODE !== undefined
    ? String(process.env.DEMO_MODE).toLowerCase() === 'true'
    : nodeEnv !== 'production';

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    demoMode,
    port: toInt(process.env.PORT, 4000),
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    mysql: {
      host: process.env.MYSQL_HOST || '127.0.0.1',
      port: toInt(process.env.MYSQL_PORT, 3306),
      database: process.env.MYSQL_DATABASE || 'krushi_db',
      user: process.env.MYSQL_USER || 'krushi_app',
      password: process.env.MYSQL_PASSWORD || ''
    },
    session: {
      secret: process.env.SESSION_SECRET || 'dev-local-session-secret-change-in-env',
      cookieName: process.env.SESSION_COOKIE_NAME || 'krushi.sid',
      ttlHours: toInt(process.env.SESSION_TTL_HOURS, 24)
    },
    integrations: {
      groqApiKey: process.env.GROQ_API_KEY || '',
      groqSttModel: process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
      imdBaseUrl: process.env.IMD_API_BASE_URL || '',
      imdApiKey: process.env.IMD_API_KEY || '',
      agmarknetUrl: process.env.AGMARKNET_API_URL || '',
      agmarknetApiKey: process.env.AGMARKNET_API_KEY || '',
      openaiApiKey: process.env.OPENAI_API_KEY || '',
      openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini'
    },
    ml: {
      minLiveSeasons: toInt(process.env.ML_MIN_LIVE_SEASONS, 3),
      minLiveSamples: toInt(process.env.ML_MIN_LIVE_SAMPLES, 30)
    }
  };
}
