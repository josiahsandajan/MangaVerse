import { useEffect, useRef, useState } from 'react';
import { ArrowRight, LogOut } from '../components/ui/AsciiIcons';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ReadingHistory } from '../components/library/ReadingHistory';
import { ReadingRecommendations } from '../components/library/ReadingRecommendations';
import { StoryCover } from '../components/story/StoryCover';
import { StoryGrid } from '../components/story/StoryGrid';
import { AdminBadge } from '../components/ui/AdminBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { PageHeading } from '../components/ui/PageHeading';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../data/api';
import { compareStoryTitles, getLibraryShelf, LIBRARY_SHELVES as SHELF_LABELS, matchesCatalogSearch } from '../data/catalog';
import { getReadingUnit } from '../data/chapterLinks';
import { downloadCsv } from '../data/csv';
import { useApiData } from '../hooks/useApiData';
import { FORMAT_LABELS } from '../data/mockStories';

const SHELF_OPTIONS = [['', 'All titles'], ...Object.entries(SHELF_LABELS)];
const ORDERS = new Map([
  ['title', { label: 'Title A-Z', compare: compareStoryTitles }],
  ['author', { label: 'Author A-Z', compare: (a, b) => a.author.localeCompare(b.author, undefined, { sensitivity: 'base' }) || compareStoryTitles(a, b) }],
]);
const SORT_OPTIONS = [
  { value: '', label: 'Recent activity' },
  ...Array.from(ORDERS, ([value, { label }]) => ({ value, label })),
];

function LibraryStory({ story, shelf, navigationState, onRemove, removing }) {
  const storyPath = `/story/${encodeURIComponent(story.id)}`;
  const unit = getReadingUnit(story.format).toLowerCase();
  const confirmed = story.confirmedChapter ?? story.lastChapter;
  const action = story.readingProvider ? 'Continue reading' : 'View progress';

  return (
    <li className="flex min-w-0 flex-col border border-[var(--mv-border)] bg-[var(--mv-surface)]">
      <Link to={storyPath} state={navigationState}
        className="flex flex-1 items-center gap-3 p-4 hover:bg-[var(--mv-surface-subtle)] sm:gap-4">
        <StoryCover story={story} className="w-12 shrink-0" />
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h3 className="text-sm font-semibold sm:text-base">{story.title}</h3>
          <p className="mt-0.5 text-xs text-[var(--mv-text-secondary)]">{FORMAT_LABELS[story.format]} · {story.author}</p>
          {story.lastChapter > 0 && story.lastChapter !== confirmed && (
            <p className="mt-1 text-sm font-medium text-[var(--mv-accent-text)]">Saved at {unit} {story.lastChapter}</p>
          )}
          {confirmed > 0 && (
            <p className="mt-1 text-xs text-[var(--mv-text-secondary)]">Last read: {unit} {confirmed}</p>
          )}
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--mv-accent-text)]" aria-hidden="true" />
      </Link>
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--mv-border)] p-2">
        <Badge variant={shelf === 'completed' ? 'success' : 'neutral'}>{SHELF_LABELS[shelf]}</Badge>
        {shelf === 'reading' && (
          <Button as={Link} to={`${storyPath}#${story.readingProvider ? 'reading-sources' : 'reading-progress'}`}
            state={navigationState} size="sm" variant="outline"
            aria-label={`${action} ${story.title}`}>{action}</Button>
        )}
        {(shelf === 'on-hold' || shelf === 'dropped') && (
          <Button as={Link} to={`${storyPath}#reading-progress`} state={navigationState} size="sm" variant="outline"
            aria-label={`Change status for ${story.title}`}>Change status</Button>
        )}
        <Button size="sm" variant="ghost" className="ml-auto" disabled={Boolean(removing)} loading={removing === story.id}
          aria-label={`Remove ${story.title} from library`} onClick={() => onRemove(story)}>Remove</Button>
      </div>
    </li>
  );
}

function LibraryTitles({ stories, onRemove, removing }) {
  const { search } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchInput = useRef(null);
  const query = searchParams.get('q')?.trim() ?? '';
  const requestedShelf = searchParams.get('status');
  const activeShelf = Object.hasOwn(SHELF_LABELS, requestedShelf) ? requestedShelf : '';
  const requestedOrder = searchParams.get('order');
  const order = ORDERS.get(requestedOrder);

  const entries = stories.map((story) => ({ story, shelf: getLibraryShelf(story) }));
  const visible = entries.filter(({ story, shelf }) => (!activeShelf || shelf === activeShelf) && matchesCatalogSearch(story, query));
  if (order) visible.sort((a, b) => order.compare(a.story, b.story));

  useEffect(() => {
    if (searchInput.current) searchInput.current.value = query;
  }, [query]);

  function updateParams(updates) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  }

  function clearFilters() {
    searchInput.current?.focus();
    if (searchInput.current) searchInput.current.value = '';
    updateParams({ q: '', status: '' });
  }

  function downloadTitles() {
    const rows = visible.map(({ story, shelf }) => [
      story.title, story.author, FORMAT_LABELS[story.format], SHELF_LABELS[shelf], getReadingUnit(story.format),
      story.lastChapter || '', (story.confirmedChapter ?? story.lastChapter) || '', story.updatedAt,
    ]);
    downloadCsv(query || activeShelf ? 'mangaverse-filtered-titles.csv' : 'mangaverse-saved-titles.csv',
      ['Title', 'Author', 'Format', 'Reading status', 'Unit', 'Saved place', 'Last read', 'Last updated (UTC)'], rows);
  }

  return (
    <section aria-labelledby="library-titles" className="space-y-3 sm:space-y-4">
      <h2 id="library-titles" className="text-xl font-bold">Saved titles</h2>
      <div role="group" aria-label="Filter by reading status" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {SHELF_OPTIONS.map(([value, label]) => (
          <Button key={value} aria-pressed={activeShelf === value} variant={activeShelf === value ? 'primary' : 'outline'}
            className="h-auto min-h-11 justify-between px-3 py-2 text-left" onClick={() => updateParams({ status: value })}>
            <span>{label}</span>
            <span className="font-bold">{value ? entries.filter(({ shelf }) => shelf === value).length : entries.length}</span>
          </Button>
        ))}
      </div>
      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <form role="search" aria-label="Search saved titles" className="flex min-w-0 items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          const value = searchInput.current.value.trim();
          searchInput.current.value = value;
          updateParams({ q: value });
        }}>
          <Input ref={searchInput} name="q" type="search" label="Search library" className="min-w-0 flex-1"
            placeholder="Title, author, or genre" defaultValue={query} />
          <Button type="submit" size="lg" className="shrink-0">Search</Button>
        </form>
        <Select label="Sort by" value={order ? requestedOrder : ''} options={SORT_OPTIONS}
          onChange={(event) => updateParams({ order: event.target.value })} />
      </div>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p role="status" className="min-w-0 wrap-anywhere text-sm text-[var(--mv-text-secondary)]">
          {visible.length} {visible.length === 1 ? 'title' : 'titles'}{query && ` for “${query}”`}
        </p>
        <div className="flex flex-wrap gap-2">
          {(query || activeShelf) && <Button size="sm" variant="ghost" onClick={clearFilters}>Clear filters</Button>}
          {visible.length > 0 && (
            <Button size="sm" variant="outline" onClick={downloadTitles}>
              {query || activeShelf ? 'Download filtered titles (CSV)' : 'Download saved titles (CSV)'}
            </Button>
          )}
        </div>
      </div>
      {visible.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {visible.map(({ story, shelf }) => (
            <LibraryStory key={story.id} story={story} shelf={shelf} navigationState={{ librarySearch: search }}
              onRemove={onRemove} removing={removing} />
          ))}
        </ul>
      ) : (
        <EmptyState title="No matching titles" description="Try a different search or choose another reading status." />
      )}
    </section>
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
  const initials = user.username.slice(0, 1).toUpperCase();

  return (
    <>
      <section aria-label="Account summary" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-3 sm:gap-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--mv-accent)] font-[family-name:var(--font-heading)] text-lg font-bold text-[var(--mv-on-accent)] sm:size-12">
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
          <Button as={Link} to="/library/lists" size="sm" variant="outline">Reading lists</Button>
          <Button size="sm" variant="outline" loading={signingOut} leftIcon={LogOut} onClick={handleSignOut}>Sign out</Button>
        </div>
      </section>
      {signOutError && <RequestError error={signOutError} />}
      {removeError && <RequestError error={removeError} />}
      <p role="status" className={notice ? 'mb-4 text-sm text-[var(--mv-success-text)]' : 'sr-only'}>{notice}</p>
      {error ? <RequestError error={error} retry={retry} /> : loading ? (
        <StoryGrid loading skeletonCount={6} />
      ) : stories.length ? (
        <LibraryTitles stories={stories} onRemove={removeStory} removing={removing} />
      ) : (
        <EmptyState title="Your library is empty"
          description="Open a story and save it to your library to start tracking progress."
          action={<Button as={Link} to="/browse">Browse stories</Button>} />
      )}
      <ReadingHistory readerId={user.id} />
      <ReadingRecommendations key={removedIds.length} />
    </>
  );
}

export default function LibraryPage() {
  const auth = useAuth();
  const { search } = useLocation();
  return (
    <Container className="py-5 sm:py-10">
      <PageHeading title="My library" />
      {auth.error ? <RequestError error={auth.error} retry={auth.retry} /> : auth.loading ? (
        <StoryGrid loading skeletonCount={6} />
      ) : auth.user ? (
        <SignedInLibrary key={auth.user.id} user={auth.user} signOut={auth.signOut} />
      ) : (
        <EmptyState title="Sign in to view your library"
          action={<Button as={Link} to="/login" state={{ returnTo: '/library', returnSearch: search }}>Sign in</Button>} />
      )}
    </Container>
  );
}
