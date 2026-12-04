import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { getLinkedChapters } from '../src/data/chapterLinks.js';
import { isReadingUrl } from './catalog.js';
import { withTransaction } from './db.js';

const PAGE_SIZE = 20;
const MAX_ID = 4294967295;

function positiveId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= MAX_ID ? id : null;
}

export function createDiscussions(database, { readUser, requireUser, validStoryId }) {
  const router = Router({ mergeParams: true });
  const limitPosts = rateLimit({
    windowMs: 60_000,
    limit: 8,
    keyGenerator: (request) => String(request.user.id),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many comments. Try again in a minute.' },
  });

  router.use(async (request, response, next) => {
    const { id, chapter } = request.params;
    const number = chapter === '0' ? 0 : positiveId(chapter);
    if (!validStoryId(id) || number === null) {
      return response.status(404).json({ error: 'Discussion not found.' });
    }
    const [[story]] = await database.execute('SELECT id FROM stories WHERE id = ?', [id]);
    if (!story) return response.status(404).json({ error: 'Story not found.' });
    if (number !== 0) {
      const [sources] = await database.execute('SELECT provider, url FROM reading_sources WHERE story_id = ?', [id]);
      const chapters = getLinkedChapters(id, sources.filter(({ url }) => isReadingUrl(url)));
      if (!chapters.some((entry) => entry.number === number)) {
        return response.status(404).json({ error: 'Chapter discussion not found.' });
      }
    }
    request.discussionChapter = number;
    next();
  });

  router.get('/', async (request, response) => {
    const before = request.query.before === undefined ? MAX_ID + 1 : positiveId(request.query.before);
    if (before === null) return response.status(400).json({ error: 'Invalid comment page.' });
    const user = await readUser(request);
    const [rows] = await database.execute(
      `SELECT c.id, c.user_id AS userId, u.username, c.body, c.contains_spoilers AS containsSpoilers,
        CONVERT_TZ(c.created_at, @@session.time_zone, '+00:00') AS createdAt, (u.role = 'admin') AS isAdmin,
        c.reply_to_id AS replyTo
       FROM discussion_comments AS c JOIN users AS u ON u.id = c.user_id
       WHERE c.story_id = ? AND c.chapter = ? AND c.id < ? ORDER BY c.id DESC LIMIT ?`,
      [request.params.id, request.discussionChapter, before, PAGE_SIZE + 1]
    );
    const page = rows.slice(0, PAGE_SIZE);
    if (page.length === 0) return response.json({ comments: [], nextCursor: null });

    const commentIds = page.map(({ id }) => id);
    const [votes] = await database.execute(
      `SELECT comment_id AS commentId, COUNT(*) AS helpfulCount, MAX(user_id = ?) AS viewerVoted
       FROM discussion_comment_votes WHERE comment_id IN (${commentIds.map(() => '?').join(', ')})
       GROUP BY comment_id`,
      [user?.id ?? null, ...commentIds]
    );
    const votesByComment = new Map(votes.map((vote) => [vote.commentId, vote]));
    const parentIds = [...new Set(page.map(({ replyTo }) => replyTo).filter(Boolean))];
    const [parents] = parentIds.length ? await database.execute(
      `SELECT c.id, u.username FROM discussion_comments AS c JOIN users AS u ON u.id = c.user_id
       WHERE c.story_id = ? AND c.chapter = ? AND c.id IN (${parentIds.map(() => '?').join(', ')})`,
      [request.params.id, request.discussionChapter, ...parentIds]
    ) : [[]];
    const parentAuthors = new Map(parents.map(({ id, username }) => [id, username]));
    const comments = page.map((row) => ({
      ...row, containsSpoilers: Boolean(row.containsSpoilers),
      replyToUsername: parentAuthors.get(row.replyTo) ?? null,
      helpfulCount: votesByComment.get(row.id)?.helpfulCount ?? 0,
      viewerVoted: Boolean(votesByComment.get(row.id)?.viewerVoted),
      isAdmin: Boolean(row.isAdmin),
    }));
    response.json({ comments, nextCursor: rows.length > PAGE_SIZE ? comments.at(-1).id : null });
  });

  async function changeVote(request, response) {
    const commentId = positiveId(request.params.commentId);
    if (commentId === null) return response.status(404).json({ error: 'Comment not found.' });
    const userId = request.user.id;
    const viewerVoted = request.method === 'PUT';
    const result = await withTransaction(database, async (connection) => {
      const [[comment]] = await connection.execute(
        'SELECT user_id FROM discussion_comments WHERE id = ? AND story_id = ? AND chapter = ? FOR UPDATE',
        [commentId, request.params.id, request.discussionChapter]
      );
      if (!comment) return { status: 404, error: 'Comment not found.' };
      if (comment.user_id === userId) return { status: 403, error: 'You can vote on comments from other readers.' };
      if (viewerVoted) {
        await connection.execute(
          `INSERT INTO discussion_comment_votes (comment_id, user_id) VALUES (?, ?)
           ON DUPLICATE KEY UPDATE user_id = discussion_comment_votes.user_id`, [commentId, userId]
        );
      } else {
        await connection.execute(
          'DELETE FROM discussion_comment_votes WHERE comment_id = ? AND user_id = ?', [commentId, userId]
        );
      }
      const [[{ helpfulCount }]] = await connection.execute(
        'SELECT COUNT(*) AS helpfulCount FROM discussion_comment_votes WHERE comment_id = ?', [commentId]
      );
      return { helpfulCount, viewerVoted };
    });
    if (result.error) return response.status(result.status).json({ error: result.error });
    response.json(result);
  }

  router.route('/:commentId/vote').put(requireUser, changeVote).delete(requireUser, changeVote);

  router.post('/', requireUser, limitPosts, async (request, response) => {
    const { body, containsSpoilers, replyTo = null } = request.body ?? {};
    const text = typeof body === 'string' ? body.trim() : '';
    if (!text || text.length > 1000 || typeof containsSpoilers !== 'boolean') {
      return response.status(400).json({ error: 'Write a comment of 1 to 1,000 characters.' });
    }
    if (replyTo !== null && (!Number.isInteger(replyTo) || replyTo < 1 || replyTo > MAX_ID)) {
      return response.status(400).json({ error: 'Choose a valid comment to reply to.' });
    }
    const { id } = request.params;
    const chapter = request.discussionChapter;
    const commentId = await withTransaction(database, async (connection) => {
      if (replyTo !== null) {
        const [[parent]] = await connection.execute(
          'SELECT id FROM discussion_comments WHERE id = ? AND story_id = ? AND chapter = ? FOR UPDATE',
          [replyTo, id, chapter]
        );
        if (!parent) return null;
      }
      const [result] = await connection.execute(
        'INSERT INTO discussion_comments (story_id, chapter, user_id, body, contains_spoilers, reply_to_id) VALUES (?, ?, ?, ?, ?, ?)',
        [id, chapter, request.user.id, text, containsSpoilers, replyTo]
      );
      return result.insertId;
    });
    if (commentId === null) return response.status(404).json({ error: 'That comment is no longer available in this discussion.' });
    response.status(201).json({ id: commentId });
  });

  router.delete('/:commentId', requireUser, async (request, response) => {
    const commentId = positiveId(request.params.commentId);
    if (commentId === null) return response.status(404).json({ error: 'Comment not found.' });
    const { id: userId, role } = request.user;
    const [result] = await database.execute(
      `DELETE FROM discussion_comments
       WHERE id = ? AND story_id = ? AND chapter = ? AND (user_id = ? OR ? = 'admin')`,
      [commentId, request.params.id, request.discussionChapter, userId, role]
    );
    if (!result.affectedRows) return response.status(404).json({ error: 'Comment not found.' });
    response.status(204).end();
  });

  return router;
}
