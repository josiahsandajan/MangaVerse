export function StoryCardSkeleton() {
  return (
    <div aria-hidden="true" className="catalog-card catalog-card-link animate-pulse">
      <div className="catalog-card-cover aspect-[2/3] bg-[var(--mv-surface-subtle)]" />
      <div className="space-y-2">
        <div className="h-3.5 w-4/5 bg-[var(--mv-surface-subtle)]" />
        <div className="h-3 w-2/3 bg-[var(--mv-surface-subtle)]" />
        <div className="h-3 w-1/2 bg-[var(--mv-surface-subtle)]" />
      </div>
    </div>
  );
}
