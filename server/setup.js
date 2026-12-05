import { readFile } from 'node:fs/promises';
import { MOCK_STORIES } from '../src/data/mockStories.js';
import { STARTER_READING_SOURCES } from '../src/data/chapterLinks.js';
import { isReadingUrl } from './catalog.js';
import { createDatabase, withTransaction } from './db.js';
import { EXPANDED_CATALOG } from './expandedCatalog.js';

const args = process.argv.slice(2);
const schemaOnly = args.length === 1 && args[0] === '--schema-only';
const expansionOnly = args.length === 1 && args[0] === '--expand-catalog';
if (args.length && !schemaOnly && !expansionOnly) {
  throw new Error('Usage: node server/setup.js [--schema-only | --expand-catalog]');
}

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
    sources: [STARTER_READING_SOURCES.get('one-piece')],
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
    sources: [STARTER_READING_SOURCES.get('mother-of-learning')],
  },
  {
    id: 'tower-of-god',
    title: 'Tower of God',
    author: 'SIU',
    format: 'manhwa',
    status: 'hiatus',
    description: 'Bam follows his closest friend into a mysterious tower, where reaching the top means surviving the trials on each floor.',
    coverGradient: 'linear-gradient(150deg, #172b32, #365950 55%, #a28e59)',
    genres: ['Action', 'Adventure', 'Fantasy'],
    chapters: null,
    sources: [STARTER_READING_SOURCES.get('tower-of-god')],
  },
  {
    id: 'omniscient-reader',
    title: 'Omniscient Reader',
    alternateTitles: ["Omniscient Reader's Viewpoint"],
    author: 'singNsong, UMI, and Sleepy-C',
    format: 'manhwa',
    status: 'ongoing',
    description: 'When his favorite apocalyptic novel becomes reality, office worker Kim Dokja uses his knowledge of the story to survive and change its course.',
    coverGradient: 'linear-gradient(150deg, #202041, #4a3d69 55%, #a66056)',
    genres: ['Action', 'Fantasy', 'Survival'],
    chapters: null,
    sources: [STARTER_READING_SOURCES.get('omniscient-reader')],
  },
];

async function migrateSchema(database) {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  for (const statement of schema.split(';').map((sql) => sql.trim()).filter(Boolean)) {
    await database.query(statement);
  }
  const requiredColumns = [
    ['users', [['email_verified_at', 'DATETIME(3)']]],
    ['stories', [['cover_url', 'VARCHAR(1024)'], ['alternate_titles', 'JSON']]],
    ['reading_progress', [['confirmed_chapter', 'INT UNSIGNED'], ['completed', 'BOOLEAN'],
      ['shelf_override', "ENUM('on-hold', 'dropped')"]]],
    ['discussion_comments', [['reply_to_id', 'INT UNSIGNED']]],
  ];
  for (const [table, fields] of requiredColumns) {
    const [columns] = await database.query(`SHOW COLUMNS FROM ${table}`);
    for (const [name, type] of fields) {
      if (columns.some(({ Field }) => Field === name)) continue;
      try {
        await database.query(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
  }
  const [replyKeys] = await database.query(`SELECT CONSTRAINT_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'discussion_comments' AND CONSTRAINT_NAME = 'fk_discussion_reply'`);
  if (!replyKeys.length) {
    try {
      await database.query(`ALTER TABLE discussion_comments ADD CONSTRAINT fk_discussion_reply
        FOREIGN KEY (reply_to_id) REFERENCES discussion_comments(id) ON DELETE SET NULL`);
    } catch (error) {
      if (error.code !== 'ER_FK_DUP_NAME') throw error;
    }
  }
}

async function seedCatalog(database) {
  const stories = expansionOnly ? EXPANDED_CATALOG : [...linkedStories, ...MOCK_STORIES, ...EXPANDED_CATALOG];
  return withTransaction(database, async (connection) => {
    let inserted = 0;
    const [[{ nextOrder }]] = expansionOnly
      ? await connection.query('SELECT COALESCE(MAX(display_order) + 1, 0) AS nextOrder FROM stories')
      : [[{ nextOrder: 0 }]];
    for (const [index, story] of stories.entries()) {
      try {
        await connection.execute(
          `INSERT INTO stories
            (id, title, author, format, status, description, cover_gradient, genres, chapters,
             rating, is_new, is_trending, display_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [story.id, story.title, story.author, story.format, story.status, story.description ?? null,
            story.coverGradient, JSON.stringify(story.genres), story.chapters, story.rating ?? null,
            Boolean(story.isNew), Boolean(story.isTrending), Number(nextOrder) + index]
        );
      } catch (error) {
        if (error.code !== 'ER_DUP_ENTRY') throw error;
        // Sources for existing stories may have been edited or removed in the admin form.
        continue;
      }
      inserted += 1;
      for (const [provider, url] of story.sources ?? []) {
        if (!isReadingUrl(url)) throw new Error(`Invalid reading link for ${story.id}`);
        await connection.execute(
          'INSERT INTO reading_sources (story_id, provider, url) VALUES (?, ?, ?)',
          [story.id, provider, url]
        );
      }
    }
    for (const { id, alternateTitles } of expansionOnly ? [] : linkedStories) {
      if (!alternateTitles) continue;
      await connection.execute('UPDATE stories SET alternate_titles = ? WHERE id = ? AND alternate_titles IS NULL',
        [JSON.stringify(alternateTitles), id]);
    }
    return inserted;
  });
}

const database = createDatabase();
try {
  if (!expansionOnly) await migrateSchema(database);
  if (schemaOnly) console.log('MangaVerse schema is ready. Catalog seeding skipped.');
  else console.log(`MangaVerse catalog is ready. Added ${await seedCatalog(database)} stories.`);
} finally {
  await database.end();
}
