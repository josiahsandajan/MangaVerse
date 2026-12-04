import mysql from 'mysql2/promise';

// TIMESTAMP columns carry an instant. Rebuild its UTC date from epoch seconds
// before mysql2 decodes it, including when two local clock times coincide.
export function utcTimestampSql(column) {
  return `(TIMESTAMP('1970-01-01') + INTERVAL UNIX_TIMESTAMP(${column}) SECOND)`;
}

export function createDatabase() {
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_SSL,
    TIDB_HOST, TIDB_PORT, TIDB_DATABASE, TIDB_USER, TIDB_PASSWORD } = process.env;
  // Treat each provider's settings as a group so credentials cannot get mixed.
  const useTiDB = ![DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD].some(Boolean)
    && [TIDB_HOST, TIDB_PORT, TIDB_DATABASE, TIDB_USER, TIDB_PASSWORD].some(Boolean);
  const { host, port, database, user, password, ssl } = useTiDB ? {
    host: TIDB_HOST, port: TIDB_PORT ?? '4000', database: TIDB_DATABASE, user: TIDB_USER, password: TIDB_PASSWORD,
    ssl: { rejectUnauthorized: true, verifyIdentity: true },
  } : {
    host: DB_HOST ?? '127.0.0.1', port: DB_PORT ?? '3306', database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    ssl: DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  };
  if (!host || !database || !user || !password) {
    throw new Error(useTiDB
      ? 'Set TIDB_HOST, TIDB_DATABASE, TIDB_USER, and TIDB_PASSWORD before starting MangaVerse.'
      : 'Set DB_NAME, DB_USER, and DB_PASSWORD before starting MangaVerse.');
  }
  const portNumber = Number(port);
  if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
    throw new Error('Set the database port to a whole number from 1 to 65535.');
  }
  return mysql.createPool({
    host,
    port: portNumber,
    database,
    user,
    password,
    ssl,
    connectionLimit: 8,
    timezone: 'Z',
  });
}

export async function withTransaction(pool, work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
