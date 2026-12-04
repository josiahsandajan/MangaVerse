import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmailCodeInput, useCodeCooldown } from '../components/ui/EmailCodeInput';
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

function SettingsForm({ action, submitLabel, disabled = false, variant = 'outline', children }) {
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
      <Button type="submit" variant={variant} loading={pending} disabled={disabled}>{submitLabel}</Button>
      {result.error && <RequestError error={result.error} />}
      {result.message && <Alert variant="success">{result.message}</Alert>}
    </form>
  );
}

function CurrentPassword() {
  return <PasswordInput label="Current password" name="currentPassword" autoComplete="current-password" required />;
}

function VerifyEmail({ account, sentOnRegistration, onVerified }) {
  const [cooldown, startCooldown] = useCodeCooldown(sentOnRegistration ? 60 : 0);

  async function requestCode() {
    try {
      const result = await apiRequest('/auth/account/verification/code', { method: 'POST' });
      if (result.emailVerified) onVerified();
      startCooldown(result.retryAfter);
      return result.emailVerified ? 'Email verified.' : 'Code submitted to the email service. Check your inbox.';
    } catch (error) {
      startCooldown(error.retryAfter);
      throw error;
    }
  }

  if (account.emailVerified) return <Alert variant="success">Email verified.</Alert>;

  return (
    <div className="space-y-3 border-t border-[var(--mv-border)] pt-4">
      <Alert variant="info" title="Email not verified">
        {!account.emailAvailable ? 'Email codes are temporarily unavailable.' : sentOnRegistration
          ? 'A verification code was submitted to the email service during registration. Check your inbox.'
          : 'Use the six-digit code sent to your sign-in email, or request a new one.'}
      </Alert>
      {account.emailAvailable && <SettingsForm submitLabel={cooldown ? `Resend in ${cooldown}s` : 'Send verification code'}
        disabled={cooldown > 0} action={requestCode} />}
      <SettingsForm submitLabel="Verify email" action={async ({ code }) => {
        await apiRequest('/auth/account/verification/verify', { method: 'POST', body: { code } });
        onVerified();
      }}><EmailCodeInput /></SettingsForm>
    </div>
  );
}

function ChangePassword({ emailAvailable }) {
  const { changePassword } = useAuth();
  const [step, setStep] = useState('request');
  const [grant, setGrant] = useState('');
  const [cooldown, startCooldown] = useCodeCooldown();

  async function requestCode({ currentPassword }) {
    try {
      const result = await apiRequest('/auth/account/password/code', { method: 'POST', body: { currentPassword } });
      startCooldown(result.retryAfter);
      setStep('verify');
    } catch (error) {
      startCooldown(error.retryAfter);
      throw error;
    }
  }

  if (step === 'done') return <Alert variant="success">Password changed. Other sessions were signed out.</Alert>;
  if (step === 'request') return emailAvailable ? (
    <SettingsForm submitLabel={cooldown ? `Send in ${cooldown}s` : 'Send password-change code'} disabled={cooldown > 0}
      action={requestCode}><CurrentPassword /></SettingsForm>
  ) : <p className="text-sm text-[var(--mv-text-secondary)]">Password changes require an email code. Email delivery is temporarily unavailable.</p>;

  return (
    <div className="space-y-3">
      {step === 'verify' ? (
        <>
          <Alert variant="info">Code submitted to the email service. Check your inbox.</Alert>
          <SettingsForm submitLabel="Verify password-change code" action={async ({ code }) => {
            const result = await apiRequest('/auth/account/password/verify', { method: 'POST', body: { code } });
            setGrant(result.grant);
            setStep('password');
          }}><EmailCodeInput autoFocus /></SettingsForm>
        </>
      ) : (
        <SettingsForm submitLabel="Change password" action={async ({ password, confirmPassword }) => {
          if (password !== confirmPassword) throw new Error('The new passwords do not match.');
          await changePassword({ grant, password });
          setGrant('');
          setStep('done');
        }}>
          <PasswordInput label="New password" name="password" autoComplete="new-password" required minLength={12} autoFocus
            helperText="Use at least 12 characters." />
          <PasswordInput label="Confirm new password" name="confirmPassword" autoComplete="new-password" required />
        </SettingsForm>
      )}
      <Button variant="ghost" onClick={() => { setGrant(''); setStep('request'); }}>Request a different code</Button>
    </div>
  );
}

function DeleteAccount() {
  const { deleteAccount } = useAuth();
  const [confirming, setConfirming] = useState(false);
  return confirming ? (
    <div className="space-y-3">
      <Alert variant="warning">Your account, private library, progress, profiles, comments, and reviews will be permanently deleted.</Alert>
      <SettingsForm variant="danger" submitLabel="Permanently delete account" action={deleteAccount}>
        <CurrentPassword />
        <Input label="Type DELETE to confirm" name="confirmation" pattern="DELETE" autoComplete="off" required />
      </SettingsForm>
      <Button variant="ghost" onClick={() => setConfirming(false)}>Cancel deletion</Button>
    </div>
  ) : <Button variant="outline" onClick={() => setConfirming(true)}>Delete account</Button>;
}

function AccountSettings({ user }) {
  const { signOut, signOutAll } = useAuth();
  const { data, loading, error, retry } = useApiData('/auth/account');
  const { state } = useLocation();
  const [updates, setUpdates] = useState(null);
  const account = data && { ...data, ...updates };

  async function saveEmail({ email, currentPassword }) {
    const updated = await apiRequest('/auth/account/email', { method: 'PUT', body: { email, currentPassword } });
    setUpdates(updated);
    return 'Email saved. Verify it below.';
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
        {account && (
          <div className="space-y-4">
            <SettingsForm action={saveEmail} submitLabel="Save email">
              <Input label="Email address" name="email" type="email" autoComplete="email" required maxLength={254}
                defaultValue={account.email} />
              <CurrentPassword />
            </SettingsForm>
            <VerifyEmail key={account.email} account={account} sentOnRegistration={Boolean(state?.verificationSent && !updates)}
              onVerified={() => setUpdates({ ...updates, emailVerified: true })} />
          </div>
        )}
      </SettingsSection>
      <SettingsSection id="settings-password" title="Change password" description="Confirm your current password and an email code. Other sessions will be signed out.">
        {account && <ChangePassword key={account.email} emailAvailable={account.emailAvailable} />}
      </SettingsSection>
      <SettingsSection id="settings-sessions" title="Sessions" description="Sign out of other browsers and devices while staying signed in here.">
        <SettingsForm action={signOutOthers} submitLabel="Sign out other sessions"><CurrentPassword /></SettingsForm>
        <div className="mt-4 border-t border-[var(--mv-border)] pt-4">
          <SettingsForm action={signOutAll} submitLabel="Sign out all devices"><CurrentPassword /></SettingsForm>
        </div>
      </SettingsSection>
      {user.role === 'reader' && <SettingsSection id="settings-deletion" title="Delete account" description="Permanently remove your MangaVerse account.">
        <DeleteAccount />
      </SettingsSection>}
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
