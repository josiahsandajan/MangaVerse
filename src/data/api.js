export const SESSION_EXPIRED_EVENT = 'mangaverse:session-expired';

export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-MangaVerse-Request'] = '1';
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      credentials: 'same-origin',
    });
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error;
    throw new Error('Could not reach MangaVerse. Check your connection.', { cause: error });
  }
  if (response.status === 204) return null;
  if (response.status === 401 && !signal?.aborted && (!path.startsWith('/auth/') || path.startsWith('/auth/account'))) {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  const payload = response.headers.get('content-type')?.includes('application/json')
    ? await response.json().catch((error) => {
      if (!(error instanceof SyntaxError)) throw error;
      return null;
    })
    : null;
  if (!response.ok || !payload) {
    const message = typeof payload?.error === 'string' && payload.error.trim()
      ? payload.error
      : 'MangaVerse could not load this request. Try again.';
    const error = new Error(message);
    error.status = response.status;
    error.retryAfter = Number(response.headers.get('Retry-After')) || 0;
    throw error;
  }
  return payload;
}
