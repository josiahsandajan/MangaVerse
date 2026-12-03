import { Link } from 'react-router-dom';
import { isReadingInProgress } from '../../data/catalog';
import { getReadingUnit } from '../../data/chapterLinks';
import { useApiData } from '../../hooks/useApiData';
import { StoryCover } from '../story/StoryCover';
import { ArrowRight } from '../ui/AsciiIcons';

export function ContinueReading({ catalog }) {
  const { data } = useApiData('/library');
  const story = data?.stories.find(isReadingInProgress);
  if (!story) return null;

  const canRead = catalog.some(({ id, readingProvider }) => id === story.id && readingProvider);
  const action = canRead ? 'Continue reading' : 'View progress';
  const section = canRead ? 'reading-sources' : 'reading-progress';
  const unit = getReadingUnit(story.format).toLowerCase();

  return (
    <section aria-labelledby="home-continue-title" className="mt-6 max-w-3xl">
      <h2 id="home-continue-title" className="mb-2 text-base font-bold sm:text-lg">
        <span className="text-[var(--mv-accent-text)]" aria-hidden="true">// </span>{canRead ? 'Continue reading' : 'In progress'}
      </h2>
      <Link to={`/story/${encodeURIComponent(story.id)}#${section}`}
        className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 border border-[var(--mv-border)] bg-[var(--mv-surface)] p-3 hover:bg-[var(--mv-surface-subtle)] sm:grid-cols-[2.75rem_minmax(0,1fr)_auto]">
        <StoryCover story={story} />
        <div className="min-w-0 wrap-anywhere">
          <h3 className="text-sm font-semibold sm:text-base">{story.title}</h3>
          <p className="mt-0.5 text-xs text-[var(--mv-text-secondary)]">Saved at {unit} {story.lastChapter}</p>
        </div>
        <span className="col-start-2 inline-flex items-center gap-2 text-xs font-semibold text-[var(--mv-accent-text)] sm:col-start-auto">
          {action}<ArrowRight className="size-4" aria-hidden="true" />
        </span>
      </Link>
    </section>
  );
}
