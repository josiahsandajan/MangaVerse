import { Sparkles } from '../ui/AsciiIcons';
import { useApiData } from '../../hooks/useApiData';
import { StoryCard } from '../story/StoryCard';
import { StoryGrid } from '../story/StoryGrid';
import { RequestError } from '../ui/RequestError';

export function ReadingRecommendations() {
  const { data, loading, error, retry } = useApiData('/recommendations');

  return (
    <section aria-labelledby="reading-recommendations" className="mt-8 space-y-4">
      <div>
        <h2 id="reading-recommendations" className="flex items-center gap-2 text-xl font-bold">
          <Sparkles className="size-5 text-[var(--mv-accent-text)]" aria-hidden="true" /> Recommended for you
        </h2>
        {data?.recommendations.length > 0 && (
          <p className="mt-1 text-sm text-[var(--mv-text-secondary)]">
            {data.personalized ? 'Based on the genres in your library and reading lists.' : 'Catalog picks to help you find your next read.'}
          </p>
        )}
      </div>
      {loading && <StoryGrid loading skeletonCount={6} />}
      {error && <RequestError error={error} retry={retry} />}
      {data?.recommendations.length === 0 && (
        <p className="text-sm text-[var(--mv-text-secondary)]">There are no unsaved titles to recommend right now.</p>
      )}
      {data?.recommendations.length > 0 && (
        <StoryGrid>
          {data.recommendations.map(({ story, matchedGenres }) => (
            <div key={story.id} className="min-w-0">
              <StoryCard story={story} />
              {matchedGenres.length > 0 && (
                <p className="mt-1 break-words px-0.5 text-xs text-[var(--mv-text-secondary)]">
                  Matches {matchedGenres.join(', ')}
                </p>
              )}
            </div>
          ))}
        </StoryGrid>
      )}
    </section>
  );
}
