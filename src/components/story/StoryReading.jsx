import { BookOpen, ExternalLink } from 'lucide-react';
import { CHAPTER_LINKS } from '../../data/chapterLinks';
import { Button } from '../ui/Button';

export function StoryReading({ story }) {
  const chapters = (CHAPTER_LINKS.get(story.id) ?? []).filter(({ provider }) =>
    story.sources.some((source) => source.provider === provider)
  );

  return (
    <section aria-labelledby="reading-sources"
      className="overflow-hidden rounded-xl border border-[var(--mv-border)] bg-[var(--mv-surface)]">
      <div className="p-5">
        <h2 id="reading-sources" className="flex items-center gap-2 text-lg font-bold">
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
          <h3 className="text-sm font-semibold">Chapter links</h3>
          <ul className="mt-2 divide-y divide-[var(--mv-border)]">
            {chapters.map(({ number, title, provider, url }) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer"
                  className="flex min-h-14 items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-[var(--mv-surface-subtle)]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">Chapter {number} · {title}</span>
                    <span className="block text-xs text-[var(--mv-text-secondary)]">{provider}</span>
                    <span className="sr-only"> (opens in a new tab)</span>
                  </span>
                  <ExternalLink className="size-4 shrink-0 text-[var(--mv-accent-text)]" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {story.sources.length > 0 && (
        <ul aria-label="Provider chapter lists"
          className="flex flex-wrap gap-2 border-t border-[var(--mv-border)] p-5">
          {story.sources.map(({ provider, url }) => (
            <li key={provider}>
              <Button as="a" href={url} target="_blank" rel="noopener noreferrer"
                rightIcon={ExternalLink} variant="outline" size="lg">
                Browse chapters on {provider}<span className="sr-only"> (opens in a new tab)</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
