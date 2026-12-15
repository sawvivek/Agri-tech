import { getEnvConfig } from './config/env.js';
import { createDbPool } from './db/pool.js';
import { createApp } from './app.js';
import { brand } from './config/brand.js';
import { safeLog } from './utils/errors.js';

const env = getEnvConfig();
const db = createDbPool(env.mysql);
const app = createApp({ db, env });

const server = app.listen(env.port, () => {
  safeLog('info', `${brand.shortName} server listening`, {
    port: env.port,
    demoMode: env.demoMode,
    mysqlHost: env.mysql.host,
    mysqlDatabase: env.mysql.database
  });
});

async function shutdown() {
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
