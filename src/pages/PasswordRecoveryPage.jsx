import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmailCodeInput, useCodeCooldown } from '../components/ui/EmailCodeInput';
import { Input } from '../components/ui/Input';
import { PageHeading } from '../components/ui/PageHeading';
import { PasswordInput } from '../components/ui/PasswordInput';
import { RequestError } from '../components/ui/RequestError';
import { apiRequest, SESSION_EXPIRED_EVENT } from '../data/api';

export default function PasswordRecoveryPage({ reset = false }) {
  const { hash } = useLocation();
  const token = hash.slice(1);
  const hasToken = /^[A-Za-z0-9_-]{43}$/.test(token);
  const [step, setStep] = useState(reset ? 'legacy' : 'email');
  const [email, setEmail] = useState('');
  const [grant, setGrant] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const [cooldown, startCooldown] = useCodeCooldown();
  const newPassword = step === 'password' || step === 'legacy';
  const title = newPassword || step === 'done' ? 'Reset your password' : 'Forgot your password?';

  useEffect(() => { document.title = `${title} · MangaVerse`; }, [title]);

  async function requestCode(address) {
    const result = await apiRequest('/auth/forgot-password', { method: 'POST', body: { email: address } });
    setEmail(address);
    setStep('code');
    setFeedback(result.message);
    startCooldown(result.retryAfter);
  }

  async function run(action) {
    setError(null);
    setPending(true);
    try {
      await action();
    } catch (requestError) {
      startCooldown(requestError.retryAfter);
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (newPassword && fields.password !== fields.confirmation) {
      setError(new Error('The passwords do not match.'));
      return;
    }
    void run(async () => {
      if (step === 'email') {
        await requestCode(fields.email.trim());
      } else if (step === 'code') {
        const result = await apiRequest('/auth/recovery/verify', { method: 'POST', body: { email, code: fields.code } });
        setGrant(result.grant);
        setFeedback('Code verified. Choose your new password.');
        setStep('password');
      } else {
        await apiRequest(reset ? '/auth/reset-password' : '/auth/recovery/password', {
          method: 'POST', body: reset ? { token, password: fields.password } : { email, grant, password: fields.password },
        });
        if (reset) history.replaceState(history.state, '', '/reset-password');
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        setGrant('');
        setStep('done');
      }
    });
  }

  return (
    <Container className="py-8 sm:py-12">
      <section className="mx-auto max-w-lg border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-7">
        <PageHeading title={title} />
        {step === 'done' ? <Alert variant="success">Password updated. Sign in with your new password.</Alert> : reset && !hasToken ? (
          <Alert variant="error">This reset link is unavailable. Request a new code.</Alert>
        ) : (
          <form key={step} onSubmit={submit} className="space-y-4">
            {error && <RequestError error={error} />}
            {feedback && <Alert variant="info">{feedback}</Alert>}
            {newPassword ? (
              <>
                <PasswordInput label="New password" name="password" autoComplete="new-password" minLength={12} autoFocus
                  required helperText="Use at least 12 characters." />
                <PasswordInput label="Confirm new password" name="confirmation" autoComplete="new-password" required />
              </>
            ) : step === 'code' ? <EmailCodeInput autoFocus /> : (
              <Input label="Sign-in email" name="email" type="email" autoComplete="email" defaultValue={email} maxLength={254} required />
            )}
            <Button type="submit" loading={pending} className="w-full">
              {newPassword ? 'Save new password' : step === 'code' ? 'Verify code' : 'Send reset code'}
            </Button>
            {step === 'code' && <Button variant="outline" disabled={pending || cooldown > 0} onClick={() => run(() => requestCode(email))}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </Button>}
            {!reset && step !== 'email' && <Button variant="ghost" disabled={pending} onClick={() => {
              setGrant(''); setFeedback(''); setError(null); setStep('email');
            }}>{step === 'code' ? 'Use a different email' : 'Start over'}</Button>}
          </form>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button as={Link} to="/login" variant="outline">Back to sign in</Button>
          {reset && step !== 'done' && <Button as={Link} to="/forgot-password" variant="outline">Request a new code</Button>}
        </div>
      </section>
    </Container>
  );
}
