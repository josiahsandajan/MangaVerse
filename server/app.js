import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAuth } from './auth.js';
import { isReadingUrl, presentStory, presentStoriesWithProviders, readCatalog, STORY_COLUMNS } from './catalog.js';
import { createReviews } from './reviews.js';
import { createDiscussions } from './discussions.js';
import { createModeration, createReport } from './moderation.js';
import { createStory, updateStory } from './adminCatalog.js';
import { createProfiles } from './profiles.js';
import { createNotifications } from './notifications.js';
import { createReadingLists } from './readingLists.js';
import { createRecommendations } from './recommendations.js';
import { createAdminSources } from './adminSources.js';
import { utcTimestampSql, withTransaction } from './db.js';
import { getLinkedChapters } from '../src/data/chapterLinks.js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const validStoryId = (id) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 80;
const historySelect = `SELECT s.id AS storyId, s.title, s.format, h.chapter, ${utcTimestampSql('h.opened_at')} AS openedAt
  FROM reading_history AS h JOIN stories AS s ON s.id = h.story_id WHERE h.user_id = ?`;
const historyExportPageSize = 500;

export function createApp(database, { publicOrigin, trustProxy, authLimit, sendResetEmail, codeSecret, staticDir = dist } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy);
  app.use((_request, response, next) => {
    response.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
    next();
  });

  const api = express.Router();
  api.use((request, response, next) => {
    response.set('Cache-Control', 'no-store');
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next();

    const origin = request.get('origin');
    const expectedOrigin = publicOrigin ?? `${request.protocol}://${request.get('host')}`;
    if (request.get('X-MangaVerse-Request') !== '1' || (origin && origin !== expectedOrigin)) {
      return response.status(403).json({ error: 'This request is not allowed.' });
    }
    next();
  });
  api.use(express.json({ limit: '16kb' }));
  const { router: auth, requireUser, requireAdmin, readUser } = createAuth(database, { limit: authLimit, sendResetEmail, codeSecret });
  api.use('/auth', auth);
  api.use('/profiles', createProfiles(database, { readUser, requireUser }));
  api.use('/notifications', createNotifications(database, requireUser));
  api.use('/lists', createReadingLists(database, { requireUser, validStoryId }));
  api.get('/recommendations', requireUser, createRecommendations(database));
  api.use('/admin/moderation', createModeration(database, { requireAdmin, validStoryId }));
  api.post('/reports', requireUser, createReport(database, validStoryId));
  api.use('/admin/stories/:id/sources', requireAdmin, createAdminSources(database, validStoryId));
  api.post('/admin/stories', requireAdmin, createStory(database, validStoryId));
  api.put('/admin/stories/:id', requireAdmin, updateStory(database, validStoryId));
  api.use('/stories/:id/reviews', createReviews(database, { readUser, requireUser, validStoryId }));
  api.use('/stories/:id/discussions/:chapter', createDiscussions(database, { readUser, requireUser, validStoryId }));

  api.get('/health', async (_request, response) => {
    try {
      await database.query('SELECT 1 FROM stories LIMIT 1');
      response.json({ status: 'ok' });
    } catch (error) {
      console.error('MangaVerse database readiness check failed:', error.code ?? error.name);
      response.status(503).json({ status: 'unavailable', error: 'The catalog database is temporarily unavailable.' });
    }
  });

  api.get('/stories', async (_request, response) => {
    response.json({ stories: await readCatalog(database) });
  });

  api.get('/stories/:id', async (request, response) => {
    const { id } = request.params;
    if (!validStoryId(id)) return response.status(404).json({ error: 'Story not found.' });
    const [[story]] = await database.execute(
      `SELECT ${STORY_COLUMNS}, m.group_key AS editionGroup
       FROM stories AS s LEFT JOIN story_edition_members AS m ON m.story_id = s.id WHERE s.id = ?`, [id]
    );
    if (!story) return response.status(404).json({ error: 'Story not found.' });
    const [sources] = await database.execute(
      'SELECT id, provider, url FROM reading_sources WHERE story_id = ? ORDER BY provider',
      [id]
    );
    const [editions] = story.editionGroup ? await database.execute(
      `SELECT s.id, s.title, s.format FROM story_edition_members AS m JOIN stories AS s ON s.id = m.story_id
       WHERE m.group_key = ? AND m.story_id <> ? ORDER BY s.title, s.id`, [story.editionGroup, id]
    ) : [[]];
    response.json({ story: { ...presentStory(story), editions, sources: sources.filter(({ url }) => isReadingUrl(url)) } });
  });

  api.use('/library', requireUser);
  api.delete('/library/history/entries', async (request, response) => {
    if (request.body?.readerId !== request.user.id) {
      return response.status(409).json({ error: 'Your account changed. Reopen your library before clearing history.' });
    }
    await database.execute('DELETE FROM reading_history WHERE user_id = ?', [request.user.id]);
    response.status(204).end();
  });
  api.get('/library/history/recent', async (request, response) => {
    const [entries] = await database.execute(
      `${historySelect} ORDER BY h.opened_at DESC, h.story_id, h.chapter DESC LIMIT 20`,
      [request.user.id]
    );
    response.json({ entries });
  });
  api.get('/library/history/export', async (request, response) => {
    const after = request.query.after;
    let storyId = '';
    let chapter = 0;
    if (after !== undefined) {
      const match = typeof after === 'string' && /^([a-z0-9-]{1,80}):([1-9]\d{0,9})$/.exec(after);
      if (!match || !validStoryId(match[1]) || Number(match[2]) > 4294967295) {
        return response.status(400).json({ error: 'Invalid reading history page.' });
      }
      storyId = match[1];
      chapter = Number(match[2]);
    }
    // A chapter can be reopened during export. Its primary key stays in the same position.
    const [rows] = await database.query(
      `${historySelect} AND (h.story_id, h.chapter) > (?, ?) ORDER BY h.story_id, h.chapter LIMIT ?`,
      [request.user.id, storyId, chapter, historyExportPageSize + 1]
    );
    const entries = rows.slice(0, historyExportPageSize);
    const last = entries.at(-1);
    const nextCursor = rows.length > historyExportPageSize ? `${last.storyId}:${last.chapter}` : null;
    response.json({ readerId: request.user.id, entries, nextCursor });
  });
  api.post('/library/:id/open', async (request, response) => {
    const { id } = request.params;
    const { chapter } = request.body ?? {};
    if (!validStoryId(id) || !Number.isInteger(chapter) || chapter < 1 || chapter > 4294967295) {
      return response.status(400).json({ error: 'Choose a linked chapter.' });
    }
    const [sources] = await database.execute('SELECT provider, url FROM reading_sources WHERE story_id = ?', [id]);
    const chapters = getLinkedChapters(id, sources.filter(({ url }) => isReadingUrl(url)));
    if (!chapters.some(({ number }) => number === chapter)) {
      return response.status(404).json({ error: 'This chapter link is unavailable.' });
    }

    await withTransaction(database, async (connection) => {
      const params = [request.user.id, id, chapter];
      await connection.execute(
        `INSERT INTO reading_progress (user_id, story_id, chapter, confirmed_chapter) VALUES (?, ?, ?, 0)
         ON DUPLICATE KEY UPDATE confirmed_chapter = COALESCE(confirmed_chapter, chapter),
           chapter = GREATEST(chapter, ?), updated_at = CURRENT_TIMESTAMP(3)`,
        [...params, chapter]
      );
      await connection.execute(
        `INSERT INTO reading_history (user_id, story_id, chapter) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE opened_at = CURRENT_TIMESTAMP(3)`, params
      );
    });
    response.status(204).end();
  });
  api.delete('/library/:id', async (request, response) => {
    const { id } = request.params;
    if (!validStoryId(id)) return response.status(404).json({ error: 'Story not found.' });
    await database.execute(
      'DELETE FROM reading_progress WHERE user_id = ? AND story_id = ?',
      [request.user.id, id]
    );
    response.status(204).end();
  });
  api.get('/library', async (request, response) => {
    const [rows] = await database.execute(
      `SELECT ${STORY_COLUMNS}, p.chapter AS lastChapter, p.confirmed_chapter AS confirmedChapter,
         p.completed, p.shelf_override AS shelfOverride, ${utcTimestampSql('p.updated_at')} AS updatedAt
       FROM reading_progress AS p JOIN stories AS s ON s.id = p.story_id
       WHERE p.user_id = ? ORDER BY p.updated_at DESC, s.id`,
      [request.user.id]
    );
    const [sources] = rows.length ? await database.execute(
      `SELECT r.story_id, r.provider, r.url FROM reading_sources AS r
       JOIN reading_progress AS p ON p.story_id = r.story_id WHERE p.user_id = ? ORDER BY r.provider`,
      [request.user.id]
    ) : [[]];
    const stories = presentStoriesWithProviders(rows, sources).map((story) => ({
      ...story, completed: story.completed === null ? null : Boolean(story.completed),
    }));
    response.json({ stories });
  });

  api.get('/library/:id', async (request, response) => {
    const [[progress]] = await database.execute(
      `SELECT chapter, confirmed_chapter AS confirmedChapter, completed, shelf_override AS shelfOverride
       FROM reading_progress WHERE user_id = ? AND story_id = ?`,
      [request.user.id, request.params.id]
    );
    response.json({
      chapter: progress?.chapter ?? null,
      confirmedChapter: progress?.confirmedChapter ?? null,
      completed: progress?.completed == null ? null : Boolean(progress.completed),
      shelfOverride: progress?.shelfOverride ?? null,
    });
  });

  api.put('/library/:id/shelf', async (request, response) => {
    const { id } = request.params;
    const { shelfOverride } = request.body ?? {};
    if (!validStoryId(id)) return response.status(404).json({ error: 'Story not found.' });
    if (![null, 'on-hold', 'dropped'].includes(shelfOverride)) {
      return response.status(400).json({ error: 'Choose a valid library status.' });
    }
    const params = [request.user.id, id];
    const [result] = await database.execute(
      'UPDATE reading_progress SET shelf_override = ? WHERE user_id = ? AND story_id = ?', [shelfOverride, ...params]
    );
    if (!result.affectedRows) {
      const [[saved]] = await database.execute('SELECT story_id FROM reading_progress WHERE user_id = ? AND story_id = ?', params);
      if (!saved) return response.status(404).json({ error: 'Save this story to your library first.' });
    }
    response.json({ shelfOverride });
  });

  api.put('/library/:id/completion', async (request, response) => {
    const { id } = request.params;
    const { completed } = request.body ?? {};
    if (!validStoryId(id)) return response.status(404).json({ error: 'Story not found.' });
    if (typeof completed !== 'boolean') return response.status(400).json({ error: 'Choose a valid completion status.' });
    const [[story]] = await database.execute('SELECT status FROM stories WHERE id = ?', [id]);
    if (!story) return response.status(404).json({ error: 'Story not found.' });
    if (completed && story.status !== 'completed') {
      return response.status(400).json({ error: 'Only finished series can be marked complete.' });
    }
    const params = [request.user.id, id];
    if (completed) {
      await database.execute(
        `INSERT INTO reading_progress (user_id, story_id, completed) VALUES (?, ?, TRUE)
         ON DUPLICATE KEY UPDATE completed = TRUE, shelf_override = NULL`, params
      );
    } else {
      await database.execute('UPDATE reading_progress SET completed = FALSE WHERE user_id = ? AND story_id = ?', params);
    }
    response.status(204).end();
  });

  api.put('/library/:id', async (request, response) => {
    const { id } = request.params;
    const chapter = request.body?.chapter;
    if (!Number.isInteger(chapter) || chapter < 0 || chapter > 4294967295) {
      return response.status(400).json({ error: 'Enter a valid whole chapter number.' });
    }
    const [[story]] = await database.execute('SELECT chapters FROM stories WHERE id = ?', [id]);
    if (!story) return response.status(404).json({ error: 'Story not found.' });
    if (story.chapters !== null && chapter > story.chapters) {
      return response.status(400).json({ error: `Enter a chapter from 0 to ${story.chapters}.` });
    }
    await database.execute(
      `INSERT INTO reading_progress (user_id, story_id, chapter, confirmed_chapter) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE chapter = ?, confirmed_chapter = ?, updated_at = CURRENT_TIMESTAMP(3)`,
      [request.user.id, id, chapter, chapter, chapter, chapter]
    );
    response.json({ chapter });
  });

  api.use((_request, response) => response.status(404).json({ error: 'API endpoint not found.' }));
  app.use('/api', api);

  const index = staticDir && path.join(staticDir, 'index.html');
  if (index && existsSync(index)) {
    app.use(express.static(staticDir));
    app.get('/{*page}', (request, response, next) => {
      if (path.extname(request.path) || !request.accepts('html')) return next();
      response.sendFile(index);
    });
  }

  app.use((error, _request, response, _next) => {
    if (error.status === 400 || error.status === 413) {
      return response.status(error.status).json({ error: 'Invalid request body.' });
    }

    console.error('MangaVerse request failed:', {
      code: error.code ?? error.name,
      errno: error.errno,
      sqlMessage: error.sqlMessage,
    });

    response.status(500).json({ error: 'The service is temporarily unavailable. Please try again.' });
  });
  return app;
}
