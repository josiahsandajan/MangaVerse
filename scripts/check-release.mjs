import assert from 'node:assert/strict';

// Read-only checks against the built application and its actual database connection.
async function checkRelease() {
  const [target, option, ...extra] = process.argv.slice(2);
  if (extra.length || (option && option !== '--protected')) {
    throw new Error('Usage: npm run test:release -- <origin> [--protected]');
  }
  const url = new URL(target ?? 'http://127.0.0.1:3001');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  assert.ok(url.protocol === 'https:' || (local && url.protocol === 'http:'), 'Use HTTPS or a local HTTP server.');
  assert.ok(url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password, 'Enter only the deployment origin.');
  const headers = {};
  if (option === '--protected') {
    assert.ok(url.protocol === 'https:', 'Protected previews require HTTPS.');
    const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    assert.ok(secret, 'Set VERCEL_AUTOMATION_BYPASS_SECRET for this preview.');
    headers['x-vercel-protection-bypass'] = secret;
  }

  async function get(path, status, type) {
    const endpoint = new URL(path, url);
    assert.equal(endpoint.origin, url.origin, 'Release assets must use the deployment origin.');
    const response = await fetch(endpoint, { headers, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    if (response.status !== status) {
      const platformDetails = ['x-vercel-error', 'x-vercel-id'].flatMap((name) => {
        const value = response.headers.get(name);
        return value && /^[a-z0-9:_-]{1,160}$/i.test(value) ? [`${name}=${value}`] : [];
      });
      throw new Error([`${path} returned HTTP ${response.status} (expected ${status}).`, ...platformDetails].join(' '));
    }
    assert.match(response.headers.get('content-type') ?? '', type, `${path} returned the wrong content type.`);
    return response;
  }

  async function json(path, status = 200) {
    const response = await get(path, status, /^application\/json\b/i);
    assert.equal(response.headers.get('cache-control'), 'no-store', `${path} must not be cached.`);
    return response.json();
  }

  const health = await get('/api/health', 200, /^application\/json\b/i);
  assert.equal(health.headers.get('cache-control'), 'no-store', 'Health responses must not be cached.');
  const healthBody = await health.json();
  assert.ok(healthBody?.status === 'ok' && Object.keys(healthBody).length === 1, 'Unexpected health response shape.');
  const { stories } = await json('/api/stories');
  assert.ok(Array.isArray(stories) && stories.length, 'The catalog is empty. Check the database setup.');
  assert.ok(stories.some(({ id }) => id === 'one-piece'), 'The catalog is missing One Piece.');
  const storyPath = '/story/one-piece';
  const { story } = await json('/api/stories/one-piece');
  assert.equal(story.id, 'one-piece');
  assert.equal(story.title, 'One Piece');
  assert.ok(story.sources.some(({ url }) => url.startsWith('https://')), 'One Piece has no HTTPS reading source.');
  const storyApiPath = '/api/stories/' + encodeURIComponent(story.id);
  assert.ok(Array.isArray((await json(storyApiPath + '/reviews')).reviews), 'Story reviews did not load.');
  assert.ok(Array.isArray((await json(storyApiPath + '/discussions/0')).comments), 'Story discussion did not load.');
  console.log(`Catalog and database passed (${stories.length} titles).`);

  for (const path of ['/', '/browse', storyPath, '/library', '/login', '/forgot-password', '/reset-password', '/settings']) {
    const html = await (await get(path, 200, /^text\/html\b/i)).text();
    assert.ok(html.includes('id="root"'), `${path} did not serve the MangaVerse app.`);
    const script = html.match(/<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/i)?.[1];
    const style = html.match(/<link\b[^>]*\bhref="(\/assets\/[^"]+\.css)"/i)?.[1];
    assert.ok(script && style, `${path} did not reference the built JavaScript and CSS.`);
    if (path === '/') {
      for (const [asset, type] of [[script, /(?:text|application)\/javascript/i], [style, /^text\/css/i]]) {
        assert.ok((await (await get(asset, 200, type)).text()).trim(), `Empty asset: ${asset}`);
      }
    }
  }
  console.log('Homepage, direct page loads, and built assets passed.');
  assert.deepEqual(await json('/api/auth/session'), { user: null });
  assert.ok((await json('/api/library', 401)).error);
  assert.deepEqual(await json('/api/library/history/recent', 401), { error: 'Sign in to continue.' });
  assert.deepEqual(await json('/api/missing-release-check/nested', 404), { error: 'API endpoint not found.' });
  console.log('Guest session, private library, and API routing passed.');
}

checkRelease().catch((error) => {
  console.error('Release check failed:', error.message, error.cause?.code ?? '');
  process.exitCode = 1;
});
