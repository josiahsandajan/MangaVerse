import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminPage } from '../components/layout/AdminPage';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { apiRequest } from '../data/api';
import { REPORT_REASONS } from '../data/reportReasons';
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

function ReportQueue() {
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const queue = useApiData(`${API_PATH}/reports?page=${page}`);

  async function resolve(entry, remove) {
    if (remove && !window.confirm(`Remove the reported ${entry.kind}?`)) return;
    setPending(entry.id);
    setError(null);
    setNotice('');
    try {
      if (remove) {
        const target = entry.kind === 'comment'
          ? `comments/${entry.targetId}` : `reviews/${encodeURIComponent(entry.storyId)}/${entry.targetId}`;
        try {
          await apiRequest(`${API_PATH}/${target}`, { method: 'DELETE' });
        } catch (requestError) {
          if (requestError.status !== 404) throw requestError;
        }
      }
      await apiRequest(`${API_PATH}/reports/${entry.id}`, { method: 'PUT' });
      setNotice(remove ? 'Content removed and report closed.' : 'Report closed.');
      if (page > 1 && queue.data.entries.length === 1 && !queue.data.hasNextPage) setPage(page - 1);
      else queue.retry();
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-label="Open reader reports" className="space-y-3">
      <p role="status" className={notice ? 'text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
      {error && <RequestError error={error} />}
      {queue.loading && <p role="status" className="text-sm">Loading reports.</p>}
      {queue.error && <RequestError error={queue.error} retry={queue.retry} />}
      {queue.data?.entries.length === 0 && <EmptyState title="No open reports on this page" />}
      {queue.data?.entries.length > 0 && (
        <ul className="divide-y divide-[var(--mv-border)] border border-[var(--mv-border)] bg-[var(--mv-surface)]">
          {queue.data.entries.map((entry) => {
            const storyPath = `/story/${encodeURIComponent(entry.storyId)}`;
            const reason = REPORT_REASONS[entry.kind].find(({ value }) => value === entry.reason)?.label ?? entry.reason;
            return (
              <li key={entry.id} className="space-y-3 p-4">
                <div>
                  <h2 className="font-semibold"><Link to={storyPath} className="text-[var(--mv-accent-text)] hover:underline">{entry.title}</Link></h2>
                  <p className="text-sm text-[var(--mv-text-secondary)]">
                    {reason} · {entry.kind} · <time dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
                  </p>
                </div>
                {entry.body ? (
                  <details className="text-sm">
                    <summary className="cursor-pointer">Show reported {entry.kind}</summary>
                    <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{entry.body}</p>
                  </details>
                ) : entry.url ? (
                  <p className="wrap-anywhere text-sm">{entry.provider} · {entry.url}</p>
                ) : <p className="text-sm text-[var(--mv-text-secondary)]">This item is no longer available.</p>}
                <div className="flex flex-wrap gap-2">
                  {entry.url && <Button as={Link} to={`/admin/stories/${encodeURIComponent(entry.storyId)}/edit`} size="sm" variant="outline">Edit reading sources</Button>}
                  {entry.body && (
                    <Button size="sm" variant="outline" disabled={pending !== null} onClick={() => resolve(entry, true)}>
                      Remove {entry.kind}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" disabled={pending !== null} loading={pending === entry.id} onClick={() => resolve(entry, false)}>
                    Close report
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(page > 1 || queue.data?.hasNextPage) && (
        <nav aria-label="Report pages" className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={page === 1 || pending !== null} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm">Page {page}</span>
          <Button size="sm" variant="outline" disabled={!queue.data?.hasNextPage || pending !== null} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </section>
  );
}

export default function ModerationPage() {
  const [showReports, setShowReports] = useState(false);
  return (
    <AdminPage title="Moderation">
      <div aria-label="Moderation view" role="group" className="mb-4 flex flex-wrap gap-2">
        <Button variant={showReports ? 'outline' : 'primary'} aria-pressed={!showReports} onClick={() => setShowReports(false)}>All posts</Button>
        <Button variant={showReports ? 'primary' : 'outline'} aria-pressed={showReports} onClick={() => setShowReports(true)}>Reader reports</Button>
      </div>
      {showReports ? <ReportQueue /> : <ModerationList />}
    </AdminPage>
  );
}
