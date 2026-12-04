import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ExternalLink } from '../ui/AsciiIcons';
import { apiRequest } from '../../data/api';
import { getLinkedChapters, getReadingUnit } from '../../data/chapterLinks';
import { Button } from '../ui/Button';
import { ReportControl } from './ReportControl';

export function useChapterOpening(story, trackProgress, onProgressRecorded) {
  const unitLower = getReadingUnit(story.format).toLowerCase();
  const [notice, setNotice] = useState(null);
  const lastRequest = useRef(0);

  async function recordChapter(chapter, placement = 'sources') {
    if (!trackProgress) return;
    const request = ++lastRequest.current;
    setNotice(null);
    try {
      await apiRequest(`/library/${encodeURIComponent(story.id)}/open`, { method: 'POST', body: { chapter } });
      onProgressRecorded();
      if (request === lastRequest.current) setNotice({ placement, message: `Recorded opening ${unitLower} ${chapter}.` });
    } catch {
      if (request === lastRequest.current) {
        setNotice({ placement, message: `Could not record ${unitLower} ${chapter}. You can update your progress below.` });
      }
    }
  }

  return { notice, recordChapter };
}

function chapterLink(chapter, onOpen) {
  return {
    href: chapter.url,
    target: '_blank',
    rel: 'noopener noreferrer',
    onClick: () => onOpen(chapter.number),
    onAuxClick: (event) => { if (event.button === 1) onOpen(chapter.number); },
  };
}

export function ReadingShortcut({ story, chapter, label, onOpen, navigationState }) {
  const hintId = useId();
  if (!story.sources.length) return null;
  if (!chapter) {
    return (
      <Button as={Link} to={{ hash: '#reading-sources' }} state={navigationState}
        variant="outline" className="min-h-11">See reading links</Button>
    );
  }

  return (
    <div>
      <Button as="a" {...chapterLink(chapter, onOpen)} rightIcon={ExternalLink} aria-describedby={hintId}
        className="h-auto min-h-11 max-w-full py-2 text-left wrap-anywhere">
        {label} {getReadingUnit(story.format).toLowerCase()} {chapter.number}
      </Button>
      <p id={hintId} className="mt-1 text-xs text-[var(--mv-text-secondary)]">
        Opens on {chapter.provider} in a new tab.
        {story.id === 'one-piece' && ' Selected chapters are free on the web.'}
      </p>
    </div>
  );
}

function availabilityLabel(story, source, unit) {
  if (!getLinkedChapters(story.id, [source]).length) return `Free ${unit}s listed by provider`;
  if (story.id === 'mother-of-learning') return 'Full story available free';
  if (story.id === 'one-piece') return 'Selected chapters free on the web. First Read Free is app-only for eligible chapters.';
  return `Free ${unit}s available. Availability varies by ${unit}.`;
}

export function StoryReading({ story, chapters, trackProgress, onOpen, notice }) {
  const unit = getReadingUnit(story.format);
  const unitLower = unit.toLowerCase();
  return (
    <section aria-labelledby="reading-sources"
      className="overflow-hidden rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
      <div className="p-5">
        <h2 id="reading-sources" tabIndex={-1} className="flex items-center gap-2 text-lg font-bold">
          <BookOpen className="size-5 text-[var(--mv-accent-text)]" aria-hidden="true" />
          Where to read
        </h2>
        <p className="mt-1 text-sm text-[var(--mv-text-secondary)]">
          {story.sources.length
            ? 'Links open on the reading provider in a new tab.'
            : 'No reading links are available for this title yet.'}
        </p>
      </div>
      {chapters.length > 0 && (
        <div className="border-t border-[var(--mv-border)] px-5 pb-2 pt-4">
          <h3 className="text-sm font-semibold">{unit} links</h3>
          {trackProgress && <p className="mt-1 text-xs text-[var(--mv-text-secondary)]">Opening a link saves your place. Use Your progress to confirm what you read.</p>}
          <ul className="mt-2 divide-y divide-[var(--mv-border)]">
            {chapters.map(({ number, title, provider, url }) => (
              <li key={url}>
                <a {...chapterLink({ url, number }, onOpen)}
                  className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-[var(--mv-surface-subtle)]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{unit} {number}{title && ` · ${title}`}</span>
                    <span className="block text-xs text-[var(--mv-text-secondary)]">{provider}</span>
                    <span className="sr-only"> (opens in a new tab)</span>
                  </span>
                  <ExternalLink className="size-4 shrink-0 text-[var(--mv-accent-text)]" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
          <p role="status" className={notice ? 'py-2 text-sm text-[var(--mv-text-secondary)]' : 'sr-only'}>{notice}</p>
        </div>
      )}
      {story.sources.length > 0 && (
        <ul aria-label={`Provider ${unitLower} lists`}
          className="flex flex-wrap gap-2 border-t border-[var(--mv-border)] p-5">
          {story.sources.map((source) => (
            <li key={source.provider} className="min-w-0 max-w-full">
              <p className="mb-1 text-xs text-[var(--mv-text-secondary)]">
                {availabilityLabel(story, source, unitLower)}
              </p>
              <Button as="a" href={source.url} target="_blank" rel="noopener noreferrer"
                rightIcon={ExternalLink} variant="outline" size="lg" className="h-auto min-h-11 wrap-anywhere py-2 text-left">
                Browse {unitLower}s on {source.provider}<span className="sr-only"> (opens in a new tab)</span>
              </Button>
              {trackProgress && source.id && <ReportControl kind="source" storyId={story.id} targetId={source.id} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
