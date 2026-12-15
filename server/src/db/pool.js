import mysql from 'mysql2/promise';

export function createDbPool(mysqlConfig) {
  const isLocalHost = mysqlConfig.host === '127.0.0.1' || mysqlConfig.host === 'localhost';
  const pool = mysql.createPool({
    host: mysqlConfig.host,
    port: mysqlConfig.port,
    database: mysqlConfig.database,
    user: mysqlConfig.user,
    password: mysqlConfig.password,
    allowPublicKeyRetrieval: isLocalHost,
    charset: 'utf8mb4',
    timezone: 'Z',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: false
  });

  return {
    pool,
    async query(sql, params = []) {
      const [rows] = await pool.execute(sql, params);
      return rows;
    },
    async queryRaw(sql, params = []) {
      return pool.query(sql, params);
    },
    async withTransaction(fn) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const txDb = {
          async query(sql, params = []) {
            const [rows] = await conn.execute(sql, params);
            return rows;
          }
        };
        const result = await fn(txDb);
        await conn.commit();
        return result;
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
    async checkHealth() {
      try {
        const [rows] = await pool.execute('SELECT VERSION() AS mysqlVersion, DATABASE() AS activeDatabase');
        const info = rows[0] || {};
        const [migRows] = await pool.execute(
          "SELECT COUNT(*) AS count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'users'"
        );
        const schemaReady = Number(migRows[0]?.count || 0) > 0;
        return {
          connected: true,
          schemaReady,
          mysqlVersion: info.mysqlVersion || 'unknown',
          database: info.activeDatabase || mysqlConfig.database,
          setupHint: schemaReady ? null : 'Database is reachable, but schema migrations have not run. Run: npm run migrate && npm run seed'
        };
      } catch (err) {
        return {
          connected: false,
          schemaReady: false,
          mysqlVersion: null,
          database: mysqlConfig.database,
          errorCode: err.code || 'DB_UNAVAILABLE',
          setupHint: 'MySQL is not reachable or credentials need setup. Run server/db/sql/000_create_app_user_and_db.sql in MySQL, set server/.env, then run npm run migrate && npm run seed.'
        };
      }
    },
    async close() {
      await pool.end();
    }
  };
}
