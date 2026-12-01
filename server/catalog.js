export const STORY_COLUMNS = `
  s.id, s.title, s.author, s.format, s.status, s.description,
  s.cover_gradient AS coverGradient, s.genres, s.chapters, s.rating,
  s.is_new AS isNew, s.is_trending AS isTrending
`;

export function presentStory(row) {
  return {
    ...row,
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

export async function readCatalog(database) {
  const [rows] = await database.query(`SELECT ${STORY_COLUMNS} FROM stories AS s ORDER BY s.display_order, s.id`);
  const [sources] = await database.query('SELECT story_id, provider, url FROM reading_sources ORDER BY provider');
  const providers = new Map();
  for (const source of sources) {
    if (!providers.has(source.story_id) && isReadingUrl(source.url)) {
      providers.set(source.story_id, source.provider);
    }
  }
  return rows.map((row) => ({ ...presentStory(row), readingProvider: providers.get(row.id) ?? null }));
}
