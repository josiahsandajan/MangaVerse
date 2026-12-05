import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Pencil } from '../components/ui/AsciiIcons';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ReadingShortcut, StoryReading, useChapterOpening } from '../components/story/StoryReading';
import { StoryDiscussion } from '../components/story/StoryDiscussion';
import { StoryCover } from '../components/story/StoryCover';
import { StoryListPicker } from '../components/story/StoryListPicker';
import { StoryReviews } from '../components/story/StoryReviews';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Input } from '../components/ui/Input';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { getLibraryShelf, isReadingComplete, LIBRARY_SHELVES } from '../data/catalog';
import { getLinkedChapters, getReadingUnit, getResumeChapter } from '../data/chapterLinks';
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
const SHELF_OPTIONS = [
  { value: '', label: 'Based on progress' },
  { value: 'on-hold', label: LIBRARY_SHELVES['on-hold'] },
  { value: 'dropped', label: LIBRARY_SHELVES.dropped },
];

function CopyStoryLink({ storyId }) {
  const [result, setResult] = useState(null);

  async function copyStoryLink() {
    const url = new URL(`/story/${encodeURIComponent(storyId)}`, window.location.origin).href;

    try {
      await navigator.clipboard.writeText(url);
      setResult({ message: 'Story link copied.' });
    } catch {
      setResult({ message: 'Copy the story link from the field below.', url });
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="outline" size="sm" onClick={copyStoryLink}>Copy story link</Button>
      <p role="status" className={result ? 'text-sm text-[var(--mv-text-secondary)]' : 'sr-only'}>
        {result?.message}
      </p>
      {result?.url && (
        <Input label="Story link" value={result.url} readOnly onFocus={(event) => event.currentTarget.select()} />
      )}
    </div>
  );
}

function ProgressForm({ story, progress, onSave }) {
  const [draftChapter, setDraftChapter] = useState(null);
  const [pending, setPending] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(null);
  const { chapter: savedChapter, confirmedChapter, completed: completion, shelfOverride } = progress;
  const chapter = draftChapter ?? ((confirmedChapter ?? savedChapter) || '');
  const completed = isReadingComplete(story, savedChapter, completion, confirmedChapter);
  const shelf = getLibraryShelf({ ...story, lastChapter: savedChapter, confirmedChapter, completed: completion, shelfOverride });
  const unit = getReadingUnit(story.format).toLowerCase();
  const path = `/library/${encodeURIComponent(story.id)}`;

  async function handleSubmit(event) {
    event.preventDefault();
    await saveChapter(Number(chapter));
  }

  async function saveChapter(value) {
    setPending(value === 0 ? 'later' : 'progress');
    setNotice('');
    setError(null);
    try {
      await apiRequest(path, { method: 'PUT', body: { chapter: value } });
      setDraftChapter(null);
      setNotice(value === 0 ? 'Saved for later.' : 'Progress saved.');
      onSave({ chapter: value, confirmedChapter: value });
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(null);
    }
  }

  async function toggleCompletion() {
    setPending('completion');
    setNotice('');
    setError(null);
    try {
      await apiRequest(`${path}/completion`, { method: 'PUT', body: { completed: !completed } });
      onSave({ completed: !completed, chapter: savedChapter ?? 0, shelfOverride: completed ? shelfOverride : null });
      setNotice(completed ? 'Completion cleared.' : 'Moved to Completed in your library.');
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(null);
    }
  }

  async function changeShelf(value) {
    setPending('shelf');
    setNotice('');
    setError(null);
    try {
      const update = await apiRequest(`${path}/shelf`, { method: 'PUT', body: { shelfOverride: value || null } });
      onSave(update);
      setNotice('Library status updated.');
    } catch (requestError) {
      setError(requestError);
    } finally {
      setPending(null);
    }
  }

  return (
    <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
      <Input label={`Last ${unit} you read`} type="number" min="1" max={story.chapters ?? 4294967295}
        step="1" required value={chapter} disabled={Boolean(pending)}
        onChange={(event) => { setDraftChapter(event.target.value); setNotice(''); }} />
      {error && <RequestError error={error} />}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={Boolean(pending)} loading={pending === 'progress'}>Update progress</Button>
        {savedChapter === null && (
          <Button variant="ghost" disabled={Boolean(pending)} loading={pending === 'later'} onClick={() => saveChapter(0)}>Save for later</Button>
        )}
        {(story.status === 'completed' || completed) && (
          <Button variant="outline" disabled={Boolean(pending)} loading={pending === 'completion'} onClick={toggleCompletion}>
            {completed ? 'Undo completion' : 'Mark complete'}
          </Button>
        )}
      </div>
      {savedChapter !== null && (
        <Select label="Library status" options={SHELF_OPTIONS} disabled={Boolean(pending)} value={shelfOverride ?? ''}
          onChange={(event) => changeShelf(event.target.value)}
          helperText={`Current status: ${LIBRARY_SHELVES[shelf]}. Changing status keeps your place.`} />
      )}
      <p role="status" className={notice ? 'text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
    </form>
  );
}

function StoryContent({ story, hash, state }) {
  const auth = useAuth();
  const { user } = auth;
  const progress = useApiData(user ? `/library/${encodeURIComponent(story.id)}` : null, { keepDataWhileLoading: true });
  const [progressUpdate, setProgressUpdate] = useState(null);
  const effectiveProgress = progressUpdate?.base === progress.data && progressUpdate
    ? progressUpdate.data
    : progress.data;
  const chapters = getLinkedChapters(story.id, story.sources);
  const savedChapter = effectiveProgress?.chapter;
  const confirmedChapter = effectiveProgress?.confirmedChapter;
  const completed = isReadingComplete(story, savedChapter, effectiveProgress?.completed, confirmedChapter);
  const resume = completed ? null : getResumeChapter(chapters, savedChapter, confirmedChapter);
  const canStart = !user || Boolean(effectiveProgress && !completed && !(savedChapter > 0));
  const shortcutChapter = resume ?? (canStart ? chapters[0] : null);
  const shortcutLabel = resume ? (resume.number === savedChapter ? 'Resume' : 'Next') : 'Read';
  const credit = CREATOR_CREDITS.get(story.id);
  const opening = useChapterOpening(story, Boolean(user), progress.retry);
  const shortcutNotice = opening.notice?.placement === 'shortcut' ? opening.notice.message : '';

  return (
    <div className="mt-5 space-y-5 sm:space-y-6">
      <header className="story-masthead">
        <StoryCover story={story} className="story-masthead-cover" />
        <div className="min-w-0">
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
        </div>
        <div className="story-masthead-details space-y-3">
          <ReadingShortcut story={story} chapter={shortcutChapter} label={shortcutLabel}
            onOpen={(chapter) => opening.recordChapter(chapter, 'shortcut')}
            navigationState={state} />
          <p role="status" className={shortcutNotice ? 'text-sm text-[var(--mv-text-secondary)]' : 'sr-only'}>{shortcutNotice}</p>
          <CopyStoryLink storyId={story.id} />
          {story.description && <p className="max-w-prose whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed sm:text-base">{story.description}</p>}
          {story.genres.length > 0 && <ul aria-label="Genres" className="flex flex-wrap gap-2">
            {story.genres.map((genre) => <li className="min-w-0" key={genre}><Badge className="max-w-full wrap-anywhere">{genre}</Badge></li>)}
          </ul>}
          {user?.role === 'admin' && (
            <Button as={Link} to={`/admin/stories/${encodeURIComponent(story.id)}/edit`} variant="outline"
              size="sm" leftIcon={Pencil}>Edit story</Button>
          )}
        </div>
      </header>
      <nav aria-label="Story sections" className="grid max-w-3xl grid-cols-2 gap-2 sm:grid-cols-4">
        {STORY_SECTIONS.map(([sectionId, label]) => (
          <Button key={sectionId} as={Link} to={{ hash: `#${sectionId}` }} state={state} size="sm" className="h-auto min-h-11 py-2 text-center"
            variant={hash === `#${sectionId}` ? 'secondary' : 'outline'}
            aria-current={hash === `#${sectionId}` ? 'location' : undefined}>
            {label}
          </Button>
        ))}
      </nav>
      <div className="story-details">
        <div className="min-w-0 space-y-5">
          <StoryReading story={story} chapters={chapters} trackProgress={Boolean(user)} onOpen={opening.recordChapter}
            notice={opening.notice?.placement === 'sources' ? opening.notice.message : ''} />
          <section aria-labelledby="reading-progress" className="border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-5">
            <h2 id="reading-progress" tabIndex={-1} className="text-lg font-bold">Your progress</h2>
            {auth.error ? <RequestError error={auth.error} retry={auth.retry} /> : auth.loading || (progress.loading && !effectiveProgress) ? (
              <p role="status" className="mt-2 text-sm text-[var(--mv-text-secondary)]">Loading progress…</p>
            ) : !auth.user ? (
              <Button as={Link} to="/login" variant="outline" state={{ returnTo: `/story/${story.id}` }} className="mt-3">
                Sign in to track progress
              </Button>
            ) : progress.error ? (
              <RequestError error={progress.error} retry={progress.retry} />
            ) : (
              <ProgressForm story={story} progress={effectiveProgress} onSave={(update) => {
                setProgressUpdate({ base: progress.data, data: { ...effectiveProgress, ...update } });
                progress.retry();
              }} />
            )}
          </section>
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

  const fromLibrary = typeof state?.librarySearch === 'string';
  const returnSearch = fromLibrary ? state.librarySearch : state?.browseSearch;
  const returnPath = fromLibrary ? '/library' : '/browse';
  const returnLabel = fromLibrary ? 'Back to Library' : 'Back to Browse';
  return (
    <Container className="py-8 sm:py-12">
      <Link to={{ pathname: returnPath, search: typeof returnSearch === 'string' && returnSearch.startsWith('?') ? returnSearch : '' }}
        className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-[var(--mv-accent-text)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {returnLabel}
      </Link>
      {loading && <p role="status" className="mt-5">Loading story…</p>}
      {error && <div className="mt-5"><RequestError error={error} retry={retry} /></div>}
      {story && (
        <StoryContent key={story.id + ":" + (user?.id ?? "guest")} story={story} hash={hash} state={state} />
      )}
    </Container>
  );
}
