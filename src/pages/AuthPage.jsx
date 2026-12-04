import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Container } from '../components/ui/Container';
import { Input } from '../components/ui/Input';
import { PasswordInput } from '../components/ui/PasswordInput';
import { RequestError } from '../components/ui/RequestError';
import { useAuth } from '../context/AuthContext';

export default function AuthPage({ register = false }) {
  const { user, authenticate, accountDeleted } = useAuth();
  const { state } = useLocation();
  const returnTo = state?.returnTo;
  const returnSearch = returnTo === '/library' && typeof state?.returnSearch === 'string' && state.returnSearch.startsWith('?')
    ? state.returnSearch
    : '';
  const destination = typeof returnTo === 'string' && /^\/(library(?:\/lists(?:\/[1-9]\d{0,9})?)?|settings|notifications|story\/[a-z0-9-]+|profile\/[A-Za-z0-9_]{3,24}|admin\/(moderation|stories\/(new|[a-z0-9-]+\/edit)))$/.test(returnTo)
    ? { pathname: returnTo, search: returnSearch }
    : register ? '/settings' : '/browse';
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  if (user) return <Navigate to={destination} replace state={register ? { verificationSent: user.verificationSent } : undefined} />;

  async function handleSubmit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError(null);
    setPending(true);
    try {
      await authenticate(register ? 'register' : 'login', fields);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <Container className="py-8 sm:py-14">
      <section className="mx-auto grid max-w-4xl overflow-hidden border border-[var(--mv-border)] bg-[var(--mv-surface)] lg:grid-cols-[0.72fr_1.28fr]">
        <aside className="mv-auth-panel hidden place-items-center p-8 lg:grid" aria-hidden="true">
          <pre className="mv-auth-symbol">{[
            '      _____   _____',
            '     /    /| /    /|',
            '    /____/ |/____/ |',
            '    |    | /|    | /',
            '    |____|/ |____|/',
            '',
            '    [ MangaVerse ]',
          ].join('\n')}</pre>
        </aside>

        <div className="min-w-0 p-5 sm:p-9 lg:p-11">
          <h1 className="text-2xl font-extrabold text-[var(--mv-text-primary)] sm:text-3xl">{register ? 'Create account' : 'Sign in'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--mv-text-secondary)]">
            {register ? 'Create a free account to save stories and track your progress.' : 'Sign in to return to your library and saved progress.'}
          </p>
          <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
            {!register && accountDeleted && <Alert variant="success">Your account was deleted.</Alert>}
            {error && <RequestError error={error} />}
            {register && (
              <Input label="Username" name="username" autoComplete="username" required
                minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+"
                helperText="3–24 letters, numbers, or underscores." />
            )}
            <Input label="Email" name="email" type="email" autoComplete={register ? 'email' : 'username'} maxLength={254} required />
            <PasswordInput name="password" required
              minLength={register ? 12 : undefined}
              autoComplete={register ? 'new-password' : 'current-password'}
              helperText={register ? 'Use at least 12 characters.' : undefined} />
            {!register && (
              <Link to="/forgot-password" className="inline-block text-sm font-semibold text-[var(--mv-accent-text)] underline underline-offset-4">
                Forgot password?
              </Link>
            )}
            <Button type="submit" size="lg" loading={pending} className="w-full">
              {register ? 'Create account' : 'Sign in'}
            </Button>
          </form>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--mv-border)] pt-4">
            <p className="text-sm text-[var(--mv-text-secondary)]">
              {register ? 'Already have an account?' : 'New to MangaVerse?'}
            </p>
            <Link to={register ? '/login' : '/register'} state={state}
              className="rounded-lg px-2 py-1 text-sm font-semibold text-[var(--mv-accent-text)] underline underline-offset-4">
              {register ? 'Sign in' : 'Create an account'}
            </Link>
          </div>
        </div>
      </section>
    </Container>
  );
}
