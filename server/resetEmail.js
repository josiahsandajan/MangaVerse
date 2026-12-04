export const RESET_EMAIL_TIMEOUT_MS = 2500;

export function createResetEmailSender() {
  const { RESEND_API_KEY, PASSWORD_RESET_FROM, PASSWORD_RESET_ORIGIN } = process.env;
  if (!RESEND_API_KEY || !PASSWORD_RESET_FROM || !PASSWORD_RESET_ORIGIN) return null;

  let site;
  try {
    site = new URL(PASSWORD_RESET_ORIGIN);
  } catch {
    return null;
  }
  const local = process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(site.hostname);
  if (site.href !== `${site.origin}/` || site.username || site.password ||
    (site.protocol !== 'https:' && !(local && site.protocol === 'http:'))) return null;

  return async function sendResetEmail(email, token) {
    // Keep the secret in the fragment so HTTP access logs never see it.
    const link = new URL(`/reset-password#${token}`, site);
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(RESET_EMAIL_TIMEOUT_MS),
      body: JSON.stringify({
        from: PASSWORD_RESET_FROM,
        to: [email],
        subject: 'Reset your MangaVerse password',
        text: `Use this link within 30 minutes to reset your MangaVerse password:\n${link}\n\nIf you did not request a reset, you can ignore this email.`,
      }),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error('Reset email was rejected by the provider.');
  };
}
