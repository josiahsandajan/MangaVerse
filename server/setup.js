import { readFile } from 'node:fs/promises';
import { MOCK_STORIES } from '../src/data/mockStories.js';
import { isReadingUrl } from './catalog.js';
import { createDatabase, withTransaction } from './db.js';

const linkedStories = [
  {
    id: 'one-piece',
    title: 'One Piece',
    author: 'Eiichiro Oda',
    format: 'manga',
    status: 'ongoing',
    description: 'Monkey D. Luffy and the Straw Hat pirates cross the seas in search of a legendary treasure.',
    coverGradient: 'linear-gradient(150deg, #19315e, #285f85 55%, #b86633)',
    genres: ['Adventure', 'Fantasy'],
    chapters: null,
    isTrending: true,
    sources: [['MANGA Plus', 'https://mangaplus.shueisha.co.jp/titles/100020']],
  },
  {
    id: 'mother-of-learning',
    title: 'Mother of Learning',
    author: 'nobody103',
    format: 'web-novel',
    status: 'completed',
    description: 'A student mage relives the same month and uses every loop to learn more about the magic behind it.',
    coverGradient: 'linear-gradient(150deg, #252441, #535079 55%, #a18c63)',
    genres: ['Fantasy', 'Mystery', 'Time Loop'],
    chapters: null,
    isTrending: true,
    sources: [['Royal Road', 'https://www.royalroad.com/fiction/21220/mother-of-learning']],
  },
];

const database = createDatabase();
try {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  for (const statement of schema.split(';').map((sql) => sql.trim()).filter(Boolean)) {
    await database.query(statement);
  }
  // Remove the prior subscription-focused One Piece link; the official free
  // MANGA Plus source is inserted from linkedStories below.
  await database.execute(
    'DELETE FROM reading_sources WHERE story_id = ? AND provider = ?',
    ['one-piece', 'VIZ Shonen Jump']
  );
  const stories = [...linkedStories, ...MOCK_STORIES];
  await withTransaction(database, async (connection) => {
    for (const [index, story] of stories.entries()) {
      await connection.execute(
        `INSERT INTO stories
          (id, title, author, format, status, description, cover_gradient, genres, chapters,
           rating, is_new, is_trending, display_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE id = stories.id`,
        [story.id, story.title, story.author, story.format, story.status, story.description ?? null,
          story.coverGradient, JSON.stringify(story.genres), story.chapters, story.rating ?? null,
          Boolean(story.isNew), Boolean(story.isTrending), index]
      );
      for (const [provider, url] of story.sources ?? []) {
        if (!isReadingUrl(url)) throw new Error(`Invalid reading link for ${story.id}`);
        await connection.execute(
          `INSERT INTO reading_sources (story_id, provider, url) VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE story_id = reading_sources.story_id`,
          [story.id, provider, url]
        );
      }
    }
  });
  console.log('MangaVerse schema and starter catalog are ready.');
} finally {
  await database.end();
}
