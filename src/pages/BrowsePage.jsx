import { useEffect, useRef } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { StoryCard } from '../components/story/StoryCard';
import { StoryGrid } from '../components/story/StoryGrid';
import { HalftoneRamp } from '../components/textures/HalftoneRamp';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { Checkbox } from '../components/ui/Checkbox';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { getOngoingStories, getReadableStories, getTrendingStories } from '../data/catalog';
import { FORMAT_LABELS } from '../data/mockStories';
import { useApiData } from '../hooks/useApiData';

const COLLECTIONS = new Map([
  ['trending', { title: 'Trending stories', select: getTrendingStories }],
  ['readable', { title: 'Read now', select: getReadableStories }],
  ['ongoing', { title: 'Ongoing stories', select: getOngoingStories }],
  ['newest', { title: 'Ongoing stories', select: getOngoingStories }],
]);
const FORMAT_OPTIONS = Object.entries(FORMAT_LABELS).map(([value, label]) => ({ value, label }));
const PAGE_SIZE = 12;
const titleCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function compareTitles(a, b) {
  return titleCollator.compare(a.title, b.title);
}

const ORDERS = new Map([
  ['title-asc', { label: 'Title A–Z', compare: compareTitles }],
  ['title-desc', { label: 'Title Z–A', compare: (a, b) => compareTitles(b, a) }],
  ['chapters-desc', { label: 'Most chapters', compare: (a, b) => (b.chapters ?? -1) - (a.chapters ?? -1) || compareTitles(a, b) }],
]);
const ORDER_OPTIONS = [
  { value: '', label: 'Catalog order' },
  ...Array.from(ORDERS, ([value, { label }]) => ({ value, label })),
];

export default function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data, error, loading, retry } = useApiData('/stories');
  const catalog = data?.stories ?? [];
  const collection = COLLECTIONS.get(searchParams.get('sort'));
  const query = searchParams.get('q')?.trim() ?? '';
  const searchInput = useRef(null);
  const resultsHeading = useRef(null);
  const paging = useRef(false);
  const searchText = query.toLowerCase();
  const genres = [...new Set(catalog.flatMap((story) => story.genres))].sort((a, b) => a.localeCompare(b));
  const requestedFormat = searchParams.get('format');
  const format = Object.hasOwn(FORMAT_LABELS, requestedFormat) ? requestedFormat : '';
  const requestedGenre = searchParams.get('genre')?.toLowerCase();
  const genre = genres.find((value) => value.toLowerCase() === requestedGenre) ?? '';
  const freeReadingOnly = searchParams.get('free') === '1';
  const requestedOrder = searchParams.get('order');
  const order = ORDERS.get(requestedOrder);
  const selectedStories = collection ? collection.select(catalog) : catalog;
  const availableStories = freeReadingOnly ? getReadableStories(selectedStories) : selectedStories;
  const stories = availableStories.filter((story) =>
    (!format || story.format === format)
    && (!genre || story.genres.includes(genre))
    && (!searchText || [story.title, story.author, ...story.genres].some(
      (value) => value.toLowerCase().includes(searchText)
    ))
  );
  if (order) stories.sort(order.compare);
  const pageCount = Math.max(1, Math.ceil(stories.length / PAGE_SIZE));
  const requestedPage = searchParams.get('page');
  const page = /^[1-9]\d*$/.test(requestedPage ?? '') ? Math.min(Number(requestedPage), pageCount) : 1;
  const firstResult = (page - 1) * PAGE_SIZE;
  const pageStories = stories.slice(firstResult, firstResult + PAGE_SIZE);
  const resultRange = pageCount > 1 ? `${firstResult + 1}–${firstResult + pageStories.length} of ` : '';
  const storyCount = `${resultRange}${stories.length} ${stories.length === 1 ? 'story' : 'stories'}`;

  useEffect(() => {
    if (searchInput.current) searchInput.current.value = query;
  }, [query]);

  useEffect(() => {
    if (!paging.current) return;
    paging.current = false;
    resultsHeading.current?.focus({ preventScroll: true });
    resultsHeading.current?.scrollIntoView({ block: 'start' });
  }, [page]);

  function updateBrowseParams(updates) {
    const next = new URLSearchParams(searchParams);
    next.delete('page');
    for (const [name, value] of Object.entries(updates)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    setSearchParams(next);
  }

  function goToPage(nextPage) {
    paging.current = true;
    const next = new URLSearchParams(searchParams);
    if (nextPage === 1) next.delete('page');
    else next.set('page', String(nextPage));
    setSearchParams(next);
  }

  return (
    <Container className="py-8 sm:py-12">
      <header className="relative overflow-hidden rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] px-5 py-7 sm:px-8 sm:py-10">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2">
          <HalftoneRamp direction="left" />
        </div>
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-[var(--mv-accent-text)]">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Find your next read
          </span>
          <h1 className="text-3xl font-extrabold text-[var(--mv-text-primary)] sm:text-4xl">
            Browse stories
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--mv-text-secondary)] sm:text-base">
            Search by title, author, or genre. Filter by format or find stories with free reading links.
          </p>
        </div>
      </header>

      <section aria-labelledby="browse-results" className="mt-8 sm:mt-10">
        <nav aria-label="Catalog collections" className="mb-4 flex flex-wrap gap-2">
          {[['', 'All stories'], ['readable', 'Read now'], ['ongoing', 'Ongoing']].map(([value, label]) => {
            const active = (searchParams.get('sort') ?? '') === value;
            const next = new URLSearchParams(searchParams);
            next.delete('page');
            if (value) next.set('sort', value);
            else next.delete('sort');
            return (
              <Button key={label} as={Link} to={next.size ? `/browse?${next}` : '/browse'}
                variant={active ? 'secondary' : 'ghost'} aria-current={active ? 'page' : undefined}>
                {label}
              </Button>
            );
          })}
        </nav>
        <div className="mb-6 space-y-4 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 shadow-[var(--mv-shadow-xs)] sm:p-5">
          <form role="search" aria-label="Browse stories" className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              const input = searchInput.current;
              const value = input?.value.trim() ?? '';
              if (input) input.value = value;
              updateBrowseParams({ q: value });
            }}>
            <Input ref={searchInput} name="q" type="search" label="Search stories" className="min-w-0 flex-1"
              placeholder="Title, author, or genre" leftIcon={Search} defaultValue={query} />
            <Button type="submit" size="lg" leftIcon={Search}>Search</Button>
          </form>
          {data && (
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,12rem))_auto] lg:justify-start">
              <Select label="Format" value={format}
                options={[{ value: '', label: 'All formats' }, ...FORMAT_OPTIONS]}
                onChange={(event) => updateBrowseParams({ format: event.target.value })} />
              <Select label="Genre" value={genre}
                options={[{ value: '', label: 'All genres' }, ...genres.map((value) => ({ value, label: value }))]}
                onChange={(event) => updateBrowseParams({ genre: event.target.value })} />
              <Select label="Sort by" value={order ? requestedOrder : ''} options={ORDER_OPTIONS}
                onChange={(event) => updateBrowseParams({ order: event.target.value })} />
              <Button variant="outline" size="lg" disabled={!format && !genre && !freeReadingOnly}
                onClick={() => updateBrowseParams({ format: '', genre: '', free: '' })}>
                Clear filters
              </Button>
              {searchParams.get('sort') !== 'readable' && (
                <Checkbox className="sm:col-span-full" name="free" label="Free reading links only" checked={freeReadingOnly}
                  onChange={(event) => updateBrowseParams({ free: event.target.checked ? '1' : '' })} />
              )}
            </div>
          )}
        </div>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h2 id="browse-results" ref={resultsHeading} tabIndex={-1} className="scroll-mt-20 text-xl font-bold text-[var(--mv-text-primary)]">
              {query ? 'Search results' : collection?.title ?? 'All stories'}
            </h2>
            <p role="status" className="mt-1 wrap-anywhere text-sm text-[var(--mv-text-secondary)]">
              {loading ? 'Loading catalog…' : !error && <>{storyCount}{query && <> for “{query}”</>}</>}
            </p>
          </div>
          {(query || collection) && (
            <Link to="/browse" className="rounded-sm text-sm font-medium text-[var(--mv-accent-text)] underline underline-offset-4">
              View all stories
            </Link>
          )}
        </div>

        {error ? <RequestError error={error} retry={retry} /> : loading ? (
          <StoryGrid loading skeletonCount={6} />
        ) : stories.length > 0 ? (
          <StoryGrid>
            {pageStories.map((story) => (
              <StoryCard key={story.id} story={story} />
            ))}
          </StoryGrid>
        ) : (
          <EmptyState
            icon={Search}
            title="No stories found"
            description="Try a different search or clear your filters."
          />
        )}
        {!loading && !error && pageCount > 1 && (
          <nav aria-label="Browse pages" className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button variant="outline" disabled={page === 1} onClick={() => goToPage(page - 1)}>Previous</Button>
            <span className="text-sm text-[var(--mv-text-secondary)]">Page {page} of {pageCount}</span>
            <Button variant="outline" disabled={page === pageCount} onClick={() => goToPage(page + 1)}>Next</Button>
          </nav>
        )}
      </section>
    </Container>
  );
}
