import { useState } from 'react';
import { ArrowRight, BookOpen, Bookmark, CheckCircle2, Library, LogOut } from '../components/ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { ReadingHistory } from '../components/library/ReadingHistory';
import { ReadingRecommendations } from '../components/library/ReadingRecommendations';
import { StoryCover } from '../components/story/StoryCover';
import { StoryGrid } from '../components/story/StoryGrid';
import { AdminBadge } from '../components/ui/AdminBadge';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmptyState } from '../components/ui/EmptyState';
import { RequestError } from '../components/ui/RequestError';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { useApiData } from '../hooks/useApiData';
import { FORMAT_LABELS } from '../data/mockStories';

function LibraryShelf({ id, title, stories, onRemove, removing, showContinue = false }) {
  if (!stories.length) return null;

  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-xl font-bold">{title}</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {stories.map((story) => (
          <li key={story.id} className="rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
            <Link to={`/story/${story.id}`}
              className="flex items-center gap-3 rounded-t-xl p-3 hover:bg-[var(--mv-surface-subtle)] sm:gap-4">
              <StoryCover story={story} className="w-10 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-semibold sm:text-base">{story.title}</h3>
                <p className="mt-0.5 text-xs text-[var(--mv-text-secondary)]">{FORMAT_LABELS[story.format]}</p>
                <p className="mt-1 text-sm font-medium text-[var(--mv-accent-text)]">
                  {story.lastChapter ? `Last read: chapter ${story.lastChapter}` : 'No chapters read yet'}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--mv-accent-text)]" aria-hidden="true" />
            </Link>
            <div className="flex flex-wrap items-center gap-1 border-t border-[var(--mv-border)] px-2 py-1">
              {showContinue && (
                <Button as={Link} to={`/story/${story.id}#reading-sources`} size="sm" variant="outline"
                  aria-label={`Continue reading ${story.title}`}>
                  Continue reading
                </Button>
              )}
              <Button size="sm" variant="ghost" className="ml-auto" disabled={Boolean(removing)} loading={removing === story.id}
                aria-label={`Remove ${story.title} from library`} onClick={() => onRemove(story)}>
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LibraryStat({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--mv-accent-soft)] text-[var(--mv-accent-text)]">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="mt-4 font-[family-name:var(--font-heading)] text-2xl font-extrabold text-[var(--mv-text-primary)]">{value}</p>
      <p className="mt-0.5 text-xs font-medium text-[var(--mv-text-secondary)]">{label}</p>
    </div>
  );
}

function SignedInLibrary({ user, signOut }) {
  const { data, error, loading, retry } = useApiData('/library');
  const [signOutError, setSignOutError] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const [removedIds, setRemovedIds] = useState([]);
  const [removing, setRemoving] = useState(null);
  const [removeError, setRemoveError] = useState(null);
  const [notice, setNotice] = useState('');

  async function handleSignOut() {
    setSignOutError(null);
    setSigningOut(true);
    try {
      await signOut();
    } catch (requestError) {
      setSignOutError(requestError);
      setSigningOut(false);
    }
  }

  async function removeStory(story) {
    if (!window.confirm(`Remove ${story.title} and its saved progress from your library?`)) return;
    setRemoving(story.id);
    setRemoveError(null);
    setNotice('');
    try {
      await apiRequest(`/library/${story.id}`, { method: 'DELETE' });
      setRemovedIds((ids) => [...ids, story.id]);
      setNotice(`Removed ${story.title} from your library.`);
    } catch (requestError) {
      setRemoveError(requestError);
    } finally {
      setRemoving(null);
    }
  }

  const stories = (data?.stories ?? []).filter((story) => !removedIds.includes(story.id));
  const isFinished = (story) => story.status === 'completed' && story.chapters > 0 &&
    story.lastChapter >= story.chapters;
  const completedStories = stories.filter(isFinished);
  const readingStories = stories.filter((story) => story.lastChapter > 0 && !isFinished(story));
  const savedStories = stories.filter((story) => story.lastChapter === 0);
  const initials = user.username.slice(0, 1).toUpperCase();

  return (
    <>
      <section aria-label="Account summary" className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--mv-accent)] font-[family-name:var(--font-heading)] text-lg font-bold text-[var(--mv-on-accent)]">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--mv-text-muted)]">Your account</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="min-w-0 wrap-anywhere font-[family-name:var(--font-heading)] text-lg font-bold text-[var(--mv-text-primary)]">{user.username}</h2>
              {user.role === 'admin' && <AdminBadge />}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button as={Link} to="/library/lists" variant="outline">Reading lists</Button>
          <Button variant="outline" loading={signingOut} leftIcon={LogOut} onClick={handleSignOut}>Sign out</Button>
        </div>
      </section>
      {signOutError && <RequestError error={signOutError} />}
      {removeError && <RequestError error={removeError} />}
      <p role="status" className={notice ? 'mb-4 text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
      {error ? <RequestError error={error} retry={retry} /> : loading ? (
        <StoryGrid loading skeletonCount={6} />
      ) : stories.length ? (
        <div className="space-y-6">
          <section aria-label="Library totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <LibraryStat icon={Library} label="Stories saved" value={stories.length} />
            <LibraryStat icon={BookOpen} label="In progress" value={readingStories.length} />
            <LibraryStat icon={Bookmark} label="Read later" value={savedStories.length} />
            <LibraryStat icon={CheckCircle2} label="Completed" value={completedStories.length} />
          </section>
          <LibraryShelf id="reading" title="In progress" stories={readingStories} onRemove={removeStory} removing={removing} showContinue />
          <LibraryShelf id="read-later" title="Saved for later" stories={savedStories} onRemove={removeStory} removing={removing} />
          <LibraryShelf id="completed" title="Completed" stories={completedStories} onRemove={removeStory} removing={removing} />
        </div>
      ) : (
        <EmptyState title="Your library is empty"
          description="Open a story and save it to your library to start tracking progress."
          action={<Button as={Link} to="/browse">Browse stories</Button>} />
      )}
      <ReadingHistory />
      <ReadingRecommendations key={removedIds.length} />
    </>
  );
}

export default function LibraryPage() {
  const auth = useAuth();
  return (
    <Container className="py-8 sm:py-12">
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--mv-accent-text)]">Your personal collection</p>
        <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">My library</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--mv-text-secondary)]">Keep your reading progress and stories you want to come back to together.</p>
      </header>
      {auth.error ? <RequestError error={auth.error} retry={auth.retry} /> : auth.loading ? (
        <StoryGrid loading skeletonCount={6} />
      ) : auth.user ? (
        <SignedInLibrary key={auth.user.id} user={auth.user} signOut={auth.signOut} />
      ) : (
        <EmptyState title="Sign in to view your library"
          action={<Button as={Link} to="/login" state={{ returnTo: '/library' }}>Sign in</Button>} />
      )}
    </Container>
  );
}
