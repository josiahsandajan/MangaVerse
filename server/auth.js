import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { withTransaction } from './db.js';
import { createResetEmailSender, RESET_EMAIL_TIMEOUT_MS } from './resetEmail.js';

const COOKIE_NAME = process.env.NODE_ENV === 'production' ? '__Host-mv_session' : 'mv_session';
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};
const SESSION_DAYS = 7;
const BCRYPT_ROUNDS = 12;
const dummyHash = await bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_ROUNDS);

function hashToken(token) {
  return createHash('sha256').update(token).digest();
}

function sessionHash(request) {
  const prefix = `${COOKIE_NAME}=`;
  const token = request.get('cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))?.slice(prefix.length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? hashToken(token) : null;
}

async function issueSession(connection, request, userId) {
  const previous = sessionHash(request);
  if (previous) await connection.execute('DELETE FROM sessions WHERE token_hash = ?', [previous]);

  const token = randomBytes(32).toString('base64url');
  await connection.execute(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, TIMESTAMPADD(DAY, ?, UTC_TIMESTAMP(3)))',
    [hashToken(token), userId, SESSION_DAYS]
  );
  return token;
}

function sendSession(response, token, user, status = 200) {
  response.cookie(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge: SESSION_DAYS * 86400000 });
  response.status(status).json({ user });
}

const field = (body, name) => typeof body?.[name] === 'string' ? body[name] : '';
const validEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPassword = (password) => password.length >= 12 && Buffer.byteLength(password, 'utf8') <= 72;

export function createAuth(database, { limit = 15, sendResetEmail = createResetEmailSender() } = {}) {
  const router = Router();
  const attemptOptions = {
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in 15 minutes.' },
  };
  const attempts = rateLimit(attemptOptions);
  const accountAttempts = rateLimit(attemptOptions);
  const resetRequests = rateLimit({ ...attemptOptions, limit: 5 });
  const resetAttempts = rateLimit(attemptOptions);

  async function readUser(request) {
    const tokenHash = sessionHash(request);
    if (!tokenHash) return null;
    const [[user]] = await database.execute(
      `SELECT u.id, u.username, u.role
       FROM sessions AS s JOIN users AS u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3)`,
      [tokenHash]
    );
    return user ?? null;
  }

  async function requireUser(request, response, next) {
    request.user = await readUser(request);
    if (!request.user) return response.status(401).json({ error: 'Sign in to continue.' });
    next();
  }

  const requireAdmin = [requireUser, (request, response, next) => {
    if (request.user.role !== 'admin') {
      return response.status(403).json({ error: 'Administrator access is required.' });
    }
    next();
  }];

  router.get('/session', async (request, response) => {
    response.json({ user: await readUser(request) });
  });

  router.post('/forgot-password', resetRequests, async (request, response) => {
    const email = field(request.body, 'email').trim().toLowerCase();
    if (!validEmail(email)) return response.status(400).json({ error: 'Enter a valid email address.' });
    if (!sendResetEmail) return response.status(503).json({ error: 'Password reset email is temporarily unavailable.' });

    // Wait through the provider's timeout window even for unmatched emails.
    const minimumResponseTime = delay(RESET_EMAIL_TIMEOUT_MS + 300);
    const token = randomBytes(32).toString('base64url');
    const [[candidate]] = await database.execute('SELECT id, email FROM users WHERE email = ?', [email]);
    const recipient = candidate && await withTransaction(database, async (connection) => {
      const [[account]] = await connection.execute(
        'SELECT id, email FROM users WHERE id = ? FOR UPDATE', [candidate.id]
      );
      if (!account || account.email !== candidate.email) return null;
      const [[recent]] = await connection.execute(
        `SELECT user_id FROM password_reset_tokens
         WHERE user_id = ? AND requested_at > TIMESTAMPADD(SECOND, -60, UTC_TIMESTAMP(3)) FOR UPDATE`, [account.id]
      );
      if (recent) return null;
      const tokenHash = hashToken(token);
      await connection.execute(
        `INSERT INTO password_reset_tokens (user_id, token_hash, requested_at, expires_at)
         VALUES (?, ?, UTC_TIMESTAMP(3), TIMESTAMPADD(MINUTE, 30, UTC_TIMESTAMP(3)))
         ON DUPLICATE KEY UPDATE token_hash = ?, requested_at = UTC_TIMESTAMP(3),
           expires_at = TIMESTAMPADD(MINUTE, 30, UTC_TIMESTAMP(3))`, [account.id, tokenHash, tokenHash]
      );
      return account.email;
    });

    if (recipient) {
      try {
        await sendResetEmail(recipient, token);
      } catch {
        console.error('MangaVerse could not send a password reset email. Check mail provider configuration and delivery.');
      }
    }
    await minimumResponseTime;
    response.status(202).json({ message: 'If an account uses that email, you’ll receive a password reset link.' });
  });

  router.post('/reset-password', resetAttempts, async (request, response) => {
    const token = field(request.body, 'token');
    const password = field(request.body, 'password');
    const invalidLink = () => response.status(400).json({ error: 'That reset link is invalid or expired. Request a new link.' });
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return invalidLink();
    if (!validPassword(password)) {
      return response.status(400).json({ error: 'Use at least 12 characters and at most 72 UTF-8 bytes.' });
    }
    const tokenHash = hashToken(token);
    const [[candidate]] = await database.execute(
      'SELECT user_id FROM password_reset_tokens WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP(3)', [tokenHash]
    );
    if (!candidate) return invalidLink();

    const changed = await withTransaction(database, async (connection) => {
      const id = candidate.user_id;
      const [[account]] = await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [id]);
      const [[reset]] = await connection.execute(
        `SELECT user_id FROM password_reset_tokens
         WHERE user_id = ? AND token_hash = ? AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`, [id, tokenHash]
      );
      if (!account || !reset) return false;
      await connection.execute('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(password, BCRYPT_ROUNDS), id]);
      await connection.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [id]);
      await connection.execute('DELETE FROM sessions WHERE user_id = ?', [id]);
      return true;
    });
    if (!changed) return invalidLink();
    response.status(204).end();
  });

  router.get('/account', requireUser, async (request, response) => {
    const [[account]] = await database.execute('SELECT email FROM users WHERE id = ?', [request.user.id]);
    response.json({ email: account.email });
  });

  // Serialize credential changes and sign-ins on the user row. Recheck the
  // session after acquiring the lock in case a queued request was revoked.
  async function updateAccount(request, response, update) {
    const currentPassword = field(request.body, 'currentPassword');
    if (!validPassword(currentPassword)) return response.status(403).json({ error: 'Current password is incorrect.' });
    const id = request.user.id;
    const tokenHash = sessionHash(request);
    const result = await withTransaction(database, async (connection) => {
      const [[account]] = await connection.execute(
        'SELECT id, username, role, email, password_hash FROM users WHERE id = ? FOR UPDATE', [id]
      );
      const [[session]] = await connection.execute(
        'SELECT user_id FROM sessions WHERE token_hash = ? AND user_id = ? AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE',
        [tokenHash, id]
      );
      if (!account || !session) return { status: 401, error: 'Sign in to continue.' };
      if (!await bcrypt.compare(currentPassword, account.password_hash)) {
        return { status: 403, error: 'Current password is incorrect.' };
      }
      return update(connection, account, tokenHash);
    });
    if (result.error) return response.status(result.status).json({ error: result.error });
    if (result.token) return sendSession(response, result.token, request.user);
    response.json(result);
  }

  router.put('/account/email', requireUser, accountAttempts, async (request, response) => {
    const email = field(request.body, 'email').trim().toLowerCase();
    if (!validEmail(email)) return response.status(400).json({ error: 'Enter a valid email address.' });
    try {
      await updateAccount(request, response, async (connection, account, tokenHash) => {
        if (email !== account.email) {
          await connection.execute('UPDATE users SET email = ? WHERE id = ?', [email, account.id]);
          await connection.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [account.id]);
          await connection.execute('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [account.id, tokenHash]);
        }
        return { email };
      });
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      response.status(409).json({ error: 'That email address is already in use.' });
    }
  });

  router.put('/account/password', requireUser, accountAttempts, async (request, response) => {
    const password = field(request.body, 'password');
    if (!validPassword(password)) {
      return response.status(400).json({ error: 'Use at least 12 characters and at most 72 UTF-8 bytes.' });
    }
    await updateAccount(request, response, async (connection, account) => {
      if (password === field(request.body, 'currentPassword')) {
        return { status: 400, error: 'Choose a different password.' };
      }
      await connection.execute('UPDATE users SET password_hash = ? WHERE id = ?',
        [await bcrypt.hash(password, BCRYPT_ROUNDS), account.id]);
      await connection.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [account.id]);
      await connection.execute('DELETE FROM sessions WHERE user_id = ?', [account.id]);
      return { token: await issueSession(connection, request, account.id) };
    });
  });

  router.post('/account/sign-out-others', requireUser, accountAttempts, async (request, response) => {
    await updateAccount(request, response, async (connection, account, tokenHash) => {
      const [result] = await connection.execute('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?',
        [account.id, tokenHash]);
      return { signedOut: result.affectedRows };
    });
  });

  router.post('/register', attempts, async (request, response) => {
    const username = field(request.body, 'username').trim();
    const email = field(request.body, 'email').trim().toLowerCase();
    const password = field(request.body, 'password');
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username) || !validEmail(email) || !validPassword(password)) {
      return response.status(400).json({
        error: 'Use a valid email, a 3–24 character username (letters, numbers, underscores), and a password of at least 12 characters and at most 72 UTF-8 bytes.',
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    try {
      const { token, user } = await withTransaction(database, async (connection) => {
        const [result] = await connection.execute(
          'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
          [username, email, passwordHash]
        );
        const user = { id: result.insertId, username, role: 'reader' };
        return { user, token: await issueSession(connection, request, user.id) };
      });
      sendSession(response, token, user, 201);
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      response.status(409).json({ error: 'That username or email is already in use.' });
    }
  });

  router.post('/login', attempts, async (request, response) => {
    const email = field(request.body, 'email').trim().toLowerCase();
    const password = field(request.body, 'password');
    if (!validEmail(email) || !validPassword(password)) {
      return response.status(401).json({ error: 'Email or password is incorrect.' });
    }
    const [[row]] = await database.execute(
      'SELECT id, username, role, password_hash FROM users WHERE email = ?',
      [email]
    );
    const valid = await bcrypt.compare(password, row?.password_hash ?? dummyHash);
    if (!row || !valid) return response.status(401).json({ error: 'Email or password is incorrect.' });
    const result = await withTransaction(database, async (connection) => {
      const [[current]] = await connection.execute(
        'SELECT id, username, role, email, password_hash FROM users WHERE id = ? FOR UPDATE', [row.id]
      );
      if (!current || current.email !== email || current.password_hash !== row.password_hash) return null;
      const { id, username, role } = current;
      return { user: { id, username, role }, token: await issueSession(connection, request, id) };
    });
    if (!result) return response.status(401).json({ error: 'Email or password is incorrect.' });
    sendSession(response, result.token, result.user);
  });

  router.post('/logout', async (request, response) => {
    const tokenHash = sessionHash(request);
    if (tokenHash) await database.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    response.clearCookie(COOKIE_NAME, COOKIE_OPTIONS).status(204).end();
  });

  return { router, requireUser, requireAdmin, readUser };
}
