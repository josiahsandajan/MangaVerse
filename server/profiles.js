import { Router } from 'express';
import { utcTimestampSql, withTransaction } from './db.js';

const FOLLOW_PAGE_SIZE = 20;

function validUsername(username) {
  return /^[A-Za-z0-9_]{3,24}$/.test(username);
}

async function readFollowState(database, profileId, viewerId) {
  const [[row]] = await database.execute(
    `SELECT COUNT(CASE WHEN followed_id = ? THEN 1 END) AS followerCount,
            COUNT(CASE WHEN follower_id = ? THEN 1 END) AS followingCount,
            COUNT(CASE WHEN follower_id = ? AND followed_id = ? THEN 1 END) AS viewerFollowCount
     FROM user_follows WHERE follower_id = ? OR followed_id = ?`,
    [profileId, profileId, viewerId, profileId, profileId, profileId]
  );
  return {
    followerCount: Number(row.followerCount),
    followingCount: Number(row.followingCount),
    isFollowing: Number(row.viewerFollowCount) > 0,
  };
}

export function createProfiles(database, { readUser, requireUser }) {
  const router = Router();

  router.get('/:username', async (request, response) => {
    const { username } = request.params;
    if (!validUsername(username)) {
      return response.status(404).json({ error: 'Profile not found.' });
    }
    const [[row]] = await database.execute(
      `SELECT u.id, u.username, ${utcTimestampSql('u.created_at')} AS joinedAt, p.bio, (u.role = 'admin') AS isAdmin
       FROM users AS u LEFT JOIN user_profiles AS p ON p.user_id = u.id WHERE u.username = ?`,
      [username]
    );
    if (!row) return response.status(404).json({ error: 'Profile not found.' });
    const viewer = await readUser(request);
    const follows = await readFollowState(database, row.id, viewer?.id ?? null);
    response.json({
      profile: {
        username: row.username, bio: row.bio ?? '', joinedAt: row.joinedAt, isAdmin: Boolean(row.isAdmin), ...follows,
      },
    });
  });

  router.get('/:username/connections/:direction', async (request, response) => {
    const { username, direction } = request.params;
    const { after } = request.query;
    if (!validUsername(username) || (direction !== 'followers' && direction !== 'following')) {
      return response.status(404).json({ error: 'Profile connections not found.' });
    }
    if (after !== undefined && (typeof after !== 'string' || !validUsername(after))) {
      return response.status(400).json({ error: 'Invalid reader cursor.' });
    }
    const [[profile]] = await database.execute('SELECT id FROM users WHERE username = ?', [username]);
    if (!profile) return response.status(404).json({ error: 'Profile not found.' });

    const followers = direction === 'followers';
    const [rows] = await database.execute(
      `SELECT u.username, (u.role = 'admin') AS isAdmin FROM user_follows AS f
       JOIN users AS u ON u.id = f.${followers ? 'follower_id' : 'followed_id'}
       WHERE f.${followers ? 'followed_id' : 'follower_id'} = ? AND u.username > ?
       ORDER BY u.username LIMIT ?`,
      [profile.id, after ?? '', FOLLOW_PAGE_SIZE + 1]
    );
    const readers = rows.slice(0, FOLLOW_PAGE_SIZE).map(({ username, isAdmin }) => ({ username, isAdmin: Boolean(isAdmin) }));
    response.json({ readers, nextCursor: rows.length > FOLLOW_PAGE_SIZE ? readers.at(-1).username : null });
  });

  async function changeFollow(request, response) {
    const { username } = request.params;
    if (!validUsername(username)) return response.status(404).json({ error: 'Profile not found.' });
    const [[target]] = await database.execute('SELECT id FROM users WHERE username = ?', [username]);
    if (!target) return response.status(404).json({ error: 'Profile not found.' });
    const followerId = request.user.id;
    if (target.id === followerId) return response.status(400).json({ error: 'You cannot follow your own profile.' });

    if (request.method === 'PUT') {
      await withTransaction(database, async (connection) => {
        try {
          await connection.execute('INSERT INTO user_follows (follower_id, followed_id) VALUES (?, ?)', [followerId, target.id]);
        } catch (error) {
          if (error.code === 'ER_DUP_ENTRY') return;
          throw error;
        }
        await connection.execute(
          `INSERT INTO follow_notifications (recipient_id, actor_id) VALUES (?, ?)
           ON DUPLICATE KEY UPDATE actor_id = follow_notifications.actor_id`,
          [target.id, followerId]
        );
      });
    } else {
      await database.execute('DELETE FROM user_follows WHERE follower_id = ? AND followed_id = ?', [followerId, target.id]);
    }
    response.json(await readFollowState(database, target.id, followerId));
  }

  router.route('/:username/follow').put(requireUser, changeFollow).delete(requireUser, changeFollow);

  router.put('/me/bio', requireUser, async (request, response) => {
    const { bio } = request.body ?? {};
    if (typeof bio !== 'string' || bio.length > 500) {
      return response.status(400).json({ error: 'Keep your bio to 500 characters or fewer.' });
    }
    const cleanedBio = bio.trim();
    await database.execute(
      `INSERT INTO user_profiles (user_id, bio) VALUES (?, ?) ON DUPLICATE KEY UPDATE bio = ?`,
      [request.user.id, cleanedBio, cleanedBio]
    );
    response.json({ bio: cleanedBio });
  });

  return router;
}
