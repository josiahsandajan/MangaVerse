import { Router } from 'express';
import { utcTimestampSql } from './db.js';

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
    const [[notifications], unreadCount] = await Promise.all([
      database.execute(
        `SELECT n.id, u.username, ${utcTimestampSql('n.created_at')} AS createdAt, (n.read_at IS NOT NULL) AS isRead
         FROM follow_notifications AS n JOIN users AS u ON u.id = n.actor_id
         WHERE n.recipient_id = ? ORDER BY n.id DESC LIMIT 30`,
        [userId]
      ),
      countUnread(userId),
    ]);
    response.json({
      notifications: notifications.map((entry) => ({ ...entry, isRead: Boolean(entry.isRead) })),
      unreadCount,
    });
  });

  router.put('/read', async (request, response) => {
    await database.execute(
      'UPDATE follow_notifications SET read_at = CURRENT_TIMESTAMP(3) WHERE recipient_id = ? AND read_at IS NULL',
      [request.user.id]
    );
    response.status(204).end();
  });

  router.put('/:id/read', async (request, response) => {
    const { id } = request.params;
    if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 4294967295) {
      return response.status(404).json({ error: 'Notification not found.' });
    }

    const params = [Number(id), request.user.id];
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
