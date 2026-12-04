import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Input } from '../components/ui/Input';
import { PageHeading } from '../components/ui/PageHeading';
import { PasswordInput } from '../components/ui/PasswordInput';
import { RequestError } from '../components/ui/RequestError';
import { apiRequest, SESSION_EXPIRED_EVENT } from '../data/api';

export default function PasswordRecoveryPage({ reset = false }) {
  const { hash } = useLocation();
  const token = hash.slice(1);
  const hasToken = /^[A-Za-z0-9_-]{43}$/.test(token);
  const title = reset ? 'Reset your password' : 'Forgot your password?';
  const [message, setMessage] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  useEffect(() => { document.title = `${title} · MangaVerse`; }, [title]);

  async function submit(event) {
    event.preventDefault();
    const { email, password, confirmation } = Object.fromEntries(new FormData(event.currentTarget));
    if (reset && password !== confirmation) {
      setError(new Error('The passwords do not match.'));
      return;
    }
    setError(null);
    setPending(true);
    try {
      if (reset) {
        await apiRequest('/auth/reset-password', { method: 'POST', body: { token, password } });
        history.replaceState(history.state, '', '/reset-password');
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        setMessage('Password updated. Sign in with your new password.');
      } else {
        const result = await apiRequest('/auth/forgot-password', { method: 'POST', body: { email } });
        setMessage(result.message);
      }
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <Container className="py-8 sm:py-12">
      <section className="mx-auto max-w-lg border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-7">
        <PageHeading title={title} />
        {message ? <Alert variant="success">{message}</Alert> : reset && !hasToken ? (
          <Alert variant="error">Open the link from your reset email, or request a new one.</Alert>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            {error && <RequestError error={error} />}
            {reset ? (
              <>
                <PasswordInput label="New password" name="password" autoComplete="new-password" minLength={12}
                  required helperText="Use at least 12 characters." />
                <PasswordInput label="Confirm new password" name="confirmation" autoComplete="new-password" required />
              </>
            ) : (
              <Input label="Sign-in email" name="email" type="email" autoComplete="email" maxLength={254} required />
            )}
            <Button type="submit" loading={pending} className="w-full">{reset ? 'Save new password' : 'Send reset link'}</Button>
          </form>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button as={Link} to="/login" variant="outline">Back to sign in</Button>
          {reset && !message && <Button as={Link} to="/forgot-password" variant="outline">Request a new link</Button>}
        </div>
      </section>
    </Container>
  );
}
