import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { test } from 'node:test';

async function serve(server, work) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    return await work(server.address().port);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

async function request(port, pathname) {
  return fetch(`http://127.0.0.1:${port}${pathname}`, { signal: AbortSignal.timeout(5000) });
}

async function assertJson(response, status, body) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('content-type'), /^application\/json\b/i);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), body);
}

// This standalone test process must never read developer or hosted DB settings.
for (const name of Object.keys(process.env)) {
  if (/^(DB_|TIDB_)/i.test(name)) delete process.env[name];
}

test('the Vercel entry serves a generic 503 when database settings are missing', async () => {
  const { default: handler } = await import('../api/router.js?missing-config');
  await serve(createServer(handler), async (port) => {
    await assertJson(await request(port, '/api/health'), 503, {
      error: 'The MangaVerse service is temporarily unavailable.',
    });
  });
});

test('a failed database connection returns a readiness 503 and preserves API routing', async () => {
  const rejectConnection = createTcpServer((socket) => socket.destroy());
  await serve(rejectConnection, async (databasePort) => {
    Object.assign(process.env, {
      DB_HOST: '127.0.0.1',
      DB_PORT: String(databasePort),
      DB_NAME: 'test-database',
      DB_USER: 'test-user',
      DB_PASSWORD: 'test-password',
    });
    const { default: handler } = await import('../api/router.js?failed-connection');
    await serve(createServer(handler), async (port) => {
      await assertJson(await request(port, '/api/health'), 503, {
        status: 'unavailable',
        error: 'The catalog database is temporarily unavailable.',
      });
      await assertJson(await request(port, '/api/auth/session'), 200, { user: null });
      await assertJson(await request(port, '/api/library/history/recent'), 401, {
        error: 'Sign in to continue.',
      });
      await assertJson(await request(port, '/api/missing-vercel-test/nested'), 404, {
        error: 'API endpoint not found.',
      });
    });
  });
});

test('Vercel dispatches the complete API pathname to one function before the SPA fallback', async () => {
  const { routes } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url)));
  const [api, filesystem, spa] = routes;
  const match = new RegExp(api.src);
  assert.equal(api.dest, '/api/router');
  const [transform] = api.transforms;
  assert.deepEqual(transform, { type: 'request.path', op: 'set', args: '/$1' });
  assert.equal(api.methods, undefined);
  assert.equal(filesystem.handle, 'filesystem');
  for (const path of ['/api/health', '/api/stories', '/api/stories/one-piece', '/api/auth/session',
    '/api/library/history/recent', '/api/missing-vercel-test/nested']) {
    assert.match(path, match);
    assert.equal(path.replace(match, transform.args), path);
    assert.doesNotMatch(path, new RegExp(spa.src));
  }
  assert.equal(spa.dest, '/index.html');
  for (const path of ['/', '/browse', '/story/one-piece']) {
    assert.doesNotMatch(path, match);
    assert.match(path, new RegExp(spa.src));
  }
});
