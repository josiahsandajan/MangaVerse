import { Router } from 'express';
import { REPORT_REASONS } from '../src/data/reportReasons.js';

const PAGE_SIZE = 20;
const MAX_ID = 4294967295;

function positiveId(value) {
  return /^[1-9]\d{0,9}$/.test(value) && Number(value) <= MAX_ID;
}

const REPORT_TARGETS = new Map([
  ['comment', ['discussion_comments', 'id']],
  ['review', ['story_reviews', 'user_id']],
  ['source', ['reading_sources', 'id']],
]);

export function createReport(database, validStoryId) {
  return async (request, response) => {
    const { kind, storyId, targetId, reason } = request.body ?? {};
    const target = REPORT_TARGETS.get(kind);
    if (!target || typeof storyId !== 'string' || !validStoryId(storyId) ||
        !Number.isInteger(targetId) || !positiveId(targetId) || !REPORT_REASONS[kind].some(({ value }) => value === reason)) {
      return response.status(400).json({ error: 'Choose a valid report reason and item.' });
    }

    const [table, identifier] = target;
    const [[entry]] = await database.execute(`SELECT 1 FROM ${table} WHERE story_id = ? AND ${identifier} = ?`, [storyId, targetId]);
    if (!entry) return response.status(404).json({ error: 'This item is no longer available.' });
    await database.execute(
      `INSERT INTO reader_reports (user_id, story_id, kind, target_id, reason) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE reason = IF(resolved_at IS NULL, reason, ?),
         created_at = IF(resolved_at IS NULL, created_at, CURRENT_TIMESTAMP(3)), resolved_at = NULL`,
      [request.user.id, storyId, kind, targetId, reason, reason]
    );
    response.status(204).end();
  };
}

export function createModeration(database, { requireAdmin, validStoryId }) {
  const router = Router();
  router.use(requireAdmin);

  router.get('/reports', async (request, response) => {
    const { page = '1' } = request.query;
    if (typeof page !== 'string' || !positiveId(page)) {
      return response.status(400).json({ error: 'Invalid report page.' });
    }
    const [rows] = await database.execute(
      `SELECT p.id, p.story_id AS storyId, p.kind, p.target_id AS targetId, p.reason, CONVERT_TZ(p.created_at, @@session.time_zone, '+00:00') AS createdAt,
         s.title, COALESCE(c.body, r.body) AS body, rs.provider, rs.url
       FROM reader_reports AS p JOIN stories AS s ON s.id = p.story_id
       LEFT JOIN discussion_comments AS c ON p.kind = 'comment' AND c.id = p.target_id AND c.story_id = p.story_id
       LEFT JOIN story_reviews AS r ON p.kind = 'review' AND r.user_id = p.target_id AND r.story_id = p.story_id
       LEFT JOIN reading_sources AS rs ON p.kind = 'source' AND rs.id = p.target_id AND rs.story_id = p.story_id
       WHERE p.resolved_at IS NULL ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`,
      [PAGE_SIZE + 1, (Number(page) - 1) * PAGE_SIZE]
    );
    response.json({ entries: rows.slice(0, PAGE_SIZE), hasNextPage: rows.length > PAGE_SIZE });
  });

  router.put('/reports/:reportId', async (request, response) => {
    const { reportId } = request.params;
    if (!positiveId(reportId)) return response.status(404).json({ error: 'Report not found.' });
    const [result] = await database.execute(
      'UPDATE reader_reports SET resolved_at = COALESCE(resolved_at, CURRENT_TIMESTAMP(3)) WHERE id = ?', [Number(reportId)]
    );
    if (!result.affectedRows) return response.status(404).json({ error: 'Report not found.' });
    response.status(204).end();
  });

  router.get('/', async (request, response) => {
    const { type = 'comments', page = '1' } = request.query;
    if ((type !== 'comments' && type !== 'reviews') || typeof page !== 'string' || !positiveId(page)) {
      return response.status(400).json({ error: 'Invalid moderation page.' });
    }

    const query = type === 'comments'
      ? `SELECT c.id, c.chapter, c.story_id AS storyId, s.title, u.username, c.body,
          c.contains_spoilers AS containsSpoilers, CONVERT_TZ(c.created_at, @@session.time_zone, '+00:00') AS activityAt
         FROM discussion_comments AS c JOIN stories AS s ON s.id = c.story_id JOIN users AS u ON u.id = c.user_id
         ORDER BY c.id DESC LIMIT ? OFFSET ?`
      : `SELECT r.user_id AS userId, r.story_id AS storyId, s.title, u.username, r.body, r.rating,
          r.contains_spoilers AS containsSpoilers, CONVERT_TZ(r.updated_at, @@session.time_zone, '+00:00') AS activityAt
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
