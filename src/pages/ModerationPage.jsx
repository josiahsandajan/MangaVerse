import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmptyState } from '../components/ui/EmptyState';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { useApiData } from '../hooks/useApiData';

const API_PATH = '/admin/moderation';
const CONTENT_TYPES = [
  { value: 'comments', label: 'Comments' },
  { value: 'reviews', label: 'Reviews' },
];
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function ModerationList() {
  const [type, setType] = useState('comments');
  const [page, setPage] = useState(1);
  const [removing, setRemoving] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [notice, setNotice] = useState('');
  const statusRef = useRef(null);
  const { data, error, loading, retry } = useApiData(`${API_PATH}?type=${type}&page=${page}`);
  const isComment = type === 'comments';
  const singular = isComment ? 'comment' : 'review';

  function changePage(nextPage) {
    setActionError(null);
    setNotice('');
    setPage(nextPage);
  }

  async function removeEntry(entry, key) {
    if (!window.confirm(`Remove this ${singular} by ${entry.username} from ${entry.title}?`)) return;
    setRemoving(key);
    setActionError(null);
    setNotice('');
    try {
      await apiRequest(`${API_PATH}/${type}/${key}`, { method: 'DELETE' });
      setNotice(isComment ? 'Comment removed.' : 'Review removed.');
    } catch (requestError) {
      if (requestError.status !== 404) {
        setActionError(requestError);
        return;
      }
      setNotice('This entry is already gone.');
    } finally {
      setRemoving(null);
    }
    if (page > 1 && data.entries.length === 1 && !data.hasNextPage) setPage(page - 1);
    retry();
    statusRef.current?.focus({ preventScroll: true });
  }

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Select label="Content type" value={type} options={CONTENT_TYPES}
          disabled={removing !== null} onChange={(event) => {
            setType(event.target.value);
            changePage(1);
          }} />
      </div>
      <p ref={statusRef} role="status" tabIndex={-1}
        className={notice ? 'text-sm text-[var(--mv-text-secondary)]' : 'sr-only'}>{notice}</p>
      {actionError && <RequestError error={actionError} />}
      {loading && <p role="status" className="text-sm">Loading {type}.</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && (
        data.entries.length === 0 ? <EmptyState title={`No ${type} on this page`} /> : (
          <ul className="divide-y divide-[var(--mv-border)] rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
            {data.entries.map((entry) => {
              const storyId = encodeURIComponent(entry.storyId);
              const key = isComment ? String(entry.id) : `${storyId}/${entry.userId}`;
              const detail = isComment
                ? (entry.chapter ? `Chapter ${entry.chapter}` : 'General discussion')
                : `${entry.rating} out of 5 stars`;
              return (
                <li key={key} className="space-y-2 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="wrap-anywhere text-base font-semibold">
                        <Link to={`/story/${storyId}`} className="text-[var(--mv-accent-text)] hover:underline">{entry.title}</Link>
                      </h2>
                      <p className="text-sm text-[var(--mv-text-secondary)]">
                        {entry.username} · {detail} · <time dateTime={entry.activityAt}>{dateFormat.format(new Date(entry.activityAt))}</time>
                      </p>
                    </div>
                    <Button size="sm" variant="outline" disabled={removing !== null} loading={removing === key}
                      aria-label={`Remove ${singular} by ${entry.username} from ${entry.title}`}
                      onClick={() => removeEntry(entry, key)}>Remove {singular}</Button>
                  </div>
                  {entry.containsSpoilers ? (
                    <details className="rounded-lg bg-[var(--mv-surface-subtle)] p-3 text-sm">
                      <summary className="cursor-pointer font-semibold">Show {singular} with spoilers</summary>
                      <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{entry.body}</p>
                    </details>
                  ) : <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{entry.body}</p>}
                </li>
              );
            })}
          </ul>
        )
      )}
      {(page > 1 || data?.hasNextPage) && (
        <nav aria-label="Moderation pages" className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={page === 1 || removing !== null}
            onClick={() => changePage(page - 1)}>Previous</Button>
          <span className="px-1 text-sm text-[var(--mv-text-secondary)]">Page {page}</span>
          <Button size="sm" variant="outline" disabled={!data?.hasNextPage || removing !== null}
            onClick={() => changePage(page + 1)}>Next</Button>
        </nav>
      )}
    </div>
  );
}

export default function ModerationPage() {
  const { user, loading, error, retry } = useAuth();
  return (
    <Container className="py-8 sm:max-w-4xl sm:py-12">
      <h1 className="mb-6 text-3xl font-extrabold sm:text-4xl">Moderation</h1>
      {error ? <RequestError error={error} retry={retry} /> : loading ? (
        <p role="status" className="text-sm">Checking administrator access.</p>
      ) : !user ? (
        <EmptyState title="Sign in to continue"
          action={<Button as={Link} to="/login" state={{ returnTo: '/admin/moderation' }}>Sign in</Button>} />
      ) : user.role === 'admin' ? <ModerationList key={user.id} /> : (
        <EmptyState title="Administrator access is required"
          action={<Button as={Link} to="/">Back to Discover</Button>} />
      )}
    </Container>
  );
}
