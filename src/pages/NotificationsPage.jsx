import { useState } from 'react';
import { Bell, CheckCheck, UserPlus } from '../components/ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeading } from '../components/ui/PageHeading';
import { RequestError } from '../components/ui/RequestError';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { useApiData } from '../hooks/useApiData';
import { refreshUnreadNotifications } from '../hooks/useUnreadNotifications';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function NotificationInbox() {
  const [cursors, setCursors] = useState([]);
  const page = cursors.length + 1;
  const cursor = cursors.at(-1);
  const path = cursor ? `/notifications?before=${cursor}` : '/notifications';
  const { data, loading, error, retry } = useApiData(path, { keepDataWhileLoading: true });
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

  if (data?.notifications.length === 0 && page === 1) {
    return <EmptyState icon={Bell} title="No notifications yet" description="New followers will appear here." />;
  }

  return (
    <section aria-label="Notification inbox" className="space-y-4" aria-busy={loading}>
      {loading && <p role="status" className="text-sm">Loading notifications.</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-[var(--mv-text-secondary)]">{data.unreadCount} unread</p>
        <Button size="sm" variant="outline" leftIcon={CheckCheck} loading={marking === 'all'}
          disabled={loading || marking !== null || !data.unreadCount} onClick={() => markRead()}>Mark all as read</Button>
      </div>}
      {markError && <RequestError error={markError} />}
      {data?.notifications.length > 0 && <ul className="divide-y divide-[var(--mv-border)] rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
        {data.notifications.map(({ id, username, isRead, createdAt }) => (
          <li key={id} className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--mv-accent-soft)] text-[var(--mv-accent-text)]">
              <UserPlus className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 wrap-anywhere text-sm">
                  <Link className="font-semibold text-[var(--mv-accent-text)] hover:underline"
                    to={`/profile/${encodeURIComponent(username)}`}>{username}</Link> followed you.
                </p>
                {!isRead && <Badge variant="accent" className="shrink-0">Unread</Badge>}
              </div>
              <time dateTime={createdAt} className="block text-xs text-[var(--mv-text-secondary)]">
                {dateFormat.format(new Date(createdAt))}
              </time>
              {!isRead && (
                <Button size="sm" variant="outline" loading={marking === id} disabled={loading || marking !== null}
                  aria-label={`Mark notification from ${username} as read`} onClick={() => markRead(id)}>Mark as read</Button>
              )}
            </div>
          </li>
        ))}
      </ul>}
      {(cursors.length > 0 || data?.nextCursor) && (
        <nav aria-label="Notification pages" className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" disabled={page === 1 || loading || marking !== null}
            onClick={() => setCursors((previous) => previous.slice(0, -1))}>Newer</Button>
          <span role="status" className="text-sm text-[var(--mv-text-secondary)]">Page {page}</span>
          <Button size="sm" variant="outline" disabled={!data?.nextCursor || loading || marking !== null}
            onClick={() => setCursors((previous) => [...previous, data.nextCursor])}>Older</Button>
        </nav>
      )}
    </section>
  );
}

export default function NotificationsPage() {
  const { user, loading, error, retry } = useAuth();

  return (
    <Container className="py-8 sm:py-12">
      <PageHeading title="Notifications" />
      <div className="max-w-4xl">
        {error ? <RequestError error={error} retry={retry} /> : loading ? (
          <p role="status" className="text-sm">Loading your account.</p>
        ) : user ? <NotificationInbox key={user.id} /> : (
          <EmptyState icon={Bell} title="Sign in to view notifications"
            action={<Button as={Link} to="/login" state={{ returnTo: '/notifications' }}>Sign in</Button>} />
        )}
      </div>
    </Container>
  );
}
