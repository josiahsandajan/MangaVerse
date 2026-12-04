import { createApp } from '../server/app.js';
import { createDatabase } from '../server/db.js';

function createHandler() {
  try {
    return createApp(createDatabase(), {
      staticDir: null,
      // Vercel supplies the original client IP and HTTPS protocol through its proxy.
      trustProxy: 1,
    });
  } catch (error) {
    console.error('MangaVerse API initialization failed. Verify the database settings.', error.code ?? error.name);
    return (_request, response) => {
      response.writeHead(503, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json; charset=utf-8',
      });
      response.end(JSON.stringify({ error: 'The MangaVerse service is temporarily unavailable.' }));
    };
  }
}

export default createHandler();
