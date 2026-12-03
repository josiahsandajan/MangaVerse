import { History } from '../ui/AsciiIcons';
import { Link } from 'react-router-dom';
import { getReadingUnit } from '../../data/chapterLinks';
import { useApiData } from '../../hooks/useApiData';
import { RequestError } from '../ui/RequestError';

const openedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function ReadingHistory() {
  const { data, error, loading, retry } = useApiData('/library/history/recent');

  return (
    <section aria-labelledby="reading-history" className="mt-6 rounded-2xl border border-[var(--mv-border)] bg-[var(--mv-surface)] p-4 sm:p-5">
      <h2 id="reading-history" className="flex items-center gap-2 text-xl font-bold">
        <History className="size-5 text-[var(--mv-accent-text)]" aria-hidden="true" /> Recently opened
      </h2>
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
