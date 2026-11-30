import { Router } from 'express';

const PAGE_SIZE = 20;
const MAX_ID = 4294967295;

function positiveId(value) {
  return /^[1-9]\d{0,9}$/.test(value) && Number(value) <= MAX_ID;
}

export function createModeration(database, { requireUser, validStoryId }) {
  const router = Router();

  router.use(requireUser, (request, response, next) => {
    if (request.user.role !== 'admin') {
      return response.status(403).json({ error: 'Administrator access is required.' });
    }
    next();
  });

  router.get('/', async (request, response) => {
    const { type = 'comments', page = '1' } = request.query;
    if ((type !== 'comments' && type !== 'reviews') || typeof page !== 'string' || !positiveId(page)) {
      return response.status(400).json({ error: 'Invalid moderation page.' });
    }

    const query = type === 'comments'
      ? `SELECT c.id, c.chapter, c.story_id AS storyId, s.title, u.username, c.body,
          c.contains_spoilers AS containsSpoilers, c.created_at AS activityAt
         FROM discussion_comments AS c JOIN stories AS s ON s.id = c.story_id JOIN users AS u ON u.id = c.user_id
         ORDER BY c.id DESC LIMIT ? OFFSET ?`
      : `SELECT r.user_id AS userId, r.story_id AS storyId, s.title, u.username, r.body, r.rating,
          r.contains_spoilers AS containsSpoilers, r.updated_at AS activityAt
         FROM story_reviews AS r JOIN stories AS s ON s.id = r.story_id JOIN users AS u ON u.id = r.user_id
         ORDER BY r.updated_at DESC, r.user_id DESC, r.story_id LIMIT ? OFFSET ?`;
    const [rows] = await database.execute(query, [PAGE_SIZE + 1, (Number(page) - 1) * PAGE_SIZE]);

    response.json({
      entries: rows.slice(0, PAGE_SIZE).map((row) => ({ ...row, containsSpoilers: Boolean(row.containsSpoilers) })),
      hasNextPage: rows.length > PAGE_SIZE,
    });
  });

  router.delete('/comments/:commentId', async (request, response) => {
    const { commentId } = request.params;
    if (!positiveId(commentId)) return response.status(404).json({ error: 'Comment not found.' });
    const [result] = await database.execute('DELETE FROM discussion_comments WHERE id = ?', [Number(commentId)]);
    if (!result.affectedRows) return response.status(404).json({ error: 'Comment not found.' });
    response.status(204).end();
  });

  router.delete('/reviews/:storyId/:userId', async (request, response) => {
    const { storyId, userId } = request.params;
    if (!validStoryId(storyId) || !positiveId(userId)) {
      return response.status(404).json({ error: 'Review not found.' });
    }
    const [result] = await database.execute('DELETE FROM story_reviews WHERE story_id = ? AND user_id = ?',
      [storyId, Number(userId)]);
    if (!result.affectedRows) return response.status(404).json({ error: 'Review not found.' });
    response.status(204).end();
  });

  return router;
}
