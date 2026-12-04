import { Router } from 'express';

function listName(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  return name.length > 0 && name.length <= 80 ? name : null;
}

export function createReadingLists(database, { requireUser, validStoryId }) {
  const router = Router();
  router.use(requireUser);

  router.param('listId', async (request, response, next, value) => {
    if (!/^[1-9]\d{0,9}$/.test(value) || Number(value) > 4294967295) {
      return response.status(404).json({ error: 'Reading list not found.' });
    }
    const [[list]] = await database.execute('SELECT id, name FROM reading_lists WHERE id = ? AND user_id = ?',
      [Number(value), request.user.id]);
    if (!list) return response.status(404).json({ error: 'Reading list not found.' });
    request.readingList = list;
    next();
  });

  router.get('/', async (request, response) => {
    const [lists] = await database.execute('SELECT id, name FROM reading_lists WHERE user_id = ? ORDER BY name, id',
      [request.user.id]);
    response.json({ lists });
  });

  router.post('/', async (request, response) => {
    const name = listName(request.body);
    if (!name) return response.status(400).json({ error: 'Enter a list name of 1 to 80 characters.' });
    try {
      const [result] = await database.execute('INSERT INTO reading_lists (user_id, name) VALUES (?, ?)', [request.user.id, name]);
      response.status(201).json({ list: { id: result.insertId, name } });
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      response.status(409).json({ error: 'You already have a list with that name.' });
    }
  });

  router.get('/:listId', async (request, response) => {
    const [stories] = await database.execute(
      `SELECT s.id, s.title, s.author, s.format
       FROM reading_list_items AS i JOIN stories AS s ON s.id = i.story_id
       WHERE i.list_id = ? ORDER BY i.added_at DESC, s.id`, [request.readingList.id]
    );
    response.json({ list: request.readingList, stories });
  });

  router.patch('/:listId', async (request, response) => {
    const name = listName(request.body);
    if (!name) return response.status(400).json({ error: 'Enter a list name of 1 to 80 characters.' });
    try {
      await database.execute('UPDATE reading_lists SET name = ? WHERE id = ? AND user_id = ?', [name, request.readingList.id, request.user.id]);
      response.status(204).end();
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      response.status(409).json({ error: 'You already have a list with that name.' });
    }
  });

  router.delete('/:listId', async (request, response) => {
    await database.execute('DELETE FROM reading_lists WHERE id = ? AND user_id = ?', [request.readingList.id, request.user.id]);
    response.status(204).end();
  });

  router.put('/:listId/stories/:storyId', async (request, response) => {
    const { storyId } = request.params;
    if (!validStoryId(storyId)) return response.status(404).json({ error: 'Story not found.' });
    const [result] = await database.execute(
      `INSERT INTO reading_list_items (list_id, story_id)
       SELECT l.id, s.id FROM reading_lists AS l JOIN stories AS s ON s.id = ?
       WHERE l.id = ? AND l.user_id = ?
       ON DUPLICATE KEY UPDATE added_at = reading_list_items.added_at`,
      [storyId, request.readingList.id, request.user.id]
    );
    if (!result.affectedRows) {
      const [[item]] = await database.execute('SELECT story_id FROM reading_list_items WHERE list_id = ? AND story_id = ?',
        [request.readingList.id, storyId]);
      if (!item) return response.status(404).json({ error: 'Story or list not found.' });
    }
    response.status(204).end();
  });

  router.delete('/:listId/stories/:storyId', async (request, response) => {
    await database.execute('DELETE FROM reading_list_items WHERE list_id = ? AND story_id = ?',
      [request.readingList.id, request.params.storyId]);
    response.status(204).end();
  });

  return router;
}
