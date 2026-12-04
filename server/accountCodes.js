import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;
export const invalidCode = { error: 'That code is incorrect, expired, or has reached its attempt limit. Request a new code if needed.' };
export const isCode = (code) => /^\d{6}$/.test(code);
export const isGrant = (grant) => /^[A-Za-z0-9_-]{43}$/.test(grant);
export const hashToken = (token) => createHash('sha256').update(token).digest();

export function emailCodeSecret() {
  const value = process.env.ACCOUNT_CODE_SECRET?.trim() ?? '';
  return /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null;
}

function digest(secret, salt, code) {
  return createHmac('sha256', secret).update(salt).update(code).digest();
}

// Call mutations while holding the user's row lock so email changes, code
// redemption, session revocation, and concurrent requests use the same order.
export function createAccountCodes(secret) {
  async function read(connection, userId, purpose) {
    const [[row]] = await connection.execute(
      `SELECT code_hash, salt, session_hash, grant_hash, attempts,
         expires_at > UTC_TIMESTAMP(3) AS active,
         GREATEST(0, CEIL(TIMESTAMPDIFF(MICROSECOND, UTC_TIMESTAMP(3),
           TIMESTAMPADD(SECOND, ?, requested_at)) / 1000000)) AS retryAfter
       FROM account_email_codes WHERE user_id = ? AND purpose = ? FOR UPDATE`, [COOLDOWN_SECONDS, userId, purpose]
    );
    return row;
  }

  async function requestCode(connection, userId, purpose, sessionHash = null) {
    const existing = await read(connection, userId, purpose);
    const retryAfter = Number(existing?.retryAfter ?? 0);
    if (retryAfter > 0) return { retryAfter };
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const salt = randomBytes(16);
    const hash = digest(secret, salt, code);
    await connection.execute(
      `INSERT INTO account_email_codes (user_id, purpose, salt, code_hash, session_hash, requested_at, expires_at)
       VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3), TIMESTAMPADD(MINUTE, 10, UTC_TIMESTAMP(3)))
       ON DUPLICATE KEY UPDATE salt = ?, code_hash = ?, session_hash = ?, grant_hash = NULL, attempts = 0,
         requested_at = UTC_TIMESTAMP(3), expires_at = TIMESTAMPADD(MINUTE, 10, UTC_TIMESTAMP(3))`,
      [userId, purpose, salt, hash, sessionHash, salt, hash, sessionHash]
    );
    return { code, retryAfter: COOLDOWN_SECONDS };
  }

  async function verifyCode(connection, userId, purpose, code, sessionHash = null) {
    const row = await read(connection, userId, purpose);
    if (!row?.active || row.grant_hash || row.attempts >= MAX_ATTEMPTS ||
      (sessionHash && !row.session_hash?.equals(sessionHash))) return null;
    if (!timingSafeEqual(row.code_hash, digest(secret, row.salt, code))) {
      await connection.execute('UPDATE account_email_codes SET attempts = attempts + 1 WHERE user_id = ? AND purpose = ?', [userId, purpose]);
      return null;
    }
    const grant = randomBytes(32).toString('base64url');
    await connection.execute(
      `UPDATE account_email_codes SET grant_hash = ?, expires_at = TIMESTAMPADD(MINUTE, 10, UTC_TIMESTAMP(3))
       WHERE user_id = ? AND purpose = ?`, [hashToken(grant), userId, purpose]
    );
    return grant;
  }

  async function useGrant(connection, userId, purpose, grant, sessionHash = null) {
    const row = await read(connection, userId, purpose);
    return Boolean(row?.active && row.grant_hash?.equals(hashToken(grant)) &&
      (!sessionHash || row.session_hash?.equals(sessionHash)));
  }

  return { requestCode, verifyCode, useGrant };
}
