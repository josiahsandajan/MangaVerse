import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { withTransaction } from './db.js';
import { createResetEmailSender, RESET_EMAIL_TIMEOUT_MS } from './resetEmail.js';
import { createAccountCodes, emailCodeSecret, hashToken, invalidCode, isCode, isGrant } from './accountCodes.js';

const COOKIE_NAME = process.env.NODE_ENV === 'production' ? '__Host-mv_session' : 'mv_session';
const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const BCRYPT_ROUNDS = 12;
const dummyHash = await bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_ROUNDS);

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
  // Bind a UTC DATETIME(3) value directly for TiDB compatibility.
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString().slice(0, 23).replace('T', ' ');
  await connection.execute(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
    [hashToken(token), userId, expiresAt]
  );
  return token;
}

function sendSession(response, token, user, status = 200) {
  response.cookie(COOKIE_NAME, token, { ...COOKIE_OPTIONS, maxAge: SESSION_DURATION_MS });
  response.status(status).json({ user });
}

const field = (body, name) => typeof body?.[name] === 'string' ? body[name] : '';
const validEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const validPassword = (password) => password.length >= 12 && Buffer.byteLength(password, 'utf8') <= 72;

export function createAuth(database, { limit = 15, sendResetEmail = createResetEmailSender(), codeSecret = emailCodeSecret() } = {}) {
  const router = Router();
  const codes = codeSecret ? createAccountCodes(codeSecret) : null;
  const emailAvailable = Boolean(codes && sendResetEmail);
  const mailUnavailable = { status: 503, error: 'Email codes are temporarily unavailable. Please try again later.' };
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

  async function deliverCode(email, code, purpose) {
    try {
      await sendResetEmail(email, code, purpose);
      return true;
    } catch {
      console.error('MangaVerse could not send an account email. Check the mail provider.');
      return false;
    }
  }

  async function recoveryAccount(email, work) {
    const [[candidate]] = await database.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (!candidate) return null;
    return withTransaction(database, async (connection) => {
      const [[account]] = await connection.execute('SELECT id, email FROM users WHERE id = ? FOR UPDATE', [candidate.id]);
      return account?.email === email ? work(connection, account.id) : null;
    });
  }

  async function revokeCredentials(connection, id) {
    await connection.execute("DELETE FROM account_email_codes WHERE user_id = ? AND purpose IN ('recovery', 'password-change')", [id]);
    await connection.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [id]);
    await connection.execute('DELETE FROM sessions WHERE user_id = ?', [id]);
  }

  router.post('/forgot-password', resetRequests, async (request, response) => {
    const email = field(request.body, 'email').trim().toLowerCase();
    if (!validEmail(email)) return response.status(400).json({ error: 'Enter a valid email address.' });
    if (!emailAvailable) return response.status(503).json({ error: mailUnavailable.error });
    const minimumResponseTime = delay(RESET_EMAIL_TIMEOUT_MS + 300);
    const challenge = await recoveryAccount(email, (connection, id) => codes.requestCode(connection, id, 'recovery'));
    if (challenge?.code) await deliverCode(email, challenge.code, 'recovery');
    await minimumResponseTime;
    response.status(202).json({ message: 'If that email is registered and delivery succeeds, a code will arrive shortly.', retryAfter: 60 });
  });

  router.post('/recovery/verify', resetAttempts, async (request, response) => {
    const email = field(request.body, 'email').trim().toLowerCase();
    const code = field(request.body, 'code');
    if (!validEmail(email) || !isCode(code)) return response.status(400).json(invalidCode);
    if (!codes) return response.status(503).json({ error: mailUnavailable.error });
    const grant = await recoveryAccount(email, (connection, id) => codes.verifyCode(connection, id, 'recovery', code));
    if (!grant) return response.status(400).json(invalidCode);
    response.json({ grant });
  });

  router.post('/recovery/password', resetAttempts, async (request, response) => {
    const email = field(request.body, 'email').trim().toLowerCase();
    const grant = field(request.body, 'grant');
    const password = field(request.body, 'password');
    if (!validPassword(password)) return response.status(400).json({ error: 'Use at least 12 characters and at most 72 UTF-8 bytes.' });
    if (!codes || !validEmail(email) || !isGrant(grant)) return response.status(400).json(invalidCode);
    const changed = await recoveryAccount(email, async (connection, id) => {
      if (!await codes.useGrant(connection, id, 'recovery', grant)) return false;
      await connection.execute('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(password, BCRYPT_ROUNDS), id]);
      await revokeCredentials(connection, id);
      return true;
    });
    if (!changed) return response.status(400).json({ error: 'Your reset session expired. Request a new code.' });
    response.status(204).end();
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
      await revokeCredentials(connection, id);
      return true;
    });
    if (!changed) return invalidLink();
    response.status(204).end();
  });

  router.get('/account', requireUser, async (request, response) => {
    const [[account]] = await database.execute('SELECT email, email_verified_at FROM users WHERE id = ?', [request.user.id]);
    if (!account) return response.status(401).json({ error: 'Sign in to continue.' });
    response.json({ email: account.email, emailVerified: Boolean(account.email_verified_at), emailAvailable });
  });

  // Serialize credential changes and sign-ins on the user row. Recheck the
  // session after acquiring the lock in case a queued request was revoked.
  async function updateAccount(request, response, update, needsPassword = true) {
    const currentPassword = field(request.body, 'currentPassword');
    if (needsPassword && !validPassword(currentPassword)) return response.status(403).json({ error: 'Current password is incorrect.' });
    const id = request.user.id;
    const tokenHash = sessionHash(request);
    const result = await withTransaction(database, async (connection) => {
      const [[account]] = await connection.execute(
        'SELECT id, username, role, email, password_hash, email_verified_at FROM users WHERE id = ? FOR UPDATE', [id]
      );
      const [[session]] = await connection.execute(
        'SELECT user_id FROM sessions WHERE token_hash = ? AND user_id = ? AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE',
        [tokenHash, id]
      );
      if (!account || !session) return { status: 401, error: 'Sign in to continue.' };
      if (needsPassword && !await bcrypt.compare(currentPassword, account.password_hash)) {
        return { status: 403, error: 'Current password is incorrect.' };
      }
      return update(connection, account, tokenHash);
    });
    if (result.code) {
      if (!await deliverCode(result.email, result.code, result.purpose)) {
        return response.status(503).json({ error: 'The email service could not send your code. Try again in a minute.' });
      }
      return response.status(202).json({ retryAfter: result.retryAfter });
    }
    if (result.retryAfter) response.set('Retry-After', String(result.retryAfter));
    if (result.error) return response.status(result.status).json({ error: result.error });
    if (result.clearSession) return response.clearCookie(COOKIE_NAME, COOKIE_OPTIONS).status(204).end();
    if (result.token) return sendSession(response, result.token, request.user);
    response.json(result);
  }

  router.put('/account/email', requireUser, accountAttempts, async (request, response) => {
    const email = field(request.body, 'email').trim().toLowerCase();
    if (!validEmail(email)) return response.status(400).json({ error: 'Enter a valid email address.' });
    try {
      await updateAccount(request, response, async (connection, account, tokenHash) => {
        if (email !== account.email) {
          await connection.execute('UPDATE users SET email = ?, email_verified_at = NULL WHERE id = ?', [email, account.id]);
          await connection.execute('DELETE FROM account_email_codes WHERE user_id = ?', [account.id]);
          await connection.execute('DELETE FROM password_reset_tokens WHERE user_id = ?', [account.id]);
          await connection.execute('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [account.id, tokenHash]);
        }
        return { email, emailVerified: email === account.email && Boolean(account.email_verified_at) };
      });
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      response.status(409).json({ error: 'That email address is already in use.' });
    }
  });

  function sendAccountCode(purpose, needsPassword) {
    return async (request, response) => {
      if (!emailAvailable) return response.status(503).json({ error: mailUnavailable.error });
      await updateAccount(request, response, async (connection, account, tokenHash) => {
        if (purpose === 'email-verification' && account.email_verified_at) return { emailVerified: true };
        const challenge = await codes.requestCode(connection, account.id, purpose, needsPassword ? tokenHash : null);
        return challenge.code
          ? { ...challenge, purpose, email: account.email }
          : { status: 429, error: 'A code was requested recently. Wait before sending another.', retryAfter: challenge.retryAfter };
      }, needsPassword);
    };
  }

  router.post('/account/verification/code', requireUser, accountAttempts, sendAccountCode('email-verification', false));
  router.post('/account/password/code', requireUser, accountAttempts, sendAccountCode('password-change', true));

  function verifyAccountCode(purpose) {
    return async (request, response) => {
      const code = field(request.body, 'code');
      if (!codes || !isCode(code)) return response.status(400).json(invalidCode);
      await updateAccount(request, response, async (connection, account, tokenHash) => {
        const verifyingEmail = purpose === 'email-verification';
        const grant = await codes.verifyCode(connection, account.id, purpose, code, verifyingEmail ? null : tokenHash);
        if (!grant) return { status: 400, ...invalidCode };
        if (!verifyingEmail) return { grant };
        await connection.execute('UPDATE users SET email_verified_at = UTC_TIMESTAMP(3) WHERE id = ?', [account.id]);
        await connection.execute('DELETE FROM account_email_codes WHERE user_id = ? AND purpose = ?', [account.id, purpose]);
        return { emailVerified: true };
      }, false);
    };
  }

  router.post('/account/verification/verify', requireUser, accountAttempts, verifyAccountCode('email-verification'));
  router.post('/account/password/verify', requireUser, accountAttempts, verifyAccountCode('password-change'));

  router.put('/account/password', requireUser, accountAttempts, async (request, response) => {
    const password = field(request.body, 'password');
    const grant = field(request.body, 'grant');
    if (!validPassword(password)) {
      return response.status(400).json({ error: 'Use at least 12 characters and at most 72 UTF-8 bytes.' });
    }
    if (!codes || !isGrant(grant)) return response.status(400).json(invalidCode);
    await updateAccount(request, response, async (connection, account, tokenHash) => {
      if (!await codes.useGrant(connection, account.id, 'password-change', grant, tokenHash)) {
        return { status: 400, error: 'Your verification session expired. Request a new code.' };
      }
      if (await bcrypt.compare(password, account.password_hash)) return { status: 400, error: 'Choose a different password.' };
      await connection.execute('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(password, BCRYPT_ROUNDS), account.id]);
      await revokeCredentials(connection, account.id);
      return { token: await issueSession(connection, request, account.id) };
    }, false);
  });

  router.delete('/account', requireUser, accountAttempts, async (request, response) => {
    if (field(request.body, 'confirmation') !== 'DELETE') {
      return response.status(400).json({ error: 'Type DELETE to confirm account deletion.' });
    }
    await updateAccount(request, response, async (connection, account) => {
      if (account.role === 'admin') return { status: 403, error: 'Administrator accounts must be removed by the database operator.' };
      await connection.execute(
        "DELETE p FROM reader_reports AS p JOIN discussion_comments AS c ON p.kind = 'comment' AND p.target_id = c.id AND p.story_id = c.story_id WHERE c.user_id = ?",
        [account.id]
      );
      await connection.execute("DELETE FROM reader_reports WHERE kind = 'review' AND target_id = ?", [account.id]);
      await connection.execute('DELETE FROM users WHERE id = ?', [account.id]);
      return { clearSession: true };
    });
  });

  router.post('/account/sign-out-others', requireUser, accountAttempts, async (request, response) => {
    await updateAccount(request, response, async (connection, account, tokenHash) => {
      const [result] = await connection.execute('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?',
        [account.id, tokenHash]);
      return { signedOut: result.affectedRows };
    });
  });

  router.post('/account/sign-out-all', requireUser, accountAttempts, async (request, response) => {
    await updateAccount(request, response, async (connection, account) => {
      await connection.execute('DELETE FROM sessions WHERE user_id = ?', [account.id]);
      await connection.execute("DELETE FROM account_email_codes WHERE user_id = ? AND purpose = 'password-change'", [account.id]);
      return { clearSession: true };
    });
  });

  
  router.post('/register', attempts, async (request, response) => {
    const username = field(request.body, 'username').trim();
    const email = field(request.body, 'email').trim().toLowerCase();
    const password = field(request.body, 'password');

    if (!/^[A-Za-z0-9_]{3,24}$/.test(username) || !validEmail(email) || !validPassword(password)) {
      return response.status(400).json({
        error: 'Use a valid email, a 3-24 character username (letters, numbers, underscores), and a password of at least 12 characters and at most 72 UTF-8 bytes.',
      });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    let registrationStage = 'users.insert';

    try {
      const { token, user, verification } = await withTransaction(database, async (connection) => {
        registrationStage = 'users.insert';

        const [result] = await connection.execute(
          'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
          [username, email, passwordHash]
        );

        const user = { id: result.insertId, username, role: 'reader' };

        registrationStage = 'account_email_codes.requestCode';
        const verification = emailAvailable
          ? await codes.requestCode(connection, user.id, 'email-verification')
          : null;

        registrationStage = 'sessions.issueSession';
        const token = await issueSession(connection, request, user.id);

        return { user, token, verification };
      });

      registrationStage = 'email.delivery';
      const verificationSent = verification?.code
        ? await deliverCode(email, verification.code, 'email-verification')
        : false;

      sendSession(response, token, { ...user, verificationSent }, 201);
    } catch (error) {
      console.error('MangaVerse registration failed:', {
        stage: registrationStage,
        code: error.code ?? error.name,
        errno: error.errno,
        sqlMessage: error.sqlMessage,
      });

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
