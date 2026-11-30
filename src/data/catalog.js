export function getTrendingStories(stories) {
  return stories.filter((story) => story.isTrending);
}

export function getOngoingStories(stories) {
  return stories.filter((story) => story.status === 'ongoing');
}

export function getReadableStories(stories) {
  return stories.filter((story) => story.readingProvider);
}
