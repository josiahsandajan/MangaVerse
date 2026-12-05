import { STARTER_COVER_URLS } from '../src/data/coverUrls.js';
import { EXPANDED_COVER_URLS } from './expandedCoverUrls.js';

export const STORY_COLUMNS = `
  s.id, s.title, s.alternate_titles AS alternateTitles, s.author, s.format, s.status, s.description,
  s.cover_gradient AS coverGradient, s.cover_url AS coverUrl, s.genres, s.chapters, s.rating,
  s.is_new AS isNew, s.is_trending AS isTrending
`;

export function presentStory(row) {
  return {
    ...row,
    alternateTitles: row.alternateTitles ?? [],
    coverUrl: row.coverUrl ?? STARTER_COVER_URLS.get(row.id) ?? EXPANDED_COVER_URLS.get(row.id) ?? null,
    rating: row.rating === null ? null : Number(row.rating),
    isNew: Boolean(row.isNew),
    isTrending: Boolean(row.isTrending),
  };
}

export function isReadingUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function readFreeReadingSource(fields) {
  const provider = typeof fields?.provider === 'string' ? fields.provider.trim() : '';
  const sourceUrl = typeof fields?.sourceUrl === 'string' ? fields.sourceUrl.trim() : '';
  if (!provider || provider.length > 80 || !isReadingUrl(sourceUrl) || fields.freeSource !== true) {
    return { error: 'Enter a provider, an HTTPS reading link, and confirm the link offers free reading.' };
  }
  const url = new URL(sourceUrl).href;
  if (url.length > 1024) return { error: 'Keep the reading link to 1,024 characters or fewer.' };
  return { provider, url };
}

export function presentStoriesWithProviders(rows, sources) {
  const providers = new Map();
  for (const source of sources) {
    if (!providers.has(source.story_id) && isReadingUrl(source.url)) {
      providers.set(source.story_id, source.provider);
    }
  }
  return rows.map((row) => ({ ...presentStory(row), readingProvider: providers.get(row.id) ?? null }));
}

export async function readCatalog(database) {
  const [rows] = await database.query(`SELECT ${STORY_COLUMNS} FROM stories AS s ORDER BY s.display_order, s.id`);
  const [sources] = await database.query('SELECT story_id, provider, url FROM reading_sources ORDER BY provider');
  return presentStoriesWithProviders(rows, sources);
}
