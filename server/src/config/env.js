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

  const agmarknetResourceId = (process.env.AGMARKNET_RESOURCE_ID || '').trim();
  const explicitAgmarknetUrl = (process.env.AGMARKNET_API_URL || '').trim();
  const agmarknetUrl = explicitAgmarknetUrl ||
    (agmarknetResourceId ? `https://api.data.gov.in/resource/${agmarknetResourceId}` : '');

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
      groqTextModel: process.env.GROQ_TEXT_MODEL || process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      groqSttModel: process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
      groqTtsModel: process.env.GROQ_TTS_MODEL || '',
      imdBaseUrl: process.env.IMD_API_BASE_URL || '',
      imdApiKey: process.env.IMD_API_KEY || '',
      agmarknetApiKey: process.env.AGMARKNET_API_KEY || '',
      agmarknetResourceId,
      agmarknetUrl
    },
    ml: {
      minLiveSeasons: toInt(process.env.ML_MIN_LIVE_SEASONS, 3),
      minLiveSamples: toInt(process.env.ML_MIN_LIVE_SAMPLES, 30)
    }
  };
}
