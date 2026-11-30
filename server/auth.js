import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { withTransaction } from './db.js';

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

export function createAuth(database, { limit = 15 } = {}) {
  const router = Router();
  const attempts = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in 15 minutes.' },
  });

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
    const { id, username, role } = row;
    const token = await withTransaction(database, (connection) => issueSession(connection, request, id));
    sendSession(response, token, { id, username, role });
  });

  router.post('/logout', async (request, response) => {
    const tokenHash = sessionHash(request);
    if (tokenHash) await database.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    response.clearCookie(COOKIE_NAME, COOKIE_OPTIONS).status(204).end();
  });

  return { router, requireUser, requireAdmin, readUser };
}
