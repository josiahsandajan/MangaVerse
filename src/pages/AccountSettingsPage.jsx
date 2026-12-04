import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Input } from '../components/ui/Input';
import { PageHeading } from '../components/ui/PageHeading';
import { PasswordInput } from '../components/ui/PasswordInput';
import { RequestError } from '../components/ui/RequestError';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { useApiData } from '../hooks/useApiData';

function SettingsSection({ id, title, description, children }) {
  return (
    <section aria-labelledby={id} className="min-w-0 border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-6">
      <h2 id={id} className="text-lg font-bold">{title}</h2>
      {description && <p className="mt-2 text-sm text-[var(--mv-text-secondary)]">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function SettingsForm({ action, submitLabel, children }) {
  const [result, setResult] = useState({});
  const [pending, setPending] = useState(false);
  const [version, setVersion] = useState(0);

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setResult({});
    setPending(true);
    try {
      const message = await action(fields);
      setVersion((previous) => previous + 1);
      setResult({ message });
    } catch (error) {
      setResult({ error });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <fieldset key={version} disabled={pending} className="min-w-0 space-y-3">{children}</fieldset>
      <Button type="submit" variant="outline" loading={pending}>{submitLabel}</Button>
      {result.error && <RequestError error={result.error} />}
      {result.message && <Alert variant="success">{result.message}</Alert>}
    </form>
  );
}

function CurrentPassword() {
  return <PasswordInput label="Current password" name="currentPassword" autoComplete="current-password" required />;
}

function AccountSettings({ user }) {
  const { changePassword, signOut } = useAuth();
  const { data, loading, error, retry } = useApiData('/auth/account');
  const [updatedEmail, setUpdatedEmail] = useState(null);

  async function saveEmail({ email, currentPassword }) {
    const updated = await apiRequest('/auth/account/email', { method: 'PUT', body: { email, currentPassword } });
    setUpdatedEmail(updated.email);
    return 'Email saved.';
  }

  async function savePassword({ currentPassword, password, confirmPassword }) {
    if (password !== confirmPassword) throw new Error('The new passwords do not match.');
    await changePassword({ currentPassword, password });
    return 'Password changed. Your other sessions were signed out.';
  }

  async function signOutOthers({ currentPassword }) {
    const { signedOut } = await apiRequest('/auth/account/sign-out-others', { method: 'POST', body: { currentPassword } });
    return signedOut ? 'Your other sessions were signed out.' : 'There were no other sessions to sign out.';
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <SettingsSection id="settings-profile" title="Public profile" description="Your username and bio appear on your public profile.">
        <p className="mb-3 wrap-anywhere font-semibold">@{user.username}</p>
        <Button as={Link} to={`/profile/${encodeURIComponent(user.username)}`} variant="outline">View profile or edit bio</Button>
      </SettingsSection>
      <SettingsSection id="settings-appearance" title="Appearance" description="Your theme preference is saved in this browser.">
        <ThemeToggle label="Theme" className="max-w-56" />
      </SettingsSection>
      <SettingsSection id="settings-email" title="Sign-in email" description="Your email is private. Changing it signs out your other sessions.">
        {loading && <p role="status">Loading your email...</p>}
        {error && <RequestError error={error} retry={retry} />}
        {data && (
          <SettingsForm action={saveEmail} submitLabel="Save email">
            <Input label="Email address" name="email" type="email" autoComplete="email" required maxLength={254}
              defaultValue={updatedEmail ?? data.email} />
            <CurrentPassword />
          </SettingsForm>
        )}
      </SettingsSection>
      <SettingsSection id="settings-password" title="Change password" description="Changing your password signs out your other sessions.">
        <SettingsForm action={savePassword} submitLabel="Change password">
          <CurrentPassword />
          <PasswordInput label="New password" name="password" autoComplete="new-password" required minLength={12}
            helperText="Use at least 12 characters." />
          <PasswordInput label="Confirm new password" name="confirmPassword" autoComplete="new-password" required />
        </SettingsForm>
      </SettingsSection>
      <SettingsSection id="settings-sessions" title="Sessions" description="Sign out of other browsers and devices while staying signed in here.">
        <SettingsForm action={signOutOthers} submitLabel="Sign out other sessions"><CurrentPassword /></SettingsForm>
      </SettingsSection>
      <SettingsSection id="settings-sign-out" title="This browser" description="Sign out here when you finish using MangaVerse.">
        <SettingsForm action={signOut} submitLabel="Sign out" />
      </SettingsSection>
    </div>
  );
}

export default function AccountSettingsPage() {
  const { user, loading, error, retry } = useAuth();
  useEffect(() => { document.title = 'Account settings · MangaVerse'; }, []);

  if (!user && !loading && !error) return <Navigate to="/login" state={{ returnTo: '/settings' }} replace />;

  return (
    <Container className="py-8 sm:py-12">
      <PageHeading title="Account settings" />
      {loading && <p role="status">Loading account settings...</p>}
      {error && <RequestError error={error} retry={retry} />}
      {user && <AccountSettings key={user.id} user={user} />}
    </Container>
  );
}
