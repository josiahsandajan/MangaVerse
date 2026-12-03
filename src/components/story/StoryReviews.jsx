import { useRef, useState } from 'react';
import { MessageSquare, Star } from '../ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../data/api';
import { useApiData } from '../../hooks/useApiData';
import { AdminBadge } from '../ui/AdminBadge';
import { Button } from '../ui/Button';
import { RequestError } from '../ui/RequestError';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { ReportControl } from './ReportControl';

const RATINGS = [
  { value: '', label: 'Choose a rating' },
  ...[5, 4, 3, 2, 1].map((value) => ({ value, label: `${value} out of 5` })),
];

function ReviewEditor({ path, review, onSaved, onCancel }) {
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);

  async function save(method, body) {
    setError(null);
    setPending(method);
    try {
      await apiRequest(path, { method, body });
      onSaved(method === 'DELETE' ? 'Review removed.' : 'Review published.');
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(null);
    }
  }

  return (
    <form className="space-y-4 rounded-xl border border-[var(--mv-border)] p-4" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      save('PUT', {
        rating: Number(form.get('rating')),
        body: form.get('review'),
        containsSpoilers: form.has('spoilers'),
      });
    }}>
      <h3 className="font-bold">{review ? 'Edit your review' : 'Write a review'}</h3>
      <Select label="Rating" name="rating" options={RATINGS} required
        defaultValue={review?.rating ?? ''} disabled={Boolean(pending)} />
      <Textarea label="Review" name="review" required maxLength={2000}
        defaultValue={review?.body ?? ''} disabled={Boolean(pending)}
        helperText="Your review will be public. Maximum 2,000 characters." />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="spoilers" defaultChecked={review?.containsSpoilers}
          disabled={Boolean(pending)} className="size-4 accent-[var(--mv-accent)]" />
        This review contains spoilers
      </label>
      {error && <RequestError error={error} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending === 'PUT'} disabled={Boolean(pending)}>
          {review ? 'Save changes' : 'Publish review'}
        </Button>
        <Button variant="outline" disabled={Boolean(pending)} onClick={onCancel}>Cancel</Button>
        {review && (
          <Button variant="ghost" loading={pending === 'DELETE'} disabled={Boolean(pending)}
            onClick={() => {
              if (window.confirm('Remove your public review and rating?')) save('DELETE');
            }}>
            Remove review
          </Button>
        )}
      </div>
    </form>
  );
}

export function StoryReviews({ storyId }) {
  const auth = useAuth();
  const path = `/stories/${encodeURIComponent(storyId)}/reviews`;
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');
  const headingRef = useRef(null);
  const { data, loading, error, retry } = useApiData(auth.loading ? null : `${path}?page=${page}`);
  const count = data?.count ?? 0;

  function closeEditor(message) {
    setEditing(false);
    headingRef.current?.focus();
    if (message) {
      setNotice(message);
      setPage(1);
      retry();
    }
  }

  return (
    <section aria-labelledby="story-reviews" className="space-y-4 rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-5">
      <div>
        <h2 id="story-reviews" ref={headingRef} tabIndex={-1} className="flex scroll-mt-20 items-center gap-2 text-lg font-bold">
          <MessageSquare className="size-5 text-[var(--mv-accent-text)]" aria-hidden="true" />
          Reader reviews
        </h2>
        {count > 0 && <p className="mt-1 text-sm text-[var(--mv-text-secondary)]">
          {data.average.toFixed(1)} out of 5 from {count} {count === 1 ? 'review' : 'reviews'}
        </p>}
      </div>
      {notice && <p role="status" className="text-sm text-[var(--mv-success-text)]">{notice}</p>}
      {(auth.loading || loading) && <p role="status" className="text-sm">Loading reviews.</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && (
        <>
          {auth.error ? <RequestError error={auth.error} retry={auth.retry} /> : !auth.user ? (
            <Button as={Link} to="/login" state={{ returnTo: `/story/${storyId}` }} variant="outline">
              Sign in to write a review
            </Button>
          ) : editing ? (
            <ReviewEditor path={path} review={data.ownReview}
              onCancel={() => closeEditor()} onSaved={closeEditor} />
          ) : (
            <Button variant="outline" onClick={() => { setNotice(''); setEditing(true); }}>
              {data.ownReview ? 'Edit your review' : 'Write a review'}
            </Button>
          )}
          {count === 0 ? (
            <p className="text-sm text-[var(--mv-text-secondary)]">No reader reviews yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--mv-border)] border-t border-[var(--mv-border)]">
              {data.reviews.map((review) => (
                <li key={review.userId} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <h3 className="flex flex-wrap items-center gap-2 font-bold">
                      <Link to={`/profile/${encodeURIComponent(review.username)}`} className="hover:underline">{review.username}</Link>
                      {review.isAdmin && <AdminBadge />}
                      {review.userId === auth.user?.id && <span>(you)</span>}
                    </h3>
                    <span className="inline-flex items-center gap-1 font-medium" aria-label={`${review.rating} out of 5`}>
                      <Star className="size-4 text-[var(--mv-warning-text)]" aria-hidden="true" /> {review.rating}/5
                    </span>
                  </div>
                  {review.containsSpoilers ? (
                    <details className="rounded-lg bg-[var(--mv-surface-subtle)] p-3 text-sm">
                      <summary className="cursor-pointer font-semibold">Show review with spoilers</summary>
                      <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{review.body}</p>
                    </details>
                  ) : <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{review.body}</p>}
                  {auth.user && auth.user.id !== review.userId && <ReportControl kind="review" storyId={storyId} targetId={review.userId} />}
                </li>
              ))}
            </ul>
          )}
          {data.pageCount > 1 && (
            <nav aria-label="Review pages" className="flex flex-wrap items-center gap-3">
              <Button size="sm" variant="outline" disabled={editing || data.page === 1}
                onClick={() => setPage(data.page - 1)}>Previous</Button>
              <span className="text-sm">Page {data.page} of {data.pageCount}</span>
              <Button size="sm" variant="outline" disabled={editing || data.page === data.pageCount}
                onClick={() => setPage(data.page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
