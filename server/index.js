import { createApp } from './app.js';
import { createDatabase } from './db.js';

const port = Number(process.env.PORT ?? 3001);
const production = process.env.NODE_ENV === 'production';
const host = process.env.HOST ?? (production ? '0.0.0.0' : '127.0.0.1');
const publicOrigin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN).origin : undefined;
if (production && !publicOrigin?.startsWith('https://')) {
  throw new Error('Set PUBLIC_ORIGIN to the public HTTPS origin in production.');
}
const trustProxy = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isInteger(trustProxy) || trustProxy < 0) throw new Error('Invalid TRUST_PROXY_HOPS.');

const database = createDatabase();
try {
  await database.query('SELECT 1 FROM stories LIMIT 1');
} catch (error) {
  await database.end();
  console.error('MangaVerse could not access its catalog. Check database settings and run npm run db:setup.', error.code);
  process.exit(1);
}

const app = createApp(database, { publicOrigin, trustProxy });
const server = app.listen(port, host, () => console.log(`MangaVerse listening on http://${host}:${port}`));
server.on('error', async (error) => {
  console.error('MangaVerse could not start:', error.code);
  await database.end();
  process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => database.end()));
}
