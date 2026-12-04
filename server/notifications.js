import { Router } from 'express';
import { utcTimestampSql } from './db.js';

const PAGE_SIZE = 30;
const MAX_NOTIFICATION_ID = 4294967295;

function notificationId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= MAX_NOTIFICATION_ID
    ? Number(value)
    : null;
}

export function createNotifications(database, requireUser) {
  const router = Router();
  router.use(requireUser);

  async function countUnread(userId) {
    const [[{ unreadCount }]] = await database.execute(
      'SELECT COUNT(*) AS unreadCount FROM follow_notifications WHERE recipient_id = ? AND read_at IS NULL', [userId]
    );
    return Number(unreadCount);
  }

  router.get('/unread-count', async (request, response) => {
    response.json({ unreadCount: await countUnread(request.user.id) });
  });

  router.get('/', async (request, response) => {
    const userId = request.user.id;
    const before = request.query.before === undefined ? MAX_NOTIFICATION_ID + 1 : notificationId(request.query.before);
    if (before === null) return response.status(400).json({ error: 'Invalid notification page.' });
    const [[notifications], unreadCount] = await Promise.all([
      database.execute(
        `SELECT n.id, u.username, ${utcTimestampSql('n.created_at')} AS createdAt, (n.read_at IS NOT NULL) AS isRead
         FROM follow_notifications AS n JOIN users AS u ON u.id = n.actor_id
         WHERE n.recipient_id = ? AND n.id < ? ORDER BY n.id DESC LIMIT ?`,
        [userId, before, PAGE_SIZE + 1]
      ),
      countUnread(userId),
    ]);
    const page = notifications.slice(0, PAGE_SIZE);
    response.json({ notifications: page.map((entry) => ({ ...entry, isRead: Boolean(entry.isRead) })),
      unreadCount, nextCursor: notifications.length > PAGE_SIZE ? page.at(-1).id : null });
  });

  router.put('/read', async (request, response) => {
    await database.execute(
      'UPDATE follow_notifications SET read_at = CURRENT_TIMESTAMP(3) WHERE recipient_id = ? AND read_at IS NULL',
      [request.user.id]
    );
    response.status(204).end();
  });

  router.put('/:id/read', async (request, response) => {
    const id = notificationId(request.params.id);
    if (id === null) {
      return response.status(404).json({ error: 'Notification not found.' });
    }

    const params = [id, request.user.id];
    const [result] = await database.execute(
      'UPDATE follow_notifications SET read_at = CURRENT_TIMESTAMP(3) WHERE id = ? AND recipient_id = ? AND read_at IS NULL',
      params
    );
    if (!result.affectedRows) {
      const [[notification]] = await database.execute('SELECT id FROM follow_notifications WHERE id = ? AND recipient_id = ?', params);
      if (!notification) return response.status(404).json({ error: 'Notification not found.' });
    }
    response.status(204).end();
  });

  return router;
}
