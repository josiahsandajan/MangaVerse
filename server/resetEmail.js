export const RESET_EMAIL_TIMEOUT_MS = 2500;

const SUBJECTS = {
  recovery: 'Reset your MangaVerse password',
  'password-change': 'Confirm your MangaVerse password change',
  'email-verification': 'Verify your MangaVerse email address',
};

export function createResetEmailSender() {
  const RESEND_API_KEY = process.env.RESEND_API_KEY?.trim();
  const PASSWORD_RESET_FROM = process.env.PASSWORD_RESET_FROM?.trim();
  if (!RESEND_API_KEY || !PASSWORD_RESET_FROM) return null;

  return async function sendEmailCode(email, code, purpose) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(RESET_EMAIL_TIMEOUT_MS),
      body: JSON.stringify({
        from: PASSWORD_RESET_FROM,
        to: [email],
        subject: SUBJECTS[purpose],
        text: `Your MangaVerse verification code is ${code}. It expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.`,
      }),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error('Reset email was rejected by the provider.');
  };
}
