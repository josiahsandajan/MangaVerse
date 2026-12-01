import { Router } from 'express';
import { readFreeReadingSource } from './catalog.js';

export function createAdminSources(database, validStoryId) {
  const router = Router({ mergeParams: true });

  router.use(async (request, response, next) => {
    const { id } = request.params;
    if (!validStoryId(id)) return response.status(404).json({ error: 'Story not found.' });
    const [[story]] = await database.execute('SELECT id FROM stories WHERE id = ?', [id]);
    if (!story) return response.status(404).json({ error: 'Story not found.' });
    next();
  });

  router.param('sourceId', (request, response, next, value) => {
    if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 4294967295) {
      return response.status(404).json({ error: 'Reading source not found.' });
    }
    next();
  });

  router.get('/', async (request, response) => {
    const [sources] = await database.execute('SELECT id, provider, url FROM reading_sources WHERE story_id = ? ORDER BY provider',
      [request.params.id]);
    response.json({ sources });
  });

  async function saveSource(request, response) {
    const { id, sourceId } = request.params;
    const { provider, url, error } = readFreeReadingSource(request.body);
    if (error) return response.status(400).json({ error });

    try {
      if (sourceId === undefined) {
        const [result] = await database.execute('INSERT INTO reading_sources (story_id, provider, url) VALUES (?, ?, ?)',
          [id, provider, url]);
        return response.status(201).json({ source: { id: result.insertId, provider, url } });
      }
      const [result] = await database.execute('UPDATE reading_sources SET provider = ?, url = ? WHERE id = ? AND story_id = ?',
        [provider, url, Number(sourceId), id]);
      if (!result.affectedRows) {
        const [[source]] = await database.execute('SELECT id FROM reading_sources WHERE id = ? AND story_id = ?', [Number(sourceId), id]);
        if (!source) return response.status(404).json({ error: 'Reading source not found.' });
      }
      return response.status(204).end();
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      return response.status(409).json({ error: 'This story already has a source with that provider name.' });
    }
  }

  router.post('/', saveSource);
  router.put('/:sourceId', saveSource);
  router.delete('/:sourceId', async (request, response) => {
    const { id, sourceId } = request.params;
    const [result] = await database.execute('DELETE FROM reading_sources WHERE id = ? AND story_id = ?', [Number(sourceId), id]);
    if (!result.affectedRows) return response.status(404).json({ error: 'Reading source not found.' });
    response.status(204).end();
  });

  return router;
}
