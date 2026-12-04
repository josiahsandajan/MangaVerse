import { useRef, useState } from 'react';
import { MessagesSquare, ThumbsUp } from '../ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../data/api';
import { getLinkedChapters, getReadingUnit } from '../../data/chapterLinks';
import { useApiData } from '../../hooks/useApiData';
import { AdminBadge } from '../ui/AdminBadge';
import { Button } from '../ui/Button';
import { RequestError } from '../ui/RequestError';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { ReportControl } from './ReportControl';

function HelpfulVote({ comment, path, canVote }) {
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const { helpfulCount, viewerVoted } = result ?? comment;

  async function changeVote() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      setResult(await apiRequest(`${path}/${comment.id}/vote`, {
        method: viewerVoted ? 'DELETE' : 'PUT',
      }));
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      {canVote ? (
        <Button size="sm" leftIcon={ThumbsUp} variant={viewerVoted ? 'secondary' : 'ghost'}
          aria-pressed={viewerVoted} aria-busy={pending || undefined}
          aria-disabled={pending || undefined} onClick={changeVote}>
          Helpful <span className="tabular-nums">{helpfulCount}</span>
        </Button>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--mv-text-secondary)]">
          <ThumbsUp className="size-3.5" aria-hidden="true" /> {helpfulCount} helpful
        </span>
      )}
      {error && <RequestError error={error} />}
    </div>
  );
}

function DiscussionThread({ storyId, chapter }) {
  const auth = useAuth();
  const isAdmin = auth.user?.role === 'admin';
  const path = `/stories/${encodeURIComponent(storyId)}/discussions/${chapter}`;
  const [pages, setPages] = useState([null]);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);
  const editorRef = useRef(null);
  const statusRef = useRef(null);
  const cursor = pages.at(-1);
  const thread = useApiData(cursor ? `${path}?before=${cursor}` : path);

  async function changeComment(method, commentId, form) {
    setPending(commentId ?? 'post');
    setError(null);
    setNotice('');
    try {
      if (method === 'POST') {
        const fields = new FormData(form);
        await apiRequest(path, {
          method,
          body: { body: fields.get('comment'), containsSpoilers: fields.has('spoilers'), replyTo: replyTarget?.id ?? null },
        });
        form.reset();
        setPages([null]);
        setNotice(replyTarget ? 'Reply posted.' : 'Comment posted.');
        setReplyTarget(null);
      } else {
        await apiRequest(`${path}/${commentId}`, { method });
        setNotice('Comment removed.');
      }
      thread.retry();
      statusRef.current?.focus({ preventScroll: true });
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      {auth.error ? <RequestError error={auth.error} retry={auth.retry} /> : auth.user ? (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          changeComment('POST', null, event.currentTarget);
        }}>
          {replyTarget && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--mv-accent)] pl-3 text-sm">
              <p role="status">Replying to {replyTarget.username}</p>
              <Button size="sm" variant="ghost" disabled={pending !== null} onClick={() => {
                setReplyTarget(null);
                editorRef.current?.focus();
              }}>Cancel reply</Button>
            </div>
          )}
          <Textarea ref={editorRef} label={replyTarget ? 'Your reply' : 'Your comment'} name="comment" rows={3} required maxLength={1000}
            disabled={pending !== null} helperText="Comments are public. Maximum 1,000 characters." />
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" name="spoilers" disabled={pending !== null}
              className="size-4 accent-[var(--mv-accent)]" />
            This comment contains spoilers
          </label>
          <Button type="submit" loading={pending === 'post'} disabled={pending !== null}>{replyTarget ? 'Post reply' : 'Post comment'}</Button>
        </form>
      ) : !auth.loading && (
        <Button as={Link} to="/login" state={{ returnTo: `/story/${storyId}` }} variant="outline">
          Sign in to comment
        </Button>
      )}
      <p ref={statusRef} role="status" tabIndex={-1}
        className={notice ? 'text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
      {error && <RequestError error={error} />}
      {thread.loading && <p role="status" className="text-sm">Loading comments.</p>}
      {thread.error && <RequestError error={thread.error} retry={thread.retry} />}
      {thread.data && (
        <>
          {thread.data.comments.length === 0 ? (
            <p className="text-sm text-[var(--mv-text-secondary)]">
              {cursor ? 'No older comments.' : 'No comments in this discussion yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--mv-border)] border-t border-[var(--mv-border)]">
              {thread.data.comments.map((comment) => (
                <li key={comment.id} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      <Link to={`/profile/${encodeURIComponent(comment.username)}`} className="hover:underline">{comment.username}</Link>
                      {comment.isAdmin && <AdminBadge />}
                    </h3>
                    {(isAdmin || comment.userId === auth.user?.id) && (
                      <Button size="sm" variant="ghost" disabled={pending !== null}
                        loading={pending === comment.id} onClick={() => {
                          if (window.confirm('Remove this comment?')) changeComment('DELETE', comment.id);
                        }}>
                        Remove comment
                      </Button>
                    )}
                  </div>
                  {comment.replyToUsername && (
                    <p className="text-xs text-[var(--mv-text-secondary)]">Reply to {comment.replyToUsername}</p>
                  )}
                  {comment.containsSpoilers ? (
                    <details className="rounded-lg bg-[var(--mv-surface-subtle)] p-3 text-sm">
                      <summary className="cursor-pointer font-semibold">Show comment with spoilers</summary>
                      <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{comment.body}</p>
                    </details>
                  ) : <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed">{comment.body}</p>}
                  <HelpfulVote comment={comment} path={path}
                    canVote={Boolean(auth.user && auth.user.id !== comment.userId)} />
                  {auth.user && (
                    <Button size="sm" variant="ghost" disabled={pending !== null}
                      aria-label={`Reply to ${comment.username}`} onClick={() => {
                        setReplyTarget({ id: comment.id, username: comment.username });
                        setError(null);
                        editorRef.current?.focus();
                      }}>Reply</Button>
                  )}
                  {auth.user && auth.user.id !== comment.userId && <ReportControl kind="comment" storyId={storyId} targetId={comment.id} />}
                </li>
              ))}
            </ul>
          )}
          {(cursor || thread.data.nextCursor) && (
            <nav aria-label="Comment pages" className="flex flex-wrap gap-2">
              {cursor && <Button size="sm" variant="outline" disabled={pending !== null}
                onClick={() => setPages(pages.slice(0, -1))}>Newer comments</Button>}
              {thread.data.nextCursor && <Button size="sm" variant="outline" disabled={pending !== null}
                onClick={() => setPages([...pages, thread.data.nextCursor])}>Older comments</Button>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}

export function StoryDiscussion({ story }) {
  const { user } = useAuth();
  const [chapter, setChapter] = useState('0');
  const chapters = getLinkedChapters(story.id, story.sources);
  const unit = getReadingUnit(story.format);
  return (
    <section aria-labelledby="story-discussion" className="space-y-4 rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-5">
      <h2 id="story-discussion" tabIndex={-1} className="flex items-center gap-2 text-lg font-bold">
        <MessagesSquare className="size-5 text-[var(--mv-accent-text)]" aria-hidden="true" />
        Discussion
      </h2>
      {chapters.length > 0 && (
        <Select label="Choose a discussion" value={chapter} onChange={(event) => setChapter(event.target.value)}
          options={[
            { value: '0', label: 'General discussion' },
            ...chapters.map(({ number, title }) => ({ value: String(number), label: title ? `${unit} ${number} · ${title}` : `${unit} ${number}` })),
          ]} />
      )}
      <DiscussionThread key={`${chapter}:${user?.id ?? 'guest'}`} storyId={story.id} chapter={chapter} />
    </section>
  );
}
