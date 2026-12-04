import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createApp } from '../server/app.js';
import { grantAdmin } from '../server/adminAccounts.js';
import { createDatabase } from '../server/db.js';
import { emailCodeSecret } from '../server/accountCodes.js';
import { createResetEmailSender } from '../server/resetEmail.js';
import { getLinkedChapters, getResumeChapter, STARTER_READING_SOURCES } from '../src/data/chapterLinks.js';
import { isReadingComplete, isReadingInProgress, matchesCatalogSearch } from '../src/data/catalog.js';
import { createCsv } from '../src/data/csv.js';

const tables = [
  'users', 'sessions', 'password_reset_tokens', 'account_email_codes', 'stories', 'story_edition_members', 'reading_sources',
  'reading_progress', 'reading_history', 'reading_lists', 'reading_list_items',
  'user_profiles', 'user_follows', 'follow_notifications',
  'story_reviews', 'discussion_comments', 'discussion_comment_votes', 'reader_reports',
];

async function createFixtures(connection) {
  const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8');
  const statements = schema.split(';').map((statement) => statement.trim());
  for (const table of tables) {
    const ddl = statements.find((statement) => statement.startsWith(`CREATE TABLE IF NOT EXISTS ${table} (`));
    assert.ok(ddl, `Missing schema for ${table}.`);
    // These tables shadow the real ones for this connection and disappear at disconnect.
    const temporary = ddl.replace('CREATE TABLE IF NOT EXISTS', 'CREATE TEMPORARY TABLE')
      .split(/\r?\n/).filter((line) => !/^\s*(?:CONSTRAINT\s+\w+\s+)?FOREIGN KEY/.test(line)).join('\n')
      .replace(/,\s*\) ENGINE=/, '\n) ENGINE=');
    await connection.query(temporary);
  }
}

async function runChecks(base, connection, resetEmails) {
  assert.equal(createCsv(['Title', 'Place'], [['Café, "月"\nVol. 2', 3], [' =Title', null]]),
    '\uFEFF"Title","Place"\r\n"Café, ""月""\nVol. 2","3"\r\n"\t =Title",""\r\n');
  for (const text of ['+title', '-title', '@title', '\t=title', '\uFF1Dtitle']) {
    assert.equal(createCsv(['Title'], [[text]]), '\uFEFF"Title"\r\n"\t' + text + '"\r\n');
  }
  for (const storyId of ['tower-of-god', 'omniscient-reader']) {
    const [provider, listing] = STARTER_READING_SOURCES.get(storyId);
    const url = new URL(listing);
    const titleNumber = url.searchParams.get('title_no');
    assert.deepEqual(getLinkedChapters(storyId, [{ provider, url: `${listing}&ref=preview` }]).map(({ number }) => number), [1, 2]);
    assert.deepEqual(getLinkedChapters(storyId, [{ provider, url: url.origin + url.pathname }]), []);
    assert.deepEqual(getLinkedChapters(storyId, [{ provider, url: `${listing}&title_no=999` }]), []);
    url.searchParams.set('title_no', titleNumber === '95' ? '2154' : '95');
    assert.deepEqual(getLinkedChapters(storyId, [{ provider, url: url.href }]), []);
  }
  let cookie;
  const lastCode = (email, purpose) => resetEmails.findLast((entry) => entry.email === email && entry.purpose === purpose)?.code;

  async function request(path, expectedStatus, { method = 'GET', body } = {}) {
    const headers = { 'X-MangaVerse-Request': '1' };
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${base}/api${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, expectedStatus, `${method} ${path}: ${await response.clone().text()}`);
    const session = response.headers.get('set-cookie');
    if (session) cookie = session.split(';', 1)[0];
    return response.status === 204 ? null : response.json();
  }

  await request('/health', 200);
  const unmarkedMutation = await fetch(`${base}/api/auth/logout`, { method: 'POST', signal: AbortSignal.timeout(10000) });
  assert.equal(unmarkedMutation.status, 403);
  assert.deepEqual(await request('/stories', 200), { stories: [] });
  await request('/library', 401);
  await request('/auth/account', 401);
  await request('/auth/account/email', 401, { method: 'PUT', body: {} });
  await request('/library/history/export', 401);
  await request('/library/history/entries', 401, { method: 'DELETE' });
  await request('/notifications/unread-count', 401);
  await request('/notifications/1/read', 401, { method: 'PUT' });
  const credentials = { email: 'smoke@example.invalid', password: 'Smoke-only-test-password' };
  const { user } = await request('/auth/register', 201, {
    method: 'POST', body: { username: 'SmokeReader', ...credentials },
  });
  assert.equal(user.role, 'reader');
  assert.equal(user.verificationSent, true);
  const verifyEmail = (code, status) => request('/auth/account/verification/verify', status, { method: 'POST', body: { code } });
  const registrationCode = lastCode(credentials.email, 'email-verification');
  assert.match(registrationCode, /^\d{6}$/);
  assert.equal((await request('/auth/account', 200)).emailVerified, false);
  await request('/auth/account/verification/code', 429, { method: 'POST' });
  await connection.execute("UPDATE account_email_codes SET requested_at = '2000-01-01' WHERE user_id = ? AND purpose = 'email-verification'", [user.id]);
  await request('/auth/account/verification/code', 202, { method: 'POST' });
  const verificationCode = lastCode(credentials.email, 'email-verification');
  await verifyEmail(verificationCode === '000000' ? '000001' : '000000', 400);
  await verifyEmail(verificationCode, 200);
  await verifyEmail(verificationCode, 400);
  assert.equal((await request('/auth/account', 200)).emailVerified, true);
  await request('/auth/register', 409, { method: 'POST', body: { username: 'SmokeReader', ...credentials } });
  await request('/auth/logout', 204, { method: 'POST' });
  assert.equal((await request('/auth/session', 200)).user, null);
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  assert.equal((await request('/auth/session', 200)).user.username, 'SmokeReader');
  assert.deepEqual(await request('/auth/account', 200), { email: credentials.email, emailVerified: true, emailAvailable: true });
  assert.equal(Object.hasOwn((await request('/auth/session', 200)).user, 'email'), false);
  const emailChange = { email: 'updated-smoke@example.invalid', currentPassword: credentials.password };
  await request('/auth/account/email', 403, { method: 'PUT', body: { ...emailChange, currentPassword: 'Incorrect password' } });
  await request('/auth/account/email', 200, { method: 'PUT', body: emailChange });
  await request('/auth/login', 401, { method: 'POST', body: credentials });
  credentials.email = emailChange.email;
  assert.equal((await request('/auth/account', 200)).emailVerified, false);

  const earlierCookie = cookie;
  cookie = undefined;
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  assert.deepEqual(await request('/auth/account/sign-out-others', 200, {
    method: 'POST', body: { currentPassword: credentials.password },
  }), { signedOut: 1 });
  const activeCookie = cookie;
  cookie = earlierCookie;
  assert.equal((await request('/auth/session', 200)).user, null);
  cookie = activeCookie;

  const password = 'Updated-smoke-test-password';
  await request('/auth/account/password', 400, { method: 'PUT', body: { currentPassword: credentials.password, password } });
  await request('/auth/account/password/code', 403, { method: 'POST', body: { currentPassword: 'Incorrect password' } });
  await request('/auth/account/password/code', 202, { method: 'POST', body: { currentPassword: credentials.password } });
  const changeCode = lastCode(credentials.email, 'password-change');
  cookie = undefined;
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  const otherCookie = cookie;
  await request('/auth/account/password/verify', 400, { method: 'POST', body: { code: changeCode } });
  cookie = activeCookie;
  const { grant: passwordGrant } = await request('/auth/account/password/verify', 200, { method: 'POST', body: { code: changeCode } });
  await request('/auth/account/password', 200, { method: 'PUT', body: { grant: passwordGrant, password } });
  const rotatedCookie = cookie;
  assert.notEqual(rotatedCookie, activeCookie);
  cookie = activeCookie;
  assert.equal((await request('/auth/session', 200)).user, null);
  cookie = otherCookie;
  assert.equal((await request('/auth/session', 200)).user, null);
  cookie = rotatedCookie;
  await request('/auth/login', 401, { method: 'POST', body: credentials });
  credentials.password = password;
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  console.log('Passed private account settings, credential changes, and session revocation checks.');
  await request('/admin/stories', 403, { method: 'POST', body: {} });
  console.log('Passed public catalog, registration, sign-in, and reader access checks.');

  assert.equal(await grantAdmin(connection, 'UnregisteredReader'), 'missing');
  assert.equal(await grantAdmin(connection, user.username), 'granted');
  assert.equal(await grantAdmin(connection, user.username), 'already-admin');
  assert.equal((await request('/auth/session', 200)).user.role, 'admin');
  const story = { title: 'Smoke Test Story', author: 'Smoke Author', format: 'manga', status: 'ongoing', genres: ['Fantasy'], chapters: 10 };
  const coverUrl = 'https://example.invalid/cover.webp';
  const alternateTitles = ["The Reader's Test", 'Épreuve'];
  const { id } = await request('/admin/stories', 201, { method: 'POST', body: { ...story, coverUrl, alternateTitles } });
  const storyPath = `/stories/${id}`;
  const adminStoryPath = `/admin/stories/${id}`;
  assert.equal((await request(storyPath, 200)).story.coverUrl, coverUrl);
  const catalogStory = (await request('/stories', 200)).stories.find((entry) => entry.id === id);
  assert.equal(catalogStory.coverUrl, coverUrl);
  assert.deepEqual(catalogStory.alternateTitles, alternateTitles);
  for (const query of ['Reader’s Test', 'epreuve', story.title, story.author, 'Fantasy']) {
    assert.ok(matchesCatalogSearch(catalogStory, query), `Catalog search should match ${query}.`);
  }
  await request(adminStoryPath, 400, { method: 'PUT', body: { ...story, coverUrl: 'http://example.invalid/cover.png' } });
  await request(adminStoryPath, 204, { method: 'PUT', body: story });
  const preservedStory = (await request(storyPath, 200)).story;
  assert.equal(preservedStory.coverUrl, coverUrl, 'An update without a cover must preserve the existing URL.');
  assert.deepEqual(preservedStory.alternateTitles, alternateTitles, 'An update without aliases must preserve the existing names.');
  await request(adminStoryPath, 400, { method: 'PUT', body: { ...story, alternateTitles: [null] } });
  await request(adminStoryPath, 204, { method: 'PUT', body: { ...story, alternateTitles: [] } });
  assert.ok(!matchesCatalogSearch((await request(storyPath, 200)).story, 'Reader’s Test'));
  const newCoverUrl = 'https://example.invalid/new-cover.jpg';
  await request(adminStoryPath, 204, { method: 'PUT', body: { ...story, coverUrl: newCoverUrl } });
  assert.equal((await request(storyPath, 200)).story.coverUrl, newCoverUrl);
  await request(adminStoryPath, 204, { method: 'PUT', body: { ...story, coverUrl: '' } });
  assert.equal((await request(storyPath, 200)).story.coverUrl, null);
  const sourcePath = `/admin/stories/${id}/sources`;
  const sourceInput = { provider: 'Smoke Publisher', sourceUrl: 'https://example.invalid/read', freeSource: true };
  await request(sourcePath, 400, { method: 'POST', body: { ...sourceInput, freeSource: false } });
  const { source } = await request(sourcePath, 201, { method: 'POST', body: sourceInput });
  await request(sourcePath, 409, { method: 'POST', body: sourceInput });
  const editedSource = { ...sourceInput, sourceUrl: 'https://example.invalid/updated' };
  await request(`${sourcePath}/${source.id}`, 204, { method: 'PUT', body: editedSource });
  assert.equal((await request(storyPath, 200)).story.sources[0].url, editedSource.sourceUrl);
  await request(`${sourcePath}/${source.id}`, 204, { method: 'DELETE' });
  assert.deepEqual((await request(storyPath, 200)).story.sources, []);
  console.log('Passed admin publishing, cover image URLs, and free reading source checks.');

  const [provider, sourceUrl] = STARTER_READING_SOURCES.get('mother-of-learning');
  const chapterSource = { provider, sourceUrl, freeSource: true };
  const { id: chapterStoryId } = await request('/admin/stories', 201, {
    method: 'POST',
    body: { ...story, title: 'Mother of Learning', format: 'web-novel', status: 'completed', chapters: null, ...chapterSource },
  });
  const chapterPath = `/library/${chapterStoryId}`;
  const chapterSourcesPath = `/admin/stories/${chapterStoryId}/sources`;
  const { sources: [chapterListing] } = await request(chapterSourcesPath, 200);
  const chapterListingPath = `${chapterSourcesPath}/${chapterListing.id}`;
  await request(chapterListingPath, 204, {
    method: 'PUT', body: { ...chapterSource, sourceUrl: 'https://www.royalroad.com/fiction/99999/another-story' },
  });
  await request(`${chapterPath}/open`, 404, { method: 'POST', body: { chapter: 1 } });
  await request(chapterListingPath, 204, {
    method: 'PUT', body: { ...chapterSource, sourceUrl: `${sourceUrl}/?ref=preview` },
  });
  for (const chapter of [3, 1, 1]) {
    await request(`${chapterPath}/open`, 204, { method: 'POST', body: { chapter } });
  }
  assert.equal((await request(chapterPath, 200)).chapter, 3, 'Reopening an older chapter must preserve progress.');
  const localTime = '2026-01-02 00:15:16.789';
  const expectedUtc = '2026-01-01T16:15:16.789Z';
  await connection.execute('UPDATE reading_history SET opened_at = ? WHERE user_id = ? AND story_id = ? AND chapter = 1',
    [localTime, user.id, chapterStoryId]);
  const { entries } = await request('/library/history/recent', 200);
  assert.equal(entries.find((entry) => entry.chapter === 1).openedAt, expectedUtc);
  const exportedHistory = await request('/library/history/export', 200);
  assert.equal(exportedHistory.entries.find((entry) => entry.chapter === 1).openedAt, expectedUtc);
  assert.deepEqual(entries.map(({ chapter }) => chapter).sort(), [1, 3]);
  assert.equal((await request(chapterPath, 200)).confirmedChapter, 0, 'Opening a link cannot confirm it was read.');
  const knownTotal = { status: 'completed', chapters: 3 };
  assert.equal(isReadingComplete(knownTotal, 3, null, 0), false);
  assert.equal(isReadingComplete(knownTotal, 3, null, null), true, 'Older library records retain inferred completion.');
  const royalRoadChapters = getLinkedChapters(chapterStoryId, [{ provider, url: sourceUrl }]);
  assert.equal(getResumeChapter(royalRoadChapters, 1, 0)?.number, 1, 'Return to the opened chapter until it is confirmed.');
  assert.equal(getResumeChapter(royalRoadChapters, 1, 1)?.number, 2, 'Offer the next chapter after confirmation.');
  assert.equal(getResumeChapter(royalRoadChapters, 1, null)?.number, 2, 'Preserve the next link for older saved progress.');
  assert.equal(getResumeChapter(royalRoadChapters, 0, 0), null, 'Read-later entries have no resume chapter.');
  assert.equal(getResumeChapter(royalRoadChapters, 3, 3), null, 'An unlinked next chapter is never guessed.');
  // A saved place from before confirmed_chapter existed counts as previously read.
  await connection.execute(
    'UPDATE reading_progress SET chapter = 1, confirmed_chapter = NULL WHERE user_id = ? AND story_id = ?',
    [user.id, chapterStoryId]
  );
  await request(`${chapterPath}/open`, 204, { method: 'POST', body: { chapter: 2 } });
  assert.deepEqual(await request(chapterPath, 200), { chapter: 2, confirmedChapter: 1, completed: null, shelfOverride: null });
  await request(chapterPath, 200, { method: 'PUT', body: { chapter: 1 } });
  await request(`${chapterPath}/open`, 204, { method: 'POST', body: { chapter: 3 } });
  await request(`${chapterPath}/completion`, 204, { method: 'PUT', body: { completed: true } });
  assert.deepEqual(await request(chapterPath, 200), { chapter: 3, confirmedChapter: 1, completed: true, shelfOverride: null });
  const completedStory = (await request('/library', 200)).stories.find((entry) => entry.id === chapterStoryId);
  assert.equal(completedStory.completed, true);
  assert.equal(completedStory.confirmedChapter, 1);
  assert.equal(completedStory.readingProvider, provider);
  assert.equal(isReadingInProgress(completedStory), false);
  await request(`${chapterPath}/completion`, 204, { method: 'PUT', body: { completed: false } });
  assert.deepEqual(await request(chapterPath, 200), { chapter: 3, confirmedChapter: 1, completed: false, shelfOverride: null });
  const changeShelf = (path, shelfOverride, status = 200) => request(`${path}/shelf`, status, { method: 'PUT', body: { shelfOverride } });
  await changeShelf('/library/unsaved-test', 'on-hold', 404);
  await changeShelf(chapterPath, 'unknown', 400);
  for (const shelfOverride of ['on-hold', 'dropped']) {
    assert.deepEqual(await changeShelf(chapterPath, shelfOverride), { shelfOverride });
    assert.deepEqual(await request(chapterPath, 200), { chapter: 3, confirmedChapter: 1, completed: false, shelfOverride });
    const entry = (await request('/library', 200)).stories.find((story) => story.id === chapterStoryId);
    assert.equal(entry.shelfOverride, shelfOverride);
    assert.equal(isReadingInProgress(entry), false);
  }
  await changeShelf(chapterPath, null);
  const resumed = (await request('/library', 200)).stories.find((story) => story.id === chapterStoryId);
  assert.equal(isReadingInProgress(resumed), true);
  assert.equal((await request('/library', 200)).stories.find(isReadingInProgress).id, chapterStoryId);
  await request(`/library/${id}/completion`, 400, { method: 'PUT', body: { completed: true } });

  await request(`/library/${id}`, 200, { method: 'PUT', body: { chapter: 3 } });
  assert.equal((await request(`/library/${id}`, 200)).chapter, 3);
  assert.equal((await request('/library', 200)).stories.find((entry) => entry.id === id).readingProvider, null);
  const { list } = await request('/lists', 201, { method: 'POST', body: { name: 'Weekend reads' } });
  const listPath = `/lists/${list.id}`;
  await request(`${listPath}/stories/${id}`, 204, { method: 'PUT' });
  assert.deepEqual((await request(listPath, 200)).stories, [{ id, title: story.title, author: story.author, format: story.format }]);

  const olderHistory = Array.from({ length: 500 }, (_, i) => [user.id, chapterStoryId, i + 100]);
  olderHistory.push([user.id, id, 1]);
  await connection.query('INSERT INTO reading_history (user_id, story_id, chapter) VALUES ?', [olderHistory]);
  assert.equal((await request('/library/history/recent', 200)).entries.length, 20);
  await request('/library/history/export?after=invalid', 400);
  const firstHistoryPage = await request('/library/history/export', 200);
  assert.equal(firstHistoryPage.readerId, user.id);
  assert.ok(firstHistoryPage.nextCursor);
  // Reopening a chapter must not move it to a different export page.
  await request(`${chapterPath}/open`, 204, { method: 'POST', body: { chapter: 1 } });
  const lastHistoryPage = await request('/library/history/export?after=' + encodeURIComponent(firstHistoryPage.nextCursor), 200);
  assert.equal(lastHistoryPage.nextCursor, null);
  const historyKeys = [...firstHistoryPage.entries, ...lastHistoryPage.entries].map((entry) => entry.storyId + ':' + entry.chapter);
  const expectedKeys = [...olderHistory, ...[1, 2, 3].map((chapter) => [user.id, chapterStoryId, chapter])]
    .map(([, storyId, chapter]) => storyId + ':' + chapter);
  assert.deepEqual(historyKeys.sort(), expectedKeys.sort());
  const clearHistory = { method: 'DELETE', body: { readerId: user.id } };
  const savedBeforeClearing = await request('/library', 200);
  await request('/library/history/entries', 204, clearHistory);
  await request('/library/history/entries', 204, clearHistory);
  assert.deepEqual((await request('/library/history/export', 200)).entries, []);
  assert.deepEqual(await request('/library', 200), savedBeforeClearing);
  assert.equal((await request(listPath, 200)).stories.length, 1);
  await request(`${chapterPath}/open`, 204, { method: 'POST', body: { chapter: 1 } });
  assert.equal((await request('/library/history/recent', 200)).entries.length, 1);
  await request('/auth/logout', 204, { method: 'POST' });
  const visitorCredentials = { email: 'visitor@example.invalid', password: credentials.password };
  const { user: visitor } = await request('/auth/register', 201, {
    method: 'POST', body: { username: 'SmokeVisitor', ...visitorCredentials },
  });
  assert.equal((await request(`/library/${id}`, 200)).chapter, null);
  assert.deepEqual((await request('/library/history/recent', 200)).entries, []);
  assert.deepEqual(await request('/library/history/export', 200), { readerId: visitor.id, entries: [], nextCursor: null });
  await request('/library/history/entries', 409, clearHistory);
  await request('/library/history/entries', 204, { method: 'DELETE', body: { readerId: visitor.id } });
  const [[remaining]] = await connection.execute('SELECT COUNT(*) AS total FROM reading_history WHERE user_id = ?', [user.id]);
  assert.equal(remaining.total, 1);
  assert.deepEqual((await request('/library/history/export?after=' + encodeURIComponent(firstHistoryPage.nextCursor), 200)).entries, []);
  await request(listPath, 404);
  await request(listPath, 404, { method: 'PATCH', body: { name: 'Another name' } });
  await request(listPath, 404, { method: 'DELETE' });
  console.log('Passed automatic and manual progress, private history, and custom list checks.');

  const reviewPath = `${storyPath}/reviews`;
  const discussionPath = `/stories/${chapterStoryId}/discussions/1`;
  assert.deepEqual(await request(discussionPath, 200), { comments: [], nextCursor: null });
  await request(reviewPath, 204, {
    method: 'PUT', body: { rating: 4, body: 'A spoiler review.', containsSpoilers: true },
  });
  const { id: commentId } = await request(discussionPath, 201, {
    method: 'POST', body: { body: 'A chapter spoiler.', containsSpoilers: true },
  });
  await connection.execute('UPDATE discussion_comments SET created_at = ? WHERE id = ?', [localTime, commentId]);
  assert.equal((await request(discussionPath, 200)).comments[0].createdAt, expectedUtc);
  const votePath = `${discussionPath}/${commentId}/vote`;
  await request(votePath, 403, { method: 'PUT' });
  await request('/admin/moderation', 403);
  await request('/admin/moderation/reports', 403);
  const sourceReport = { kind: 'source', storyId: chapterStoryId, targetId: chapterListing.id, reason: 'broken-link' };
  await request('/reports', 400, { method: 'POST', body: { ...sourceReport, reason: 'spoiler' } });
  await request('/reports', 404, { method: 'POST', body: { ...sourceReport, storyId: id } });
  await request('/reports', 204, { method: 'POST', body: sourceReport });
  await request('/reports', 204, { method: 'POST', body: sourceReport });

  const followPath = '/profiles/SmokeReader/follow';
  assert.equal((await request(followPath, 200, { method: 'PUT' })).isFollowing, true);
  await request(followPath, 200, { method: 'PUT' });
  assert.deepEqual(await request('/notifications', 200), { notifications: [], unreadCount: 0, nextCursor: null });
  assert.deepEqual(await request('/notifications/unread-count', 200), { unreadCount: 0 });
  await request('/auth/logout', 204, { method: 'POST' });
  await request('/auth/register', 201, {
    method: 'POST', body: { username: 'SecondFollower', email: 'follower@example.invalid', password: credentials.password },
  });
  await request('/reports', 204, {
    method: 'POST', body: { kind: 'comment', storyId: chapterStoryId, targetId: commentId, reason: 'spoiler' },
  });
  await request('/reports', 204, {
    method: 'POST', body: { kind: 'review', storyId: id, targetId: visitor.id, reason: 'spam' },
  });
  await request(followPath, 200, { method: 'PUT' });
  await request('/auth/logout', 204, { method: 'POST' });
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  const inbox = await request('/notifications', 200);
  assert.equal(inbox.unreadCount, 2);
  assert.deepEqual(await request('/notifications/unread-count', 200), { unreadCount: 2 });
  assert.deepEqual(inbox.notifications.map(({ username, isRead }) => [username, isRead]),
    [['SecondFollower', false], ['SmokeVisitor', false]]);
  const readPath = `/notifications/${inbox.notifications[0].id}/read`;
  await request('/auth/logout', 204, { method: 'POST' });
  await request('/auth/login', 200, { method: 'POST', body: visitorCredentials });
  await request(readPath, 404, { method: 'PUT' });
  await request('/auth/logout', 204, { method: 'POST' });
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  assert.deepEqual(await request('/notifications/unread-count', 200), { unreadCount: 2 });
  await request(readPath, 204, { method: 'PUT' });
  await request(readPath, 204, { method: 'PUT' });
  const partiallyRead = await request('/notifications', 200);
  assert.equal(partiallyRead.unreadCount, 1);
  assert.deepEqual(partiallyRead.notifications.map(({ isRead }) => isRead), [true, false]);
  await request('/notifications/read', 204, { method: 'PUT' });
  const readInbox = await request('/notifications', 200);
  assert.equal(readInbox.unreadCount, 0);
  assert.deepEqual(await request('/notifications/unread-count', 200), { unreadCount: 0 });
  assert.ok(readInbox.notifications.every(({ isRead }) => isRead));
  console.log('Passed following, notification deduplication, individual and bulk read, and recipient privacy checks.');

  const { reviews } = await request(reviewPath, 200);
  assert.equal(reviews[0].username, visitor.username);
  assert.equal(reviews[0].containsSpoilers, true);
  assert.equal(reviews[0].rating, 4);
  for (const method of ['PUT', 'PUT', 'DELETE']) {
    const cast = method === 'PUT';
    const vote = await request(votePath, 200, { method });
    assert.equal(vote.helpfulCount, cast ? 1 : 0);
    assert.equal(vote.viewerVoted, cast);
    const { comments: [comment] } = await request(discussionPath, 200);
    assert.equal(comment.id, commentId);
    assert.equal(comment.helpfulCount, cast ? 1 : 0);
    assert.equal(comment.viewerVoted, cast);
  }
  const { entries: comments } = await request('/admin/moderation?type=comments', 200);
  assert.equal(comments[0].id, commentId);
  assert.equal(comments[0].chapter, 1);
  assert.equal(comments[0].containsSpoilers, true);
  const { entries: reviewQueue } = await request('/admin/moderation?type=reviews', 200);
  assert.equal(reviewQueue[0].userId, visitor.id);
  const reportPath = '/admin/moderation/reports';
  const { entries: reports } = await request(reportPath, 200);
  assert.deepEqual(reports.map(({ kind, reason }) => [kind, reason]),
    [['review', 'spam'], ['comment', 'spoiler'], ['source', 'broken-link']]);
  assert.equal(reports[0].body, 'A spoiler review.');
  assert.equal(reports[1].body, 'A chapter spoiler.');
  assert.equal(reports[2].url, `${sourceUrl}/?ref=preview`);
  assert.ok(reports.every((entry) => !Object.hasOwn(entry, 'userId')));
  await request(`${reportPath}/${reports[0].id}`, 204, { method: 'PUT' });
  assert.deepEqual((await request(reportPath, 200)).entries.map(({ id }) => id), reports.slice(1).map(({ id }) => id));
  const sourceReportId = reports[2].id;
  await request(`${reportPath}/${sourceReportId}`, 204, { method: 'PUT' });
  await request('/auth/logout', 204, { method: 'POST' });
  await request('/auth/login', 200, { method: 'POST', body: visitorCredentials });
  await request('/reports', 204, { method: 'POST', body: sourceReport });
  await request('/reports', 204, { method: 'POST', body: sourceReport });
  await request('/auth/logout', 204, { method: 'POST' });
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  assert.deepEqual((await request(reportPath, 200)).entries.map(({ id }) => id), [sourceReportId, reports[1].id],
    'Reporting a broken link again after closure reopens it once at the top of the queue.');
  await request(`/admin/moderation/comments/${commentId}`, 204, { method: 'DELETE' });
  assert.deepEqual(await request(discussionPath, 200), { comments: [], nextCursor: null });
  await request(`/admin/moderation/reviews/${id}/${visitor.id}`, 204, { method: 'DELETE' });
  assert.deepEqual((await request(reviewPath, 200)).reviews, []);
  assert.deepEqual((await request('/admin/moderation?type=comments', 200)).entries, []);
  console.log('Passed spoiler reviews, chapter comments, helpful votes, and moderation checks.');

  for (let index = 0; index < 20; index += 1) {
    const username = `PagingReader${String(index).padStart(2, '0')}`;
    const [fixture] = await connection.execute('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, `${username}@example.invalid`, 'fixture-only']);
    await connection.execute('INSERT INTO user_follows (follower_id, followed_id) VALUES (?, ?)', [fixture.insertId, user.id]);
  }
  await request('/auth/logout', 204, { method: 'POST' });
  const followers = '/profiles/SmokeReader/connections/followers';
  const firstPage = await request(followers, 200);
  assert.equal(firstPage.readers.length, 20);
  assert.equal(firstPage.nextCursor, 'PagingReader19');
  assert.deepEqual(await request(`${followers}?after=${firstPage.nextCursor}`, 200), {
    readers: [{ username: 'SecondFollower', isAdmin: false }, { username: 'SmokeVisitor', isAdmin: false }], nextCursor: null,
  });
  assert.deepEqual(await request('/profiles/SmokeVisitor/connections/following', 200), {
    readers: [{ username: 'SmokeReader', isAdmin: true }], nextCursor: null,
  });
  assert.deepEqual(await request('/profiles/SmokeVisitor/connections/followers', 200), { readers: [], nextCursor: null });
  await request(`${followers}?after=bad%20cursor`, 400);
  await request('/profiles/UnknownReader/connections/followers', 404);
  console.log('Passed public profile connections, pagination, and validation checks.');

  await request('/auth/login', 200, { method: 'POST', body: credentials });
  const postComment = (path, body, status) => request(path, status, { method: 'POST', body });
  const { id: parentId } = await postComment(discussionPath, { body: 'Parent comment', containsSpoilers: true }, 201);
  const reply = { body: 'Reply text', containsSpoilers: false, replyTo: parentId };
  await postComment(`/stories/${chapterStoryId}/discussions/0`, reply, 404);
  const { id: replyId } = await postComment(discussionPath, reply, 201);
  const savedReply = (await request(discussionPath, 200)).comments.find(({ id }) => id === replyId);
  assert.equal(savedReply.replyTo, parentId);
  assert.equal(savedReply.replyToUsername, 'SmokeReader');
  assert.equal(savedReply.containsSpoilers, false);
  console.log('Passed direct replies, same-discussion validation, and reply context.');

  for (let index = 0; index < 31; index += 1) {
    const username = `InboxReader${index}`;
    const [actor] = await connection.execute('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, `${username}@example.invalid`, 'fixture-only']);
    await connection.execute('INSERT INTO follow_notifications (recipient_id, actor_id) VALUES (?, ?)', [user.id, actor.insertId]);
  }
  await request('/notifications?before=0', 400);
  const newest = await request('/notifications', 200);
  assert.equal(newest.notifications.length, 30);
  assert.equal(newest.nextCursor, newest.notifications.at(-1).id);
  const olderPath = `/notifications?before=${newest.nextCursor}`;
  const older = await request(olderPath, 200);
  assert.ok(older.notifications.every(({ id }) => id < newest.nextCursor));
  assert.equal(older.nextCursor, null);
  const oldestUnread = older.notifications.find(({ isRead }) => !isRead);
  assert.ok(oldestUnread);
  await request(`/notifications/${oldestUnread.id}/read`, 204, { method: 'PUT' });
  assert.equal((await request(olderPath, 200)).unreadCount, newest.unreadCount - 1);
  await request('/auth/logout', 204, { method: 'POST' });
  console.log('Passed notification history pagination and individual marking on an older page.');

  const forgot = (email) => request('/auth/forgot-password', 202, { method: 'POST', body: { email } });
  const verify = (code, status) => request('/auth/recovery/verify', status, { method: 'POST', body: { email: credentials.email, code } });
  const recoveredPassword = 'Recovered-smoke-password';
  const reset = (grant, status) => request('/auth/recovery/password', status, {
    method: 'POST', body: { email: credentials.email, grant, password: recoveredPassword },
  });
  const recoveryCount = () => resetEmails.filter(({ purpose }) => purpose === 'recovery').length;
  const unknownResponse = await forgot('unknown@example.invalid');
  assert.equal(recoveryCount(), 0);
  assert.deepEqual(await forgot(credentials.email), unknownResponse);
  assert.deepEqual(await forgot(credentials.email), unknownResponse);
  assert.equal(recoveryCount(), 1);
  const firstCode = lastCode(credentials.email, 'recovery');
  for (let i = 0; i < 5; i += 1) await verify(firstCode === '000000' ? '000001' : '000000', 400);
  await verify(firstCode, 400);
  const ageRecovery = () => connection.execute(`UPDATE account_email_codes SET requested_at = '2000-01-01', expires_at = '2000-01-01' WHERE user_id = ? AND purpose = 'recovery'`, [user.id]);
  await ageRecovery();
  await forgot(credentials.email);
  const expiredCode = lastCode(credentials.email, 'recovery');
  await ageRecovery();
  await verify(expiredCode, 400);
  await forgot(credentials.email);
  const { grant } = await verify(lastCode(credentials.email, 'recovery'), 200);
  await verify(lastCode(credentials.email, 'recovery'), 400);
  await request('/auth/login', 200, { method: 'POST', body: credentials });
  await reset(grant, 204);
  await reset(grant, 400);
  assert.equal((await request('/auth/session', 200)).user, null);
  await request('/auth/login', 401, { method: 'POST', body: credentials });
  await request('/auth/login', 200, { method: 'POST', body: { ...credentials, password: recoveredPassword } });
  await request('/auth/account', 403, { method: 'DELETE', body: { confirmation: 'DELETE', currentPassword: recoveredPassword } });
  await request('/auth/account/sign-out-all', 204, { method: 'POST', body: { currentPassword: recoveredPassword } });
  assert.equal((await request('/auth/session', 200)).user, null);
  const disposable = { username: 'DeleteFixture', email: 'delete@example.invalid', password: 'Disposable-test-password' };
  const { user: legacyReader } = await request('/auth/register', 201, { method: 'POST', body: disposable });
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest();
  // Model a link issued by the previous deployment, before new sends switched to codes.
  await connection.execute(
    'INSERT INTO password_reset_tokens (user_id, token_hash, requested_at, expires_at) VALUES (?, ?, UTC_TIMESTAMP(3), TIMESTAMPADD(MINUTE, 30, UTC_TIMESTAMP(3)))',
    [legacyReader.id, tokenHash]
  );
  const legacySession = cookie;
  const legacyPassword = 'Legacy-link-test-password';
  assert.ok(legacySession);
  await request('/auth/reset-password', 204, { method: 'POST', body: { token, password: legacyPassword } });
  assert.equal((await request('/auth/session', 200)).user, null);
  await request('/auth/reset-password', 400, { method: 'POST', body: { token, password: legacyPassword } });
  await request('/auth/login', 401, { method: 'POST', body: disposable });
  disposable.password = legacyPassword;
  await request('/auth/login', 200, { method: 'POST', body: disposable });
  console.log('Passed already-issued reset link redemption, expiry-on-use, and session revocation.');
  await request('/auth/account', 400, { method: 'DELETE', body: { confirmation: 'delete', currentPassword: disposable.password } });
  await request('/auth/account', 403, { method: 'DELETE', body: { confirmation: 'DELETE', currentPassword: 'Incorrect password' } });
  await request('/auth/account', 204, { method: 'DELETE', body: { confirmation: 'DELETE', currentPassword: disposable.password } });
  await request('/auth/login', 401, { method: 'POST', body: disposable });
  console.log('Passed email ownership, recovery code expiry and lockout, resend cooldown, session revocation, and deletion confirmation.');
}

async function checkUnavailableDatabase() {
  const database = {
    async query() { throw Object.assign(new Error('Test-only connection details'), { code: 'TEST_DB_UNAVAILABLE' }); },
  };
  const server = createApp(database, { staticDir: null }).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`, { signal: AbortSignal.timeout(10000) });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      status: 'unavailable',
      error: 'The catalog database is temporarily unavailable.',
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  console.log('Passed unavailable database readiness response check.');
}

async function checkMissingMailConfiguration() {
  const names = ['RESEND_API_KEY', 'PASSWORD_RESET_FROM', 'ACCOUNT_CODE_SECRET'];
  const original = names.map((name) => process.env[name]);
  const cases = [
    ['', 'Example <sender@example.invalid>', '01'.repeat(32)],
    ['key-for-test', '   ', '01'.repeat(32)],
    ['key-for-test', 'Example <sender@example.invalid>', 'not-a-64-character-hex-secret'],
  ];
  const database = { async execute() { assert.fail('A disabled mail workflow must not query accounts.'); } };
  try {
    for (const values of cases) {
      names.forEach((name, index) => { process.env[name] = values[index]; });
      const sendResetEmail = createResetEmailSender();
      const codeSecret = emailCodeSecret();
      assert.ok(!sendResetEmail || !codeSecret);
      const server = createApp(database, { sendResetEmail, codeSecret, staticDir: null }).listen(0, '127.0.0.1');
      try {
        await once(server, 'listening');
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-MangaVerse-Request': '1' },
          body: JSON.stringify({ email: 'reader@example.invalid' }),
          signal: AbortSignal.timeout(10000),
        });
        assert.equal(response.status, 503);
        assert.deepEqual(await response.json(), { error: 'Email codes are temporarily unavailable. Please try again later.' });
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    }
  } finally {
    names.forEach((name, index) => {
      if (original[index] === undefined) delete process.env[name];
      else process.env[name] = original[index];
    });
  }
  console.log('Passed safe email configuration failure checks for all three settings.');
}

await checkUnavailableDatabase();
await checkMissingMailConfiguration();
const pool = createDatabase();
let connection;
let server;
try {
  connection = await pool.getConnection();
  await connection.query("SET SESSION time_zone = '+08:00'");
  await createFixtures(connection);
  const database = {
    query: connection.query.bind(connection),
    execute: connection.execute.bind(connection),
    async getConnection() {
      return {
        execute: connection.execute.bind(connection),
        beginTransaction: connection.beginTransaction.bind(connection),
        commit: connection.commit.bind(connection),
        rollback: connection.rollback.bind(connection),
        release() {},
      };
    },
  };
  const resetEmails = [];
  server = createApp(database, {
    authLimit: 30,
    codeSecret: Buffer.alloc(32, 1),
    sendResetEmail: async (email, code, purpose) => { resetEmails.push({ email, code, purpose }); },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  await runChecks(`http://127.0.0.1:${server.address().port}`, connection, resetEmails);
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  connection?.release();
  await pool.end();
}
