import { Router } from 'express';

const PAGE_SIZE = 10;
const REVIEW_COLUMNS = `r.user_id AS userId, u.username, r.rating, r.body,
  r.contains_spoilers AS containsSpoilers, CONVERT_TZ(r.updated_at, @@session.time_zone, '+00:00') AS updatedAt, (u.role = 'admin') AS isAdmin`;

function presentReview(row) {
  return { ...row, containsSpoilers: Boolean(row.containsSpoilers), isAdmin: Boolean(row.isAdmin) };
}

export function createReviews(database, { readUser, requireUser, validStoryId }) {
  const router = Router({ mergeParams: true });

  router.use(async (request, response, next) => {
    const { id } = request.params;
    if (!validStoryId(id)) return response.status(404).json({ error: 'Story not found.' });
    const [[story]] = await database.execute('SELECT id FROM stories WHERE id = ?', [id]);
    if (!story) return response.status(404).json({ error: 'Story not found.' });
    next();
  });

  router.get('/', async (request, response) => {
    const requested = Number(request.query.page ?? 1);
    if (!Number.isSafeInteger(requested) || requested < 1) {
      return response.status(400).json({ error: 'Invalid review page.' });
    }
    const { id } = request.params;
    const user = await readUser(request);
    const [[{ count, average }]] = await database.execute(
      'SELECT COUNT(*) AS count, AVG(rating) AS average FROM story_reviews WHERE story_id = ?', [id]
    );
    const pageCount = Math.max(1, Math.ceil(count / PAGE_SIZE));
    const page = Math.min(requested, pageCount);
    // TiDB rejects LIMIT/OFFSET parameters in prepared statements. query() escapes values client-side.
    const [rows] = await database.query(
      `SELECT ${REVIEW_COLUMNS} FROM story_reviews AS r JOIN users AS u ON u.id = r.user_id
       WHERE r.story_id = ? ORDER BY r.updated_at DESC, r.user_id DESC LIMIT ? OFFSET ?`,
      [id, PAGE_SIZE, (page - 1) * PAGE_SIZE]
    );
    let ownReview = null;
    if (user) {
      const [[own]] = await database.execute(
        `SELECT ${REVIEW_COLUMNS} FROM story_reviews AS r JOIN users AS u ON u.id = r.user_id
         WHERE r.story_id = ? AND r.user_id = ?`,
        [id, user.id]
      );
      if (own) ownReview = presentReview(own);
    }
    response.json({
      reviews: rows.map(presentReview), ownReview, count, page, pageCount,
      average: average === null ? null : Number(average),
    });
  });

  router.put('/', requireUser, async (request, response) => {
    const { rating, body, containsSpoilers } = request.body ?? {};
    const text = typeof body === 'string' ? body.trim() : '';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !text || text.length > 2000 ||
        typeof containsSpoilers !== 'boolean') {
      return response.status(400).json({ error: 'Choose a rating from 1 to 5 and write a review of 1 to 2,000 characters.' });
    }
    await database.execute(
      `INSERT INTO story_reviews (user_id, story_id, rating, body, contains_spoilers) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = ?, body = ?, contains_spoilers = ?, updated_at = CURRENT_TIMESTAMP(3)`,
      [request.user.id, request.params.id, rating, text, containsSpoilers, rating, text, containsSpoilers]
    );
    response.status(204).end();
  });

  router.delete('/', requireUser, async (request, response) => {
    await database.execute('DELETE FROM story_reviews WHERE story_id = ? AND user_id = ?',
      [request.params.id, request.user.id]);
    response.status(204).end();
  });

  return router;
}
