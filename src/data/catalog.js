export function getTrendingStories(stories) {
  return stories.filter((story) => story.isTrending);
}

export function getOngoingStories(stories) {
  return stories.filter((story) => story.status === 'ongoing');
}

export function getReadableStories(stories) {
  return stories.filter((story) => story.readingProvider);
}

function normalizeSearch(value) {
  return value.normalize('NFKD').replace(/\p{Mark}/gu, '').replace(/[‘’]/g, "'").toLowerCase();
}

export function matchesCatalogSearch(story, query) {
  const text = normalizeSearch(query);
  return !text || [story.title, ...(story.alternateTitles ?? []), story.author, ...story.genres]
    .some((value) => normalizeSearch(value).includes(text));
}
