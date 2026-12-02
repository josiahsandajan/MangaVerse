import { useState } from 'react';
import { Bell, CheckCheck, UserPlus } from '../components/ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmptyState } from '../components/ui/EmptyState';
import { RequestError } from '../components/ui/RequestError';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { useApiData } from '../hooks/useApiData';
import { refreshUnreadNotifications } from '../hooks/useUnreadNotifications';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function NotificationInbox() {
  const { data, loading, error, retry } = useApiData('/notifications');
  const [marking, setMarking] = useState(null);
  const [markError, setMarkError] = useState(null);

  async function markRead(id = null) {
    if (marking !== null) return;
    setMarking(id ?? 'all');
    setMarkError(null);
    try {
      await apiRequest(id === null ? '/notifications/read' : `/notifications/${id}/read`, { method: 'PUT' });
      refreshUnreadNotifications();
      retry();
    } catch (requestError) {
      setMarkError(requestError);
    } finally {
      setMarking(null);
    }
  }

  if (loading) return <p role="status" className="text-sm">Loading notifications.</p>;
  if (error) return <RequestError error={error} retry={retry} />;
  if (data.notifications.length === 0) {
    return <EmptyState icon={Bell} title="No notifications yet" description="New followers will appear here." />;
  }

  return (
    <section aria-label="Recent notifications" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-[var(--mv-text-secondary)]">{data.unreadCount} unread</p>
        <Button size="sm" variant="outline" leftIcon={CheckCheck} loading={marking === 'all'}
          disabled={marking !== null || !data.unreadCount} onClick={() => markRead()}>Mark all as read</Button>
      </div>
      {markError && <RequestError error={markError} />}
      <ul className="divide-y divide-[var(--mv-border)] rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
        {data.notifications.map(({ id, username, isRead, createdAt }) => (
          <li key={id} className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--mv-accent-soft)] text-[var(--mv-accent-text)]">
              <UserPlus className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="wrap-anywhere text-sm">
                <Link className="font-semibold text-[var(--mv-accent-text)] hover:underline"
                  to={`/profile/${encodeURIComponent(username)}`}>{username}</Link> followed you.
              </p>
              <time dateTime={createdAt} className="block text-xs text-[var(--mv-text-secondary)]">
                {dateFormat.format(new Date(createdAt))}
              </time>
              {!isRead && (
                <Button size="sm" variant="ghost" className="-ml-3" loading={marking === id} disabled={marking !== null}
                  aria-label={`Mark notification from ${username} as read`} onClick={() => markRead(id)}>Mark as read</Button>
              )}
            </div>
            {!isRead && <span className="shrink-0 rounded-full bg-[var(--mv-accent-soft)] px-2 py-1 text-xs font-semibold text-[var(--mv-accent-text)]">Unread</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function NotificationsPage() {
  const { user, loading, error, retry } = useAuth();

  return (
    <Container className="space-y-5 py-8 sm:max-w-3xl sm:py-12">
      <h1 className="text-3xl font-extrabold sm:text-4xl">Notifications</h1>
      {error ? <RequestError error={error} retry={retry} /> : loading ? (
        <p role="status" className="text-sm">Loading your account.</p>
      ) : user ? <NotificationInbox key={user.id} /> : (
        <EmptyState icon={Bell} title="Sign in to view notifications"
          action={<Button as={Link} to="/login" state={{ returnTo: '/notifications' }}>Sign in</Button>} />
      )}
    </Container>
  );
}
