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
