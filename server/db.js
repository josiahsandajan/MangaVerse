import mysql from 'mysql2/promise';

// TIMESTAMP columns carry an instant. Rebuild its UTC date from epoch seconds
// before mysql2 decodes it, including when two local clock times coincide.
export function utcTimestampSql(column) {
  return `(TIMESTAMP('1970-01-01') + INTERVAL UNIX_TIMESTAMP(${column}) SECOND)`;
}

export function createDatabase() {
  const { DB_HOST = '127.0.0.1', DB_PORT = '3306', DB_NAME, DB_USER, DB_PASSWORD, DB_SSL } = process.env;
  if (!DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error('Set DB_NAME, DB_USER, and DB_PASSWORD before starting MangaVerse.');
  }
  return mysql.createPool({
    host: DB_HOST,
    port: Number(DB_PORT),
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    ssl: DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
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
