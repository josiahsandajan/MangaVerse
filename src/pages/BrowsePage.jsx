import { useEffect, useRef, useState } from 'react';
import { Search } from '../components/ui/AsciiIcons';
import { useLocation, useSearchParams } from 'react-router-dom';
import { StoryCard } from '../components/story/StoryCard';
import { StoryGrid } from '../components/story/StoryGrid';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { Checkbox } from '../components/ui/Checkbox';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { RequestError } from '../components/ui/RequestError';
import { Select } from '../components/ui/Select';
import { compareStoryTitles, getOngoingStories, getReadableStories, getTrendingStories, matchesCatalogSearch } from '../data/catalog';
import { FORMAT_LABELS } from '../data/mockStories';
import { useApiData } from '../hooks/useApiData';

const COLLECTIONS = new Map([
  ['trending', { title: 'Trending stories', select: getTrendingStories }],
  ['readable', { title: 'Free reading links', select: getReadableStories }],
  ['ongoing', { title: 'Ongoing stories', select: getOngoingStories }],
]);
const COLLECTION_OPTIONS = [
  { value: '', label: 'All stories' },
  ...Array.from(COLLECTIONS, ([value, { title }]) => ({ value, label: title })),
];
const FORMAT_OPTIONS = Object.entries(FORMAT_LABELS).map(([value, label]) => ({ value, label }));
const PAGE_SIZE = 12;
const ORDERS = new Map([
  ['title-asc', { label: 'Title A-Z', compare: compareStoryTitles }],
  ['title-desc', { label: 'Title Z-A', compare: (a, b) => compareStoryTitles(b, a) }],
  ['chapters-desc', { label: 'Most chapters', compare: (a, b) => (b.chapters ?? -1) - (a.chapters ?? -1) || compareStoryTitles(a, b) }],
]);
const ORDER_OPTIONS = [
  { value: '', label: 'Catalog order' },
  ...Array.from(ORDERS, ([value, { label }]) => ({ value, label })),
];

export default function BrowsePage() {
  const { search } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { data, error, loading, retry } = useApiData('/stories');
  const catalog = data?.stories ?? [];
  const catalogEmpty = catalog.length === 0;
  const sort = searchParams.get('sort');
  const collectionKey = sort === 'newest' ? 'ongoing' : sort;
  const collection = COLLECTIONS.get(collectionKey);
  const query = searchParams.get('q')?.trim() ?? '';
  const searchInput = useRef(null);
  const resultsHeading = useRef(null);
  const focusResults = useRef(false);
  const genres = [...new Set(catalog.flatMap((story) => story.genres))].sort((a, b) => a.localeCompare(b));
  const requestedFormat = searchParams.get('format');
  const format = Object.hasOwn(FORMAT_LABELS, requestedFormat) ? requestedFormat : '';
  const requestedGenre = searchParams.get('genre')?.toLowerCase();
  const genre = genres.find((value) => value.toLowerCase() === requestedGenre) ?? '';
  const freeReadingOnly = searchParams.get('free') === '1';
  const freeReadingCollection = collectionKey === 'readable';
  const requestedOrder = searchParams.get('order');
  const order = ORDERS.get(requestedOrder);
  const selectedStories = collection ? collection.select(catalog) : catalog;
  const availableStories = freeReadingOnly ? getReadableStories(selectedStories) : selectedStories;
  const stories = availableStories.filter((story) =>
    (!format || story.format === format)
    && (!genre || story.genres.includes(genre))
    && matchesCatalogSearch(story, query)
  );
  if (order) stories.sort(order.compare);
  const pageCount = Math.max(1, Math.ceil(stories.length / PAGE_SIZE));
  const requestedPage = searchParams.get('page');
  const page = /^[1-9]\d*$/.test(requestedPage ?? '') ? Math.min(Number(requestedPage), pageCount) : 1;
  const firstResult = (page - 1) * PAGE_SIZE;
  const pageStories = stories.slice(firstResult, firstResult + PAGE_SIZE);
  const resultRange = pageCount > 1 ? `${firstResult + 1}–${firstResult + pageStories.length} of ` : '';
  const storyCount = `${resultRange}${stories.length} ${stories.length === 1 ? 'story' : 'stories'}`;
  const activeFilters = [
    { label: collection?.title, updates: freeReadingCollection ? { sort: '', free: '' } : { sort: '' } },
    { label: FORMAT_LABELS[format], updates: { format: '' } },
    { label: genre, updates: { genre: '' } },
    { label: freeReadingOnly && !freeReadingCollection ? 'Free reading links' : '', updates: { free: '' } },
  ].filter(({ label }) => label);

  useEffect(() => {
    if (searchInput.current) searchInput.current.value = query;
  }, [query]);

  useEffect(() => {
    if (!focusResults.current) return;
    focusResults.current = false;
    resultsHeading.current?.focus({ preventScroll: true });
    resultsHeading.current?.scrollIntoView({ block: 'start' });
  }, [search]);

  function updateBrowseParams(updates, { moveFocus = false } = {}) {
    const next = new URLSearchParams(searchParams);
    next.delete('page');
    for (const [name, value] of Object.entries(updates)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    if (next.toString() === searchParams.toString()) return;
    focusResults.current = moveFocus;
    setSearchParams(next);
  }

  function goToPage(nextPage) {
    focusResults.current = true;
    const next = new URLSearchParams(searchParams);
    if (nextPage === 1) next.delete('page');
    else next.set('page', String(nextPage));
    setSearchParams(next);
  }

  function removeFilters(updates) {
    resultsHeading.current?.focus({ preventScroll: true });
    updateBrowseParams(updates);
  }

  return (
    <Container className="py-5 sm:py-10">
      <h1 className="mb-4 text-2xl font-extrabold sm:mb-6 sm:text-4xl">Browse stories</h1>

      <section aria-labelledby="browse-results">
        <div className="mb-4 space-y-3 sm:mb-6">
          <form role="search" aria-label="Browse stories" className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const input = searchInput.current;
              const value = input?.value.trim() ?? '';
              if (input) input.value = value;
              updateBrowseParams({ q: value }, { moveFocus: true });
              setFiltersOpen(false);
            }}>
            <Input ref={searchInput} name="q" type="search" enterKeyHint="search" label="Search stories" className="min-w-0 flex-1"
              placeholder="Title, author, or genre" defaultValue={query} />
            <Button type="submit" size="lg" className="shrink-0">Search</Button>
          </form>
          {data && (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:hidden">
                <Button variant="outline" className="min-h-11" aria-expanded={filtersOpen} aria-controls="browse-filters"
                  onClick={() => setFiltersOpen((open) => !open)}>
                  {filtersOpen ? 'Hide filters' : 'Filters'}{activeFilters.length > 0 && ` (${activeFilters.length})`}
                </Button>
              </div>
              <div id="browse-filters" className={`${filtersOpen ? 'grid' : 'hidden'} items-end gap-3 border border-[var(--mv-border)] bg-[var(--mv-surface)] p-3 sm:grid-cols-2 md:grid lg:grid-cols-4`}>
                <Select label="Collection" value={collection ? collectionKey : ''} options={COLLECTION_OPTIONS}
                  onChange={(event) => updateBrowseParams({ sort: event.target.value })} />
                <Select label="Format" value={format}
                  options={[{ value: '', label: 'All formats' }, ...FORMAT_OPTIONS]}
                  onChange={(event) => updateBrowseParams({ format: event.target.value })} />
                <Select label="Genre" value={genre}
                  options={[{ value: '', label: 'All genres' }, ...genres.map((value) => ({ value, label: value }))]}
                  onChange={(event) => updateBrowseParams({ genre: event.target.value })} />
                <Select label="Sort by" value={order ? requestedOrder : ''} options={ORDER_OPTIONS}
                  onChange={(event) => updateBrowseParams({ order: event.target.value })} />
              </div>
              {!freeReadingCollection && (
                <Checkbox name="free" label="Free reading links only" checked={freeReadingOnly}
                  onChange={(event) => updateBrowseParams({ free: event.target.checked ? '1' : '' })} />
              )}
            </>
          )}
        </div>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div className="min-w-0">
            <h2 id="browse-results" ref={resultsHeading} tabIndex={-1} className="scroll-mt-24 text-xl font-bold text-[var(--mv-text-primary)]">
              {query ? 'Search results' : collection?.title ?? 'All stories'}
            </h2>
            <p role="status" className="mt-1 wrap-anywhere text-sm text-[var(--mv-text-secondary)]">
              {loading ? 'Loading catalog…' : !error && <>{storyCount}{query && <> for “{query}”</>}</>}
            </p>
          </div>
          {query && (
            <Button variant="ghost" size="sm" onClick={() => removeFilters({ q: '' })}>Clear search</Button>
          )}
        </div>
        {activeFilters.length > 0 && (
          <ul aria-label="Applied filters" className="mb-4 flex flex-wrap items-center gap-2">
            {activeFilters.map(({ label, updates }) => (
              <li key={Object.keys(updates)[0]} className="min-w-0 max-w-full">
                <Button variant="outline" size="sm" className="h-auto min-h-9 max-w-full py-1.5 text-left"
                  aria-label={`Remove ${label} filter`} onClick={() => removeFilters(updates)}>
                  <span aria-hidden="true" className="shrink-0">[x]</span><span className="min-w-0 wrap-anywhere">{label}</span>
                </Button>
              </li>
            ))}
            {activeFilters.length > 1 && (
              <li><Button variant="ghost" size="sm" onClick={() => removeFilters({ sort: '', format: '', genre: '', free: '' })}>Clear filters</Button></li>
            )}
          </ul>
        )}

        {error ? <RequestError error={error} retry={retry} /> : loading ? (
          <StoryGrid loading skeletonCount={6} />
        ) : stories.length > 0 ? (
          <StoryGrid>
            {pageStories.map((story) => (
              <StoryCard key={story.id} story={story} browseSearch={search} />
            ))}
          </StoryGrid>
        ) : (
          <EmptyState
            icon={Search}
            title={catalogEmpty ? 'The catalog is empty' : 'No stories found'}
            description={catalogEmpty
              ? 'Check back for new stories.'
              : 'Try a different search or clear your filters.'}
            action={!catalogEmpty && (query || activeFilters.length > 0) && (
              <Button variant="outline" onClick={() => removeFilters({ q: '', sort: '', format: '', genre: '', free: '' })}>
                {query && activeFilters.length > 0 ? 'Clear search and filters' : query ? 'Clear search' : 'Clear filters'}
              </Button>
            )}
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
