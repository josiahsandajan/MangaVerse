import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Pencil } from '../components/ui/AsciiIcons';
import { Link, useLocation, useParams } from 'react-router-dom';
import { StoryReading } from '../components/story/StoryReading';
import { StoryDiscussion } from '../components/story/StoryDiscussion';
import { StoryCover } from '../components/story/StoryCover';
import { StoryListPicker } from '../components/story/StoryListPicker';
import { StoryReviews } from '../components/story/StoryReviews';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Input } from '../components/ui/Input';
import { RequestError } from '../components/ui/RequestError';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { CREATOR_CREDITS } from '../data/creatorCredits';
import { FORMAT_LABELS } from '../data/mockStories';
import { useApiData } from '../hooks/useApiData';
import NotFoundPage from './NotFoundPage';

const STORY_SECTIONS = [
  ['reading-sources', 'Where to read'],
  ['reading-progress', 'Your progress'],
  ['story-reviews', 'Reviews'],
  ['story-discussion', 'Discussion'],
];

function ProgressForm({ story, initialChapter, onSave }) {
  const [chapter, setChapter] = useState(initialChapter || '');
  const [savedChapter, setSavedChapter] = useState(initialChapter);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    await saveChapter(Number(chapter));
  }

  async function saveChapter(value) {
    setPending(true);
    setSaved(false);
    setError(null);
    try {
      await apiRequest(`/library/${story.id}`, { method: 'PUT', body: { chapter: value } });
      setSavedChapter(value);
      setSaved(true);
      onSave(value);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
      <Input label="Last chapter read" type="number" min="1" max={story.chapters ?? 4294967295}
        step="1" required value={chapter} disabled={pending}
        onChange={(event) => { setChapter(event.target.value); setSaved(false); }} />
      {error && <RequestError error={error} />}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" loading={pending}>Update progress</Button>
        {savedChapter === null && (
          <Button variant="ghost" disabled={pending} onClick={() => saveChapter(0)}>Save for later</Button>
        )}
        {saved && <p role="status" className="text-sm text-[var(--mv-success-text)]">
          {savedChapter === 0 ? 'Saved for later.' : 'Progress saved.'}
        </p>}
      </div>
    </form>
  );
}

function StoryReadingAndProgress({ story }) {
  const auth = useAuth();
  const progress = useApiData(auth.user ? `/library/${story.id}` : null);
  const [manualChapter, setManualChapter] = useState(null);

  function refreshProgress() {
    setManualChapter(null);
    progress.retry();
  }

  return (
    <>
      <StoryReading story={story} trackProgress={Boolean(auth.user)}
        savedChapter={manualChapter ?? progress.data?.chapter} onProgressRecorded={refreshProgress} />
      <section aria-labelledby="reading-progress" className="border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-5">
        <h2 id="reading-progress" tabIndex={-1} className="scroll-mt-20 text-lg font-bold">Your progress</h2>
        {auth.error ? <RequestError error={auth.error} retry={auth.retry} /> : auth.loading || progress.loading ? (
          <p role="status" className="mt-2 text-sm text-[var(--mv-text-secondary)]">Loading progress…</p>
        ) : !auth.user ? (
          <Button as={Link} to="/login" variant="outline" state={{ returnTo: `/story/${story.id}` }} className="mt-3">
            Sign in to track progress
          </Button>
        ) : progress.error ? (
          <RequestError error={progress.error} retry={progress.retry} />
        ) : (
          <ProgressForm story={story} initialChapter={progress.data.chapter} onSave={setManualChapter} />
        )}
      </section>
    </>
  );
}

export default function StoryPage() {
  const { id } = useParams();
  const { hash, key: locationKey, state } = useLocation();
  const { user } = useAuth();
  const { data, loading, error, retry } = useApiData(`/stories/${encodeURIComponent(id)}`);
  const story = data?.story;
  useEffect(() => {
    document.title = `${story?.title ?? (error?.status === 404 ? 'Story not found' : 'Story')} · MangaVerse`;
  }, [story?.title, error?.status]);

  useEffect(() => {
    const sectionId = hash.slice(1);
    if (!story || !STORY_SECTIONS.some(([id]) => id === sectionId)) return;
    const frame = requestAnimationFrame(() => {
      const heading = document.getElementById(sectionId);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, locationKey, story]);
  if (error?.status === 404) return <NotFoundPage />;

  const credit = CREATOR_CREDITS.get(story?.id);
  const browseSearch = typeof state?.browseSearch === 'string' && state.browseSearch.startsWith('?') ? state.browseSearch : '';
  return (
    <Container className="py-8 sm:py-12">
      <Link to={{ pathname: '/browse', search: browseSearch }}
        className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-[var(--mv-accent-text)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Browse
      </Link>
      {loading && <p role="status" className="mt-5">Loading story…</p>}
      {error && <div className="mt-5"><RequestError error={error} retry={retry} /></div>}
      {story && (
        <div className="mt-5 space-y-5 sm:space-y-6">
          <div className="story-masthead">
            <StoryCover story={story} className="story-masthead-cover" />
            <header className="min-w-0">
              <div className="flex flex-wrap gap-2">
                <Badge variant="accent">{FORMAT_LABELS[story.format]}</Badge>
                <Badge variant="neutral" className="capitalize">{story.status}</Badge>
              </div>
              <h1 className="mt-2 text-2xl font-extrabold sm:mt-3 sm:text-4xl lg:text-5xl">{story.title}</h1>
              <p className="mt-1 wrap-anywhere text-[var(--mv-text-secondary)]">
                By {credit?.name === story.author ? (
                  <>
                    <a href={credit.url}
                      className="inline wrap-anywhere font-semibold text-[var(--mv-accent-text)] underline underline-offset-4">
                      {story.author}
                      <span className="sr-only"> ({credit.label})</span>
                      <ExternalLink className="ml-1" aria-hidden="true" />
                    </a>
                    <span className="ml-2 text-xs">{credit.label}</span>
                  </>
                ) : story.author}
              </p>
              {story.description && <p className="mt-4 max-w-prose whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed sm:text-base">{story.description}</p>}
              <ul aria-label="Genres" className="mt-3 flex flex-wrap gap-2">
                {story.genres.map((genre) => <li className="min-w-0" key={genre}><Badge className="max-w-full wrap-anywhere">{genre}</Badge></li>)}
              </ul>
              {user?.role === 'admin' && (
                <Button as={Link} to={`/admin/stories/${encodeURIComponent(story.id)}/edit`} variant="outline"
                  size="sm" leftIcon={Pencil} className="mt-3">Edit story</Button>
              )}
            </header>
          </div>
          <nav aria-label="Story sections" className="flex flex-wrap gap-2">
            {STORY_SECTIONS.map(([sectionId, label]) => (
              <Button key={sectionId} as={Link} to={{ hash: `#${sectionId}` }} state={state} size="sm"
                variant={hash === `#${sectionId}` ? 'secondary' : 'outline'}
                aria-current={hash === `#${sectionId}` ? 'location' : undefined}>
                {label}
              </Button>
            ))}
          </nav>
          <div className="story-details">
            <div className="min-w-0 space-y-5">
              <StoryReadingAndProgress key={`reading:${story.id}:${user?.id ?? 'guest'}`} story={story} />
              {user && <StoryListPicker key={`${story.id}:${user.id}`} storyId={story.id} />}
              {story.editions?.length > 0 && (
                <section aria-labelledby="other-editions" className="rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-5">
                  <h2 id="other-editions" className="text-lg font-bold">Other editions</h2>
                  <ul className="mt-2 divide-y divide-[var(--mv-border)]">
                    {story.editions.map(({ id, title, format }) => (
                      <li key={id}>
                        <Link to={`/story/${encodeURIComponent(id)}`} state={state} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2.5 text-sm font-semibold text-[var(--mv-accent-text)] hover:bg-[var(--mv-surface-subtle)]">
                          <span className="min-w-0 wrap-anywhere">{title}</span>
                          <Badge>{FORMAT_LABELS[format]}</Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
            <div className="min-w-0 space-y-5">
              <StoryReviews key={`reviews:${story.id}:${user?.id ?? 'guest'}`} storyId={story.id} />
              <StoryDiscussion key={`discussion:${story.id}`} story={story} />
            </div>
          </div>
        </div>
      )}
    </Container>
  );
}
