import { readCatalog } from './catalog.js';

const LIMIT = 6;

function genreKey(genre) {
  return genre.trim().toLowerCase();
}

function rankStories(catalog, savedIds) {
  const preferences = new Map();
  for (const story of catalog) {
    if (!savedIds.has(story.id)) continue;
    for (const key of new Set(story.genres.map(genreKey))) {
      preferences.set(key, (preferences.get(key) ?? 0) + 1);
    }
  }

  const candidates = catalog.filter(({ id }) => !savedIds.has(id)).map((story) => {
    const matches = new Map();
    for (const genre of story.genres) {
      const key = genreKey(genre);
      if (preferences.has(key) && !matches.has(key)) matches.set(key, genre);
    }
    const score = [...matches.keys()].reduce((total, key) => total + preferences.get(key), 0);
    return { story, score, matchedGenres: [...matches.values()] };
  });
  const personalized = candidates.some(({ score }) => score > 0);
  const eligible = personalized ? candidates.filter(({ score }) => score > 0) : candidates;
  eligible.sort((a, b) => b.score - a.score ||
    Number(Boolean(b.story.readingProvider)) - Number(Boolean(a.story.readingProvider)) ||
    Number(b.story.isTrending) - Number(a.story.isTrending) || (b.story.rating ?? 0) - (a.story.rating ?? 0));
  return {
    personalized,
    recommendations: eligible.slice(0, LIMIT).map(({ story, matchedGenres }) => ({ story, matchedGenres })),
  };
}

export function createRecommendations(database) {
  return async (request, response) => {
    const userId = request.user.id;
    const [[savedRows], catalog] = await Promise.all([
      database.execute(
        `SELECT story_id AS storyId FROM reading_progress WHERE user_id = ?
         UNION
         SELECT i.story_id FROM reading_list_items AS i JOIN reading_lists AS l ON l.id = i.list_id WHERE l.user_id = ?`,
        [userId, userId]
      ),
      readCatalog(database),
    ]);
    response.json(rankStories(catalog, new Set(savedRows.map(({ storyId }) => storyId))));
  };
}
