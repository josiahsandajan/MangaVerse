import { useRef, useState } from 'react';
import { BookOpen, ExternalLink } from '../ui/AsciiIcons';
import { apiRequest } from '../../data/api';
import { getLinkedChapters, getReadingUnit, getResumeChapter } from '../../data/chapterLinks';
import { Button } from '../ui/Button';
import { ReportControl } from './ReportControl';

export function StoryReading({ story, trackProgress, savedChapter, confirmedChapter, onProgressRecorded }) {
  const chapters = getLinkedChapters(story.id, story.sources);
  const suggestedChapter = getResumeChapter(chapters, savedChapter, confirmedChapter);
  const unit = getReadingUnit(story.format);
  const unitLower = unit.toLowerCase();
  const [notice, setNotice] = useState('');
  const lastRequest = useRef(0);

  async function recordChapter(chapter) {
    if (!trackProgress) return;
    const request = ++lastRequest.current;
    setNotice('');
    try {
      await apiRequest(`/library/${encodeURIComponent(story.id)}/open`, { method: 'POST', body: { chapter } });
      onProgressRecorded();
      if (request === lastRequest.current) setNotice(`Recorded opening ${unitLower} ${chapter}.`);
    } catch {
      if (request === lastRequest.current) setNotice(`Could not record ${unitLower} ${chapter}. You can update your progress below.`);
    }
  }

  return (
    <section aria-labelledby="reading-sources"
      className="overflow-hidden rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
      <div className="p-5">
        <h2 id="reading-sources" tabIndex={-1} className="flex scroll-mt-20 items-center gap-2 text-lg font-bold">
          <BookOpen className="size-5 text-[var(--mv-accent-text)]" aria-hidden="true" />
          Where to read
        </h2>
        <p className="mt-1 text-sm text-[var(--mv-text-secondary)]">
          {story.sources.length
            ? 'Links open on the reading provider in a new tab.'
            : 'No reading links are available for this title yet.'}
        </p>
        {suggestedChapter && (
          <Button as="a" href={suggestedChapter.url} target="_blank" rel="noopener noreferrer"
            rightIcon={ExternalLink} className="mt-3 h-auto min-h-10 wrap-anywhere py-2 text-left" onClick={() => recordChapter(suggestedChapter.number)}
            onAuxClick={(event) => { if (event.button === 1) recordChapter(suggestedChapter.number); }}>
            {suggestedChapter.number === savedChapter ? 'Resume' : 'Next'} · {unit} {suggestedChapter.number}
            <span className="sr-only"> (opens on {suggestedChapter.provider} in a new tab)</span>
          </Button>
        )}
      </div>
      {chapters.length > 0 && (
        <div className="border-t border-[var(--mv-border)] px-5 pb-2 pt-4">
          <h3 className="text-sm font-semibold">{unit} links</h3>
          {trackProgress && <p className="mt-1 text-xs text-[var(--mv-text-secondary)]">Opening a link saves your place. Use Your progress to confirm what you read.</p>}
          <ul className="mt-2 divide-y divide-[var(--mv-border)]">
            {chapters.map(({ number, title, provider, url }) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => recordChapter(number)}
                  onAuxClick={(event) => { if (event.button === 1) recordChapter(number); }}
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
                {story.id === 'mother-of-learning' && getLinkedChapters(story.id, [source]).length
                  ? 'Full story available free' : `Free ${unitLower}s available`}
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
