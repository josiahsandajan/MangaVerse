import { Link } from 'react-router-dom';
import { FORMAT_LABELS } from '../../data/mockStories';
import { CheckCircle2, PauseCircle, Star } from '../ui/AsciiIcons';
import { StoryCover } from './StoryCover';

function StatusIndicator({ status }) {
  if (status === 'completed') {
    return (
      <span
        aria-label="Completed"
        className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--mv-success)] text-white shadow-sm"
      >
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
      </span>
    );
  }
  if (status === 'hiatus') {
    return (
      <span
        aria-label="On hiatus"
        className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--mv-warning)] text-white shadow-sm"
      >
        <PauseCircle className="h-3 w-3" aria-hidden="true" />
      </span>
    );
  }
  return null;
}

export function StoryCard({ story }) {
  const formatLabel = FORMAT_LABELS[story.format] ?? story.format;

  return (
    <article className="group">
      <Link
        to={`/story/${story.id}`}
        className="block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--mv-accent-ring)] focus-visible:ring-offset-2"
        aria-label={`${story.title} — ${formatLabel}`}
      >
        <div className="relative">
          <StoryCover story={story} />

          {/* Top-right: status or "new" indicator */}
          <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
            {story.isNew && (
              <span className="rounded-full bg-[var(--mv-accent)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm">
                New
              </span>
            )}
            <StatusIndicator status={story.status} />
          </div>

        </div>

        {/* Meta */}
        <div className="px-0.5 pt-2.5 pb-1">
          <p className="mb-1 font-mono text-[0.675rem] font-semibold text-[var(--mv-accent-text)]">
            <span aria-hidden="true">[</span>{formatLabel}<span aria-hidden="true">]</span>
          </p>
          <h3 className="line-clamp-2 min-h-[2lh] wrap-anywhere text-sm font-semibold leading-snug text-[var(--mv-text-primary)]">
            {story.title}
          </h3>
          <p className="mt-0.5 truncate text-xs text-[var(--mv-text-secondary)]">
            {story.author}
          </p>
          {Object.hasOwn(story, 'readingProvider') && (
            <p className="mt-1.5 text-xs font-medium text-[var(--mv-text-secondary)]">
              {story.readingProvider ? `Read on ${story.readingProvider}` : 'No reading link'}
            </p>
          )}
          {(story.rating !== null || story.chapters !== null) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--mv-text-muted)]">
              {story.rating !== null && (
                <>
                  <Star className="h-3 w-3 shrink-0 fill-[var(--mv-warning)] text-[var(--mv-warning)]" aria-hidden="true" />
                  <span>{story.rating.toFixed(1)}</span>
                </>
              )}
              {story.rating !== null && story.chapters !== null && <span aria-hidden="true">·</span>}
              {story.chapters !== null && <span>{story.chapters.toLocaleString()} ch.</span>}
            </div>
          )}
        </div>
      </Link>
    </article>
  );
}
