export function getTrendingStories(stories) {
  return stories.filter((story) => story.isTrending);
}

export function getOngoingStories(stories) {
  return stories.filter((story) => story.status === 'ongoing');
}

export function getReadableStories(stories) {
  return stories.filter((story) => story.readingProvider);
}

export function isReadingComplete(story, chapter, completed, confirmedChapter) {
  return completed ?? (story.status === 'completed' && story.chapters > 0 && (confirmedChapter ?? chapter) >= story.chapters);
}

export function isReadingInProgress(story) {
  return getLibraryShelf(story) === 'reading';
}

export const LIBRARY_SHELVES = {
  reading: 'In progress', later: 'Read later', completed: 'Completed', 'on-hold': 'On hold', dropped: 'Dropped',
};

export function getLibraryShelf(story) {
  if (story.shelfOverride) return story.shelfOverride;
  if (isReadingComplete(story, story.lastChapter, story.completed, story.confirmedChapter)) return 'completed';
  return story.lastChapter > 0 ? 'reading' : 'later';
}

const titleCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function compareStoryTitles(a, b) {
  return titleCollator.compare(a.title, b.title);
}

function normalizeSearch(value) {
  return value.normalize('NFKD').replace(/\p{Mark}/gu, '').replace(/[‘’]/g, "'").toLowerCase();
}

export function matchesCatalogSearch(story, query) {
  const text = normalizeSearch(query);
  return !text || [story.title, ...(story.alternateTitles ?? []), story.author, ...story.genres]
    .some((value) => normalizeSearch(value).includes(text));
}
