import { useEffect, useRef, useState } from 'react';
import { History } from '../ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../data/api';
import { getReadingUnit } from '../../data/chapterLinks';
import { downloadCsv } from '../../data/csv';
import { FORMAT_LABELS } from '../../data/mockStories';
import { useApiData } from '../../hooks/useApiData';
import { Button } from '../ui/Button';
import { RequestError } from '../ui/RequestError';

const openedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function ReadingHistory({ readerId }) {
  const { data, error, loading, retry } = useApiData('/library/history/recent');
  const activeDownload = useRef(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(null);
  const heading = useRef(null);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState(null);
  const [notice, setNotice] = useState('');

  async function clearHistory() {
    if (!window.confirm('Clear your entire reading history, including older entries? Your saved titles, lists, and chapter progress will stay in your library.')) return;
    setClearing(true);
    setClearError(null);
    setNotice('');
    try {
      await apiRequest('/library/history/entries', { method: 'DELETE', body: { readerId } });
      heading.current?.focus({ preventScroll: true });
      setNotice('Reading history cleared.');
      setDownloadError(null);
      retry();
    } catch (requestError) {
      setClearError(requestError);
    } finally {
      setClearing(false);
    }
  }

  useEffect(() => () => activeDownload.current?.abort(), []);

  async function downloadHistory() {
    if (activeDownload.current) return;
    const controller = new AbortController();
    activeDownload.current = controller;
    setDownloading(true);
    setDownloadError(null);
    try {
      const entries = [];
      let cursor = null;
      do {
        const query = cursor ? '?after=' + encodeURIComponent(cursor) : '';
        const page = await apiRequest('/library/history/export' + query, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (page.readerId !== readerId) throw new Error('Your account changed. Reopen your library to download its history.');
        entries.push(...page.entries);
        cursor = page.nextCursor;
      } while (cursor);
      entries.sort((a, b) => b.openedAt.localeCompare(a.openedAt) || a.storyId.localeCompare(b.storyId) || b.chapter - a.chapter);
      const rows = entries.map((entry) => [entry.title, FORMAT_LABELS[entry.format], getReadingUnit(entry.format), entry.chapter, entry.openedAt]);
      downloadCsv('mangaverse-reading-history.csv', ['Title', 'Format', 'Unit', 'Number', 'Last opened (UTC)'], rows);
    } catch (requestError) {
      if (!controller.signal.aborted) setDownloadError(requestError);
    } finally {
      activeDownload.current = null;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }

  return (
    <section aria-labelledby="reading-history" className="mt-6 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="reading-history" ref={heading} tabIndex={-1} className="flex items-center gap-2 text-xl font-bold">
          <History className="size-5 text-[var(--mv-accent-text)]" aria-hidden="true" /> Recently opened
        </h2>
        {data?.entries.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={clearing} loading={downloading} onClick={downloadHistory}>
              {downloading ? 'Preparing download...' : 'Download full history (CSV)'}
            </Button>
            <Button size="sm" variant="ghost" disabled={downloading} loading={clearing} onClick={clearHistory}>Clear history</Button>
          </div>
        )}
      </div>
      <p role="status" className={notice ? 'mt-3 text-sm' : 'sr-only'}>{notice}</p>
      {clearError && <div className="mt-3"><RequestError error={clearError} /></div>}
      {downloadError && <div className="mt-3"><RequestError error={downloadError} retry={clearing ? undefined : downloadHistory} /></div>}
      {loading && <p role="status" className="mt-3 text-sm">Loading reading history.</p>}
      {error && <div className="mt-3"><RequestError error={error} retry={retry} /></div>}
      {data?.entries.length === 0 && (
        <p className="mt-3 text-sm text-[var(--mv-text-secondary)]">Chapters you open from MangaVerse will appear here.</p>
      )}
      {data?.entries.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--mv-border)]">
          {data.entries.map((entry) => (
            <li key={`${entry.storyId}:${entry.chapter}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm">
              <div className="min-w-0">
                <Link to={`/story/${encodeURIComponent(entry.storyId)}`} className="wrap-anywhere font-semibold text-[var(--mv-accent-text)] hover:underline">
                  {entry.title}
                </Link>
                <p className="text-[var(--mv-text-secondary)]">{getReadingUnit(entry.format)} {entry.chapter}</p>
              </div>
              <time dateTime={entry.openedAt} className="text-xs text-[var(--mv-text-secondary)]">
                {openedFormat.format(new Date(entry.openedAt))}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
