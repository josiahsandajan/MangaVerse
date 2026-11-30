import { Router } from 'express';

export function createProfiles(database, requireUser) {
  const router = Router();

  router.get('/:username', async (request, response) => {
    const { username } = request.params;
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
      return response.status(404).json({ error: 'Profile not found.' });
    }
    const [[row]] = await database.execute(
      `SELECT u.username, u.created_at AS joinedAt, p.bio, (u.role = 'admin') AS isAdmin
       FROM users AS u LEFT JOIN user_profiles AS p ON p.user_id = u.id WHERE u.username = ?`,
      [username]
    );
    if (!row) return response.status(404).json({ error: 'Profile not found.' });
    response.json({
      profile: { username: row.username, bio: row.bio ?? '', joinedAt: row.joinedAt, isAdmin: Boolean(row.isAdmin) },
    });
  });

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
