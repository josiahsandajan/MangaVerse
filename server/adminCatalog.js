import { FORMAT_LABELS } from '../src/data/mockStories.js';
import { isReadingUrl, readFreeReadingSource } from './catalog.js';
import { withTransaction } from './db.js';

const STATUSES = new Set(['ongoing', 'completed', 'hiatus']);
const DEFAULT_COVER = 'linear-gradient(145deg, #222244, #3f3d75 55%, #6356a0)';
const MANUAL_STORY_ORDER = 1000;
const INVALID_EDITION_GROUP = 'Use up to 80 lowercase letters, numbers, and single hyphens for the edition group.';

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function titleSlug(title) {
  return title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '');
}

function validEditionGroup(group, validStoryId) {
  return group === undefined || (typeof group === 'string' && (group.trim() === '' || validStoryId(group.trim())));
}

async function saveEditionGroup(connection, id, group) {
  if (group === undefined) return;
  const key = group.trim();
  if (key) {
    await connection.execute(
      `INSERT INTO story_edition_members (story_id, group_key) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE group_key = ?`, [id, key, key]
    );
  } else {
    await connection.execute('DELETE FROM story_edition_members WHERE story_id = ?', [id]);
  }
}

function readStoryDetails(fields) {
  const title = text(fields.title);
  const author = text(fields.author);
  const description = text(fields.description);
  const { format, status, chapters = null, genres = [], alternateTitles } = fields;
  let coverUrl;

  if (fields.coverUrl !== undefined) {
    if (typeof fields.coverUrl !== 'string') return { error: 'Enter an HTTPS cover image URL or leave it blank.' };
    const value = fields.coverUrl.trim();
    if (value && !isReadingUrl(value)) return { error: 'Enter an HTTPS cover image URL or leave it blank.' };
    coverUrl = value ? new URL(value).href : null;
    if (coverUrl?.length > 1024) return { error: 'Keep the cover image URL to 1,024 characters or fewer.' };
  }

  if (!title || title.length > 180 || !author || author.length > 120) {
    return { error: 'Enter a title up to 180 characters and an author up to 120 characters.' };
  }
  if (typeof format !== 'string' || !Object.hasOwn(FORMAT_LABELS, format) || !STATUSES.has(status)) {
    return { error: 'Choose a valid format and publication status.' };
  }
  if (description.length > 3000) {
    return { error: 'Keep the synopsis to 3,000 characters or fewer.' };
  }
  if (chapters !== null && (!Number.isInteger(chapters) || chapters < 0 || chapters > 4294967295)) {
    return { error: 'Enter a whole chapter count from 0 to 4,294,967,295 or leave it blank.' };
  }
  if (!Array.isArray(genres) || genres.length > 10 || genres.some((genre) => !text(genre) || text(genre).length > 40)) {
    return { error: 'Enter up to 10 genres with 40 characters or fewer per genre.' };
  }
  if (alternateTitles !== undefined && (!Array.isArray(alternateTitles) || alternateTitles.length > 10 ||
    alternateTitles.some((value) => !text(value) || text(value).length > 180))) {
    return { error: 'Enter up to 10 alternate titles with 180 characters or fewer per title.' };
  }
  return {
    title, author, format, status, chapters, coverUrl,
    alternateTitles: alternateTitles === undefined ? null : JSON.stringify([...new Set(alternateTitles.map(text))]),
    description: description || null,
    genres: JSON.stringify([...new Set(genres.map(text))]),
  };
}

export function createStory(database, validStoryId) {
  return async (request, response) => {
    const fields = request.body ?? {};
    const { title, author, format, status, description, genres, chapters, coverUrl, alternateTitles, error } = readStoryDetails(fields);
    if (error) return response.status(400).json({ error });

    const id = text(fields.slug) || titleSlug(title);
    if (!validStoryId(id)) {
      return response.status(400).json({ error: 'Enter a URL slug up to 80 characters using lowercase letters, numbers, and single hyphens.' });
    }
    const { editionGroup } = fields;
    if (!validEditionGroup(editionGroup, validStoryId)) return response.status(400).json({ error: INVALID_EDITION_GROUP });
    const source = text(fields.provider) || text(fields.sourceUrl) ? readFreeReadingSource(fields) : null;
    if (source?.error) return response.status(400).json({ error: source.error });

    try {
      await withTransaction(database, async (connection) => {
        await connection.execute(
          `INSERT INTO stories (id, title, author, format, status, description, cover_gradient, cover_url, genres, chapters, display_order, alternate_titles)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, title, author, format, status, description, DEFAULT_COVER, coverUrl ?? null, genres, chapters, MANUAL_STORY_ORDER, alternateTitles]
        );
        if (source) {
          await connection.execute('INSERT INTO reading_sources (story_id, provider, url) VALUES (?, ?, ?)',
            [id, source.provider, source.url]);
        }
        await saveEditionGroup(connection, id, editionGroup);
      });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return response.status(409).json({ error: 'A story already uses that URL slug. Enter a different slug.' });
      }
      throw error;
    }
    response.status(201).location(`/api/stories/${id}`).json({ id });
  };
}

export function updateStory(database, validStoryId) {
  return async (request, response) => {
    const { id } = request.params;
    if (!validStoryId(id)) return response.status(404).json({ error: 'Story not found.' });

    const fields = request.body ?? {};
    const { title, author, format, status, description, genres, chapters, coverUrl, alternateTitles, error } = readStoryDetails(fields);
    if (error) return response.status(400).json({ error });
    const { editionGroup } = fields;
    if (!validEditionGroup(editionGroup, validStoryId)) return response.status(400).json({ error: INVALID_EDITION_GROUP });

    const found = await withTransaction(database, async (connection) => {
      const [result] = await connection.execute(
        `UPDATE stories SET title = ?, author = ?, format = ?, status = ?, description = ?, genres = ?, chapters = ?,
          cover_url = IF(?, ?, cover_url), alternate_titles = COALESCE(?, alternate_titles)
         WHERE id = ?`,
        [title, author, format, status, description, genres, chapters, coverUrl !== undefined, coverUrl ?? null, alternateTitles, id]
      );
      if (!result.affectedRows) {
        const [[story]] = await connection.execute('SELECT id FROM stories WHERE id = ? FOR UPDATE', [id]);
        if (!story) return false;
      }
      await saveEditionGroup(connection, id, editionGroup);
      return true;
    });
    if (!found) return response.status(404).json({ error: 'Story not found.' });
    response.status(204).end();
  };
}
