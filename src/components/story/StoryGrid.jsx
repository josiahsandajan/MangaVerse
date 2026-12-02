import { StoryCardSkeleton } from './StoryCardSkeleton';

export function StoryGrid({ children, loading = false, skeletonCount = 12, className = '' }) {
  const parsedSkeletonCount = Number(skeletonCount);
  const visibleSkeletonCount = Number.isFinite(parsedSkeletonCount)
    ? Math.max(0, Math.floor(parsedSkeletonCount))
    : 0;

  return (
    <div
      aria-busy={loading || undefined}
      className={[
        'catalog-grid',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {loading ? (
        <>
          <span role="status" className="sr-only">
            Loading stories
          </span>
          {Array.from({ length: visibleSkeletonCount }, (_, index) => (
            <StoryCardSkeleton key={index} />
          ))}
        </>
      ) : (
        children
      )}
    </div>
  );
}
