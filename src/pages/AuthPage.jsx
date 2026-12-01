import { useState } from 'react';
import { BookOpen, BookMarked, Compass } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Input } from '../components/ui/Input';
import { RequestError } from '../components/ui/RequestError';
import { GrainyGradient } from '../components/textures/GrainyGradient';
import { HalftoneRamp } from '../components/textures/HalftoneRamp';
import { useAuth } from '../context/AuthContext';

export default function AuthPage({ register = false }) {
  const { user, authenticate } = useAuth();
  const { state } = useLocation();
  const returnTo = state?.returnTo;
  const destination = typeof returnTo === 'string' && /^\/(library(?:\/lists(?:\/[1-9]\d{0,9})?)?|notifications|story\/[a-z0-9-]+|profile\/[A-Za-z0-9_]{3,24}|admin\/(moderation|stories\/(new|[a-z0-9-]+\/edit)))$/.test(returnTo)
    ? returnTo
    : '/browse';
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  if (user) return <Navigate to={destination} replace />;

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
      <section className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-[var(--mv-border)] bg-[var(--mv-surface)] shadow-[var(--mv-shadow-md)] lg:grid-cols-[0.88fr_1.12fr]">
        <GrainyGradient as="aside" className="relative hidden flex-col justify-between overflow-hidden border-r border-[var(--mv-border)] p-8 lg:flex">
          <HalftoneRamp direction="right" className="opacity-60" />
          <div className="relative z-10">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--mv-accent)] text-[var(--mv-on-accent)] shadow-[var(--mv-shadow-sm)]">
              <BookMarked className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="mt-7 text-xs font-bold uppercase tracking-[0.16em] text-[var(--mv-accent-text)]">Your reading space</p>
            <h2 className="mt-2 max-w-sm font-[family-name:var(--font-heading)] text-3xl font-extrabold leading-tight tracking-tight text-[var(--mv-text-primary)] sm:text-4xl">
              Every story, right where you left it.
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[var(--mv-text-secondary)]">
              Keep your library and reading progress together, with chapters opened on their source websites.
            </p>
          </div>
          <div className="relative z-10 mt-8 grid grid-cols-2 gap-2 sm:max-w-sm">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)]/75 px-3 py-2.5 text-xs font-semibold text-[var(--mv-text-secondary)]">
              <Compass className="h-4 w-4 text-[var(--mv-accent-text)]" aria-hidden="true" /> Discover
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)]/75 px-3 py-2.5 text-xs font-semibold text-[var(--mv-text-secondary)]">
              <BookOpen className="h-4 w-4 text-[var(--mv-accent-text)]" aria-hidden="true" /> Keep your place
            </div>
          </div>
        </GrainyGradient>

        <div className="p-6 sm:p-9 lg:p-11">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--mv-accent-text)]">MangaVerse account</p>
          <h1 className="mt-2 text-3xl font-extrabold text-[var(--mv-text-primary)]">{register ? 'Create your account' : 'Welcome back'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--mv-text-secondary)]">
            {register ? 'Create a free account to save stories and track your progress.' : 'Sign in to return to your library and saved progress.'}
          </p>
          <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
            {error && <RequestError error={error} />}
            {register && (
              <Input label="Username" name="username" autoComplete="username" required
                minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+"
                helperText="3–24 letters, numbers, or underscores." />
            )}
            <Input label="Email" name="email" type="email" autoComplete="email" maxLength={254} required />
            <Input label="Password" name="password" type="password" required
              minLength={register ? 12 : undefined}
              autoComplete={register ? 'new-password' : 'current-password'}
              helperText={register ? 'Use at least 12 characters.' : undefined} />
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
